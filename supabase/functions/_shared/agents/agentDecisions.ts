/**
 * Host decisions on AI-prepared actions: approve (optionally with edits), decline, revise ("tell
 * the AI"), undo. The caller has already verified the host may act on this suggestion's property
 * with the action's own permission leaf; this module re-checks plan and preconditions, writes the
 * audit trail and closes the loop with the guest.
 */

import { buildActorContext, logActivity } from '../activityLog.ts';
import { manilaTodayYmd } from '../calendarAvailabilityManila.ts';
import type { InboxAccessContext } from '../inboxAccess.ts';
import { sendInboxReply } from '../inboxSendReplyAction.ts';
import type { PropertyAccessContext } from '../orgAuth.ts';
import { capturePostHogEvent } from '../posthog.ts';
import { hasPropertyPermission } from '../propertyTeamPermissions.ts';
import { getConversationById } from '../socialInboxService.ts';
import {
  memoryRememberSchema,
  propertyHasNote,
  refreshAgentPayloadForToday,
  sameNoteKey,
  validateAgentEdit,
} from './agentActions.ts';
import { GUEST_MESSAGE_PERMISSION } from './agentCapabilities.ts';
import { canonicalJson, type DeclineReason, payloadHash, resolveAutonomy } from './agentPolicy.ts';
import { reviseSuggestionPayload } from './agentRevise.ts';
import { agentsActiveForProperty, getAgentOrgSettings } from './agentSettings.ts';
import {
  type AgentSuggestionRow,
  createSuggestion,
  declineSuggestion,
  editSuggestionPayload,
  refreshSuggestionForToday,
  executeSuggestion,
  patchSuggestionResult,
  staleConflict,
  SuggestionConflictError,
  undoSuggestion,
} from './agentSuggestions.ts';

export type GuestNoteOutcome =
  'sent' | 'not_requested' | 'no_conversation' | 'no_permission' | 'failed';

function approverFor(access: PropertyAccessContext, req: Request) {
  return {
    userId: access.user.id,
    email: access.user.email ?? null,
    actor: buildActorContext('dashboard', { propertyAccess: access }, req),
  };
}

function hoursSince(iso: string): number {
  return Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 3600_000));
}

/** The activity log is append-only, so a note's text (a code, a number) never goes into it. */
function activityLabel(row: AgentSuggestionRow): string {
  return row.action_type === 'memory.remember' ? 'an AI note' : row.title;
}

/** Sends the fixed, code-built note to the guest as the approving host. Never throws. */
export async function sendGuestNote(
  row: AgentSuggestionRow,
  access: PropertyAccessContext
): Promise<GuestNoteOutcome> {
  const payload = row.payload as Record<string, unknown>;
  const note = typeof payload.guest_note === 'string' ? payload.guest_note.trim() : '';
  const conversationId =
    typeof payload.conversation_id === 'string' ? payload.conversation_id : null;
  if (payload.notify_guest !== true || !note) return 'not_requested';
  if (!conversationId) return 'no_conversation';
  if (!hasPropertyPermission(access.permissions, GUEST_MESSAGE_PERMISSION)) return 'no_permission';
  try {
    const conv = await getConversationById(row.organization_id, conversationId);
    if (!conv || (conv as { property_id?: string | null }).property_id !== row.property_id) {
      return 'no_conversation';
    }
    const ctx: InboxAccessContext = {
      kind: 'property',
      org: access.org,
      orgId: access.org.id,
      propertyId: access.property.id,
      parkingId: null,
      scope: { propertyId: access.property.id, parkingId: null },
    };
    await sendInboxReply(ctx, conv, access.user.id, note);
    return 'sent';
  } catch (err) {
    console.warn('[agentDecisions] guest note failed:', (err as Error).message);
    return 'failed';
  }
}

async function track(
  row: AgentSuggestionRow,
  access: PropertyAccessContext,
  req: Request,
  decision: 'approved' | 'declined' | 'revised' | 'undone',
  extra: Record<string, unknown> = {}
) {
  await capturePostHogEvent('agent_suggestion_decided', {
    logPrefix: 'agent-suggestions',
    request: req,
    distinctId: access.user.id,
    groups: { organization: row.organization_id, property: row.property_id },
    properties: {
      action_type: row.action_type,
      skill_id: row.skill_id,
      decision,
      certainty: row.certainty,
      priority: row.priority,
      hours_to_decision: hoursSince(row.created_at),
      ...extra,
    },
  });
}

/** The date and guest message on the host's screen; `guest_note` is null when none is sent. */
export type ShownApproval = { scheduled_on: string; guest_note: string | null };

/** Pure: what approving this payload does, in the terms the card shows it. */
export function approvalShown(
  payload: Record<string, unknown>,
  canMessageGuest: boolean
): ShownApproval {
  const sends = canMessageGuest && payload.notify_guest === true && !!payload.conversation_id;
  return {
    scheduled_on: String(payload.scheduled_on ?? ''),
    guest_note: sends && typeof payload.guest_note === 'string' ? payload.guest_note : null,
  };
}

/** Pure: the payload an approval ends up running, by the same steps that save it. */
export function payloadToRun(
  row: Pick<AgentSuggestionRow, 'action_type' | 'payload'>,
  edited: Record<string, unknown> | null,
  today: string
): Record<string, unknown> {
  const current = refreshAgentPayloadForToday(row.action_type, row.payload, today);
  if (!edited || canonicalJson(edited) === canonicalJson(current)) return current;
  const validated = validateAgentEdit(row.action_type, current, edited);
  if (!validated.ok) {
    throw new SuggestionConflictError('invalid_payload', validated.issues.join('; '));
  }
  return refreshAgentPayloadForToday(row.action_type, validated.payload, today);
}

export async function approveSuggestion(input: {
  row: AgentSuggestionRow;
  access: PropertyAccessContext;
  req: Request;
  expectedVersion: number;
  editedPayload?: Record<string, unknown> | null;
  /** Null only for actions without a date or guest message (AI notes). */
  shown: ShownApproval | null;
}): Promise<{ row: AgentSuggestionRow; guestNote: GuestNoteOutcome }> {
  let row = input.row;
  if (row.status !== 'pending') {
    throw new SuggestionConflictError('already_handled', 'Someone already handled this.');
  }
  if (row.payload_version !== input.expectedVersion) throw staleConflict();
  const today = manilaTodayYmd();
  if (input.shown) {
    // Checked before anything is saved, so a refusal leaves the decision as it was.
    const runs = payloadToRun(row, input.editedPayload ?? null, today);
    const canMessage = hasPropertyPermission(input.access.permissions, GUEST_MESSAGE_PERMISSION);
    if (canonicalJson(approvalShown(runs, canMessage)) !== canonicalJson(input.shown)) {
      throw new SuggestionConflictError('changed', 'This changed. Look again before approving.');
    }
  }
  row = await refreshSuggestionForToday(row, today);
  if (input.editedPayload && canonicalJson(input.editedPayload) !== canonicalJson(row.payload)) {
    row = await refreshSuggestionForToday(
      await editSuggestionPayload(row, input.editedPayload),
      today
    );
  }
  const version = row.payload_version;
  const approver = approverFor(input.access, input.req);
  const { row: done } = await executeSuggestion(
    row,
    { approver },
    { expectedVersion: version, mode: 'approved' }
  ).catch((err) => {
    if (err instanceof SuggestionConflictError) err.savedVersion = version;
    throw err;
  });
  const guestNote = await sendGuestNote(done, input.access);
  await patchSuggestionResult(done.id, { guest_note: guestNote });
  await logActivity({
    action: 'agent.suggestion_approved',
    organizationId: done.organization_id,
    propertyId: done.property_id,
    actor: approver.actor,
    targetId: done.id,
    targetLabel: activityLabel(done),
    metadata: {
      action_type: done.action_type,
      skill_id: done.skill_id,
      edited: done.edited,
      guest_note: guestNote,
    },
  });
  await track(done, input.access, input.req, 'approved', {
    edited: done.edited,
    guest_note: guestNote,
  });
  return { row: { ...done, result: { ...(done.result ?? {}), guest_note: guestNote } }, guestNote };
}

export async function declineSuggestionAsHost(input: {
  row: AgentSuggestionRow;
  access: PropertyAccessContext;
  req: Request;
  reason: DeclineReason;
  note?: string | null;
}): Promise<AgentSuggestionRow> {
  const declined = await declineSuggestion(input.row, {
    userId: input.access.user.id,
    reason: input.reason,
    note: input.note,
  });
  await logActivity({
    action: 'agent.suggestion_declined',
    organizationId: declined.organization_id,
    propertyId: declined.property_id,
    actor: buildActorContext('dashboard', { propertyAccess: input.access }, input.req),
    targetId: declined.id,
    targetLabel: activityLabel(declined),
    metadata: { action_type: declined.action_type, reason: input.reason },
  });
  await track(declined, input.access, input.req, 'declined', { reason: input.reason });
  return declined;
}

export const REMEMBER_SKILL_ID = 'host_instruction';

/**
 * A fact the host stated while telling the AI what to change ("call Mang Jun, he's our
 * plumber") becomes its own pending `memory.remember` decision on the same property. Skipped
 * when agents or note proposals are off there, or the property already has that note.
 */
export async function proposeRememberedNote(input: {
  organizationId: string;
  propertyId: string;
  content: string;
}): Promise<AgentSuggestionRow | null> {
  const { organizationId, propertyId } = input;
  const parsed = memoryRememberSchema.safeParse({ content: input.content, kind: 'fact' });
  if (!parsed.success) return null;
  const settings = await getAgentOrgSettings(organizationId);
  if (
    !agentsActiveForProperty(settings, propertyId) ||
    resolveAutonomy(settings.autonomy, 'memory.remember', false) === 'off'
  ) {
    return null;
  }
  const { content } = parsed.data;
  if (await propertyHasNote({ organizationId, propertyId }, content)) return null;
  const hash = (await payloadHash(sameNoteKey(content))).slice(0, 16);
  const { row } = await createSuggestion({
    organizationId,
    propertyId,
    skillId: REMEMBER_SKILL_ID,
    actionType: 'memory.remember',
    title: content,
    summary: 'From what you told the AI',
    priority: 'normal',
    certainty: 'clear',
    payload: parsed.data,
    evidence: [],
    dedupeKey: `remember:${propertyId}:${hash}`,
  });
  return row;
}

const reviseDeps = {
  revisePayload: reviseSuggestionPayload,
  proposeNote: proposeRememberedNote,
  track,
};

/** The note is a side proposal: if it fails, the revision still stands. */
async function proposeNoteSafely(
  propose: typeof proposeRememberedNote,
  input: Parameters<typeof proposeRememberedNote>[0],
  suggestionId: string
): Promise<AgentSuggestionRow | null> {
  try {
    return await propose(input);
  } catch (err) {
    console.warn('[agent-revise] note proposal failed', {
      suggestion_id: suggestionId,
      property_id: input.propertyId,
      error: err instanceof Error ? err.name : 'unknown',
    });
    return null;
  }
}

export async function reviseSuggestionAsHost(
  input: {
    row: AgentSuggestionRow;
    access: PropertyAccessContext;
    req: Request;
    instruction: string;
    /** The host may save AI notes (`org.settings.aiAssistant:edit`). */
    canRemember: boolean;
  },
  deps = reviseDeps
): Promise<{ row: AgentSuggestionRow; note: AgentSuggestionRow | null }> {
  const { payload: revisedPayload, remember } = await deps.revisePayload({
    row: input.row,
    instruction: input.instruction,
    todayYmd: manilaTodayYmd(),
    actorUserId: input.access.user.id,
  });
  const revised = await editSuggestionPayload(input.row, revisedPayload, { revised: true });
  await logActivity({
    action: 'agent.suggestion_revised',
    organizationId: revised.organization_id,
    propertyId: revised.property_id,
    actor: buildActorContext('dashboard', { propertyAccess: input.access }, input.req),
    targetId: revised.id,
    targetLabel: activityLabel(revised),
    metadata: { action_type: revised.action_type, revision_count: revised.revision_count },
  });
  const note =
    remember && input.canRemember
      ? await proposeNoteSafely(
          deps.proposeNote,
          {
            organizationId: revised.organization_id,
            propertyId: input.access.property.id,
            content: remember,
          },
          revised.id
        )
      : null;
  await deps.track(revised, input.access, input.req, 'revised', { note_suggested: !!note });
  return { row: revised, note };
}

export async function undoSuggestionAsHost(input: {
  row: AgentSuggestionRow;
  access: PropertyAccessContext;
  req: Request;
}): Promise<AgentSuggestionRow> {
  const approver = approverFor(input.access, input.req);
  const undone = await undoSuggestion(input.row, { approver });
  await logActivity({
    action: 'agent.suggestion_undone',
    organizationId: undone.organization_id,
    propertyId: undone.property_id,
    actor: approver.actor,
    targetId: undone.id,
    targetLabel: activityLabel(undone),
    metadata: { action_type: undone.action_type, was_auto: input.row.status === 'auto_executed' },
  });
  await track(undone, input.access, input.req, 'undone', {
    was_auto: input.row.status === 'auto_executed',
  });
  return undone;
}
