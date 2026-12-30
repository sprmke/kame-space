/**
 * Skill: guest message triage -> maintenance decision.
 *
 * Code first: load the new guest messages, skip trivial ones, then one quarantined model call
 * (no tools) extracts typed issues. A pure builder turns each issue into a maintenance proposal
 * with priority, date, evidence and the host's own notes. Nothing is written to Maintenance here.
 */

import { generateStructured, type LlmBilling } from '../../ai/llmClient.ts';
import {
  AGENT_TRIAGE_PROMPT,
  buildTriageSystemPrompt,
  buildTriageUserPrompt,
  shapeTriageOutput,
  TRIAGE_JSON_SCHEMA,
  TRIAGE_MAX_MESSAGES,
  type TriageIssue,
  triageOutputSchema,
  type TriageStayStatus,
} from '../../ai/prompts/agentTriage.ts';
import { assertOrgAndPropertyAiQuota } from '../../aiUsageService.ts';
import { manilaTodayYmd, normalizeBookingDateToYmd } from '../../calendarAvailabilityManila.ts';
import { createServiceClient } from '../../orgAuth.ts';
import { getConversationById } from '../../socialInboxService.ts';
import type { MaintenanceCreateItemPayload } from '../agentActions.ts';
import {
  type AgentCertainty,
  clipText,
  GUEST_MESSAGE_TRIAGE_SKILL,
  isTrivialGuestMessage,
  maintenanceDedupeKey,
  priorityForIssue,
  scheduledOnForPriority,
} from '../agentPolicy.ts';
import type { CreateSuggestionInput, SuggestionEvidence } from '../agentSuggestions.ts';
import { guestReportFacts, guestReportNotes, guestReportTitle } from '../guestFacts.ts';
import { maintenanceGuestNote } from '../guestNote.ts';

export type TriageMessage = { id: string; body: string; sentAt: string; createdAt: string };

/** A host-written note recalled for this property (memory, Phase 4). Trusted: hosts wrote it. */
export type HostNote = { id: string; kind: 'fact' | 'preference' | 'procedure'; content: string };

export type OpenMaintenanceItem = {
  id: string;
  label: string;
  category: string | null;
  scheduledOn: string;
  /** The chat it came from, when an agent made it. */
  conversationId?: string | null;
};

export type ProposalContext = {
  organizationId: string;
  propertyId: string;
  conversationId: string;
  stayStatus: TriageStayStatus;
  todayYmd: string;
  notifyGuest: boolean;
  openItems: OpenMaintenanceItem[];
  memories: HostNote[];
  sourceEventId?: string | null;
};

/**
 * Pure: one extracted issue -> one suggestion input. Unit-tested without a model or a DB. The
 * model's own words go only into `summary`, which needs `inbox:view` like the evidence does.
 */
export function buildMaintenanceProposal(
  issue: TriageIssue,
  messages: TriageMessage[],
  ctx: ProposalContext
): CreateSuggestionInput {
  const source = messages[issue.message_index - 1] ?? messages[messages.length - 1];
  const priority = priorityForIssue(issue.severity, issue.impact, ctx.stayStatus === 'in_stay');
  const scheduledOn = scheduledOnForPriority(priority, ctx.todayYmd);
  // The chat tool and this model can file one report under two categories, so an open item from
  // the same chat counts too.
  const duplicate =
    ctx.openItems.find(
      (item) => (item.category ?? '').toLowerCase() === issue.category.toLowerCase()
    ) ?? ctx.openItems.find((item) => item.conversationId === ctx.conversationId);
  const certainty: AgentCertainty = duplicate ? 'unsure' : issue.explicit ? 'clear' : 'likely';
  const notesFromHost = ctx.memories.filter((m) => m.kind === 'procedure' || m.kind === 'fact');

  const facts = guestReportFacts(
    `${issue.title} ${issue.summary} ${issue.location ?? ''}`,
    issue.category
  );
  const notes = [
    guestReportNotes(facts, priority),
    notesFromHost.length > 0
      ? `From your notes: ${notesFromHost.map((m) => clipText(m.content, 160)).join(' · ')}`
      : null,
  ]
    .filter(Boolean)
    .join('\n');

  const payload: MaintenanceCreateItemPayload = {
    label: guestReportTitle(facts),
    category: issue.category,
    priority,
    scheduled_on: scheduledOn,
    notes: clipText(notes, 2000),
    recurrence_interval: null,
    conversation_id: ctx.conversationId,
    notify_guest: ctx.notifyGuest,
    guest_note: ctx.notifyGuest ? maintenanceGuestNote(scheduledOn, ctx.todayYmd) : null,
  };

  const why = [
    ctx.stayStatus === 'in_stay'
      ? 'A guest staying now reported this in chat.'
      : 'A guest reported this in chat.',
    duplicate
      ? `There is already an open ${duplicate.category ?? 'maintenance'} item: "${clipText(duplicate.label, 80)}" (${duplicate.scheduledOn}). It may be the same problem.`
      : null,
    notesFromHost.length > 0 ? 'Your saved notes for this were added.' : null,
  ]
    .filter(Boolean)
    .join(' ');

  const evidence: SuggestionEvidence[] = [
    {
      kind: 'message',
      conversationId: ctx.conversationId,
      messageId: source?.id ?? null,
      excerpt: source?.body ?? null,
      at: source?.sentAt ?? null,
    },
  ];

  return {
    organizationId: ctx.organizationId,
    propertyId: ctx.propertyId,
    skillId: GUEST_MESSAGE_TRIAGE_SKILL,
    actionType: 'maintenance.create_item',
    title: payload.label,
    summary: clipText(issue.summary || issue.title, 600) || null,
    rationale: why,
    priority,
    certainty,
    payload: payload as Record<string, unknown>,
    evidence,
    memoryRefs: notesFromHost.map((m) => m.id),
    dedupeKey: maintenanceDedupeKey({
      propertyId: ctx.propertyId,
      conversationId: ctx.conversationId,
      category: issue.category,
    }),
    sourceEventId: ctx.sourceEventId ?? null,
  };
}

export type TriageExtractorInput = {
  propertyName: string | null;
  stayStatus: TriageStayStatus;
  todayYmd: string;
  messages: string[];
};

/** The one triage model request, shared by production and the live eval. */
export function triageRequest(input: TriageExtractorInput, billing: LlmBilling) {
  return {
    feature: 'agent_triage' as const,
    prompt: AGENT_TRIAGE_PROMPT,
    system: buildTriageSystemPrompt(),
    user: buildTriageUserPrompt(input),
    schema: triageOutputSchema,
    jsonSchema: TRIAGE_JSON_SCHEMA,
    temperature: 0,
    billing,
  };
}

export type TriageExtractor = (
  input: TriageExtractorInput & { organizationId: string; propertyId: string }
) => Promise<{
  issues: TriageIssue[];
  model: string;
  inputTokens: number;
  outputTokens: number;
  credits: number;
}>;

/** Production extractor: flash-lite, JSON mode, zod-validated with one repair retry, metered. */
export const geminiTriageExtractor: TriageExtractor = async (input) => {
  await assertOrgAndPropertyAiQuota(input.organizationId, input.propertyId, 'agent_triage');
  const result = await generateStructured(
    triageRequest(input, {
      organizationId: input.organizationId,
      propertyId: input.propertyId,
      actorType: 'system',
      quotaChecked: true,
    })
  );
  return {
    issues: shapeTriageOutput(result.data, input.messages.length),
    model: result.model,
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
    credits: result.creditsConsumed,
  };
};

export type TriageLoadResult =
  | { kind: 'skip'; reason: string }
  | {
      kind: 'ready';
      propertyId: string;
      propertyName: string | null;
      stayStatus: TriageStayStatus;
      messages: TriageMessage[];
      cursor: string;
      openItems: OpenMaintenanceItem[];
    };

function stayStatusFor(
  checkIn: string | null,
  checkOut: string | null,
  today: string
): TriageStayStatus {
  if (!checkIn || !checkOut) return 'unknown';
  if (today < checkIn) return 'upcoming';
  if (today > checkOut) return 'past';
  return 'in_stay';
}

/** Loads the conversation, the guest messages newer than the previous run, and context. */
export async function loadTriageInput(input: {
  organizationId: string;
  conversationId: string;
  previousCursor: string | null;
  todayYmd?: string;
}): Promise<TriageLoadResult> {
  const sb = createServiceClient();
  const conv = await getConversationById(input.organizationId, input.conversationId);
  if (!conv) return { kind: 'skip', reason: 'conversation_missing' };
  const propertyId = (conv as { property_id?: string | null }).property_id ?? null;
  if (!propertyId) return { kind: 'skip', reason: 'no_property' };

  const since = input.previousCursor ?? new Date(Date.now() - 6 * 3600_000).toISOString();
  const { data: rows, error } = await sb
    .from('social_messages')
    .select('id, body_text, sent_at, created_at')
    .eq('organization_id', input.organizationId)
    .eq('conversation_id', input.conversationId)
    .eq('direction', 'inbound')
    .is('deleted_at', null)
    .gt('created_at', since)
    .order('created_at', { ascending: false })
    .limit(TRIAGE_MAX_MESSAGES * 2);
  if (error) throw new Error(`triage messages read failed: ${error.message}`);
  const all = (
    (rows ?? []) as Array<{
      id: string;
      body_text: string | null;
      sent_at: string;
      created_at: string;
    }>
  ).reverse();
  if (all.length === 0) return { kind: 'skip', reason: 'no_new_messages' };
  const cursor = all[all.length - 1].created_at;
  const messages: TriageMessage[] = all
    .filter((m) => (m.body_text ?? '').trim().length > 0)
    .slice(-TRIAGE_MAX_MESSAGES)
    .map((m) => ({
      id: m.id,
      body: (m.body_text ?? '').trim(),
      sentAt: m.sent_at,
      createdAt: m.created_at,
    }));
  if (messages.length === 0 || messages.every((m) => isTrivialGuestMessage(m.body))) {
    return { kind: 'skip', reason: 'trivial' };
  }

  const today = input.todayYmd ?? manilaTodayYmd();
  const [{ data: property }, booking, { data: open }] = await Promise.all([
    sb.from('properties').select('name').eq('id', propertyId).maybeSingle(),
    conv.booking_id
      ? sb
          .from('guest_submissions')
          .select('check_in_date, check_out_date, property_id')
          .eq('id', conv.booking_id)
          .maybeSingle()
          .then(
            (r) =>
              r.data as {
                check_in_date: string;
                check_out_date: string;
                property_id: string;
              } | null
          )
      : Promise.resolve(null),
    sb
      .from('maintenance_items')
      .select('id, label, category, scheduled_on, source:agent_suggestions(payload)')
      .eq('property_id', propertyId)
      .is('completed_at', null)
      .gte('created_at', new Date(Date.now() - 72 * 3600_000).toISOString())
      .limit(20),
  ]);

  const stayStatus =
    booking && booking.property_id === propertyId
      ? stayStatusFor(
          normalizeBookingDateToYmd(booking.check_in_date),
          normalizeBookingDateToYmd(booking.check_out_date),
          today
        )
      : 'unknown';

  return {
    kind: 'ready',
    propertyId,
    propertyName: (property as { name?: string } | null)?.name ?? null,
    stayStatus,
    messages,
    cursor,
    openItems: (
      (open ?? []) as unknown as Array<{
        id: string;
        label: string;
        category: string | null;
        scheduled_on: string;
        source: { payload: { conversation_id?: string | null } } | null;
      }>
    ).map((r) => ({
      id: r.id,
      label: r.label,
      category: r.category,
      scheduledOn: String(r.scheduled_on).slice(0, 10),
      conversationId: r.source?.payload.conversation_id ?? null,
    })),
  };
}
