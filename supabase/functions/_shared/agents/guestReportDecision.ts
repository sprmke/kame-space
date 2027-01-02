/**
 * The guest chat tool `report_maintenance_issue`, routed through Decisions (#846).
 *
 * When the org has agents on, a guest's report becomes a maintenance decision for the host
 * (or runs on its own in auto mode) instead of a maintenance item written straight away. No
 * model call: the guest stated the problem, so certainty is Clear and the facts are keyword-
 * matched. Orgs that have not opted in keep the old behaviour (the caller falls back).
 */

import { manilaTodayYmd } from '../calendarAvailabilityManila.ts';
import { resolvePropertyEntitlements } from '../planEntitlements.ts';
import type { MaintenanceCreateItemPayload } from './agentActions.ts';
import {
  GUEST_REPORT_SKILL,
  maintenanceDedupeKey,
  priorityForIssue,
  resolveAutonomy,
  scheduledOnForPriority,
} from './agentPolicy.ts';
import { agentsActiveForProperty, getAgentOrgSettings } from './agentSettings.ts';
import type { CreateSuggestionInput } from './agentSuggestions.ts';
import { fileProposals, type Step } from './agentWorker.ts';
import {
  guestReportFacts,
  guestReportNotes,
  guestReportTitle,
  reportSubject,
} from './guestFacts.ts';
import { maintenanceGuestNote } from './guestNote.ts';

export type GuestReportOutcome =
  'filed' | 'auto_done' | 'autonomy_off' | 'agents_inactive' | 'failed';

/**
 * Pure: the decision a guest's own report becomes. The guest's words go only into the evidence,
 * which needs `inbox:view`; the title and notes reach every member who can see maintenance.
 */
export function buildGuestReportProposal(input: {
  organizationId: string;
  propertyId: string;
  conversationId: string | null;
  guestUserId: string;
  description: string;
  todayYmd: string;
  notifyGuest: boolean;
}): CreateSuggestionInput {
  const facts = guestReportFacts(input.description);
  const { category } = facts;
  const priority = priorityForIssue(facts.urgent ? 'urgent' : 'normal', 'degrades_stay', true);
  const scheduledOn = scheduledOnForPriority(priority, input.todayYmd);
  const notifyGuest = input.notifyGuest && Boolean(input.conversationId);
  const payload: MaintenanceCreateItemPayload = {
    label: guestReportTitle(facts),
    category,
    priority,
    scheduled_on: scheduledOn,
    notes: guestReportNotes(facts, priority),
    recurrence_interval: null,
    conversation_id: input.conversationId,
    notify_guest: notifyGuest,
    guest_note: notifyGuest ? maintenanceGuestNote(scheduledOn, input.todayYmd) : null,
  };
  return {
    organizationId: input.organizationId,
    propertyId: input.propertyId,
    skillId: GUEST_REPORT_SKILL,
    actionType: 'maintenance.create_item',
    title: payload.label,
    summary: null,
    rationale: 'A guest staying now reported this through the AI receptionist.',
    priority,
    certainty: 'clear',
    payload: payload as Record<string, unknown>,
    evidence: [
      {
        kind: 'guest_report',
        conversationId: input.conversationId,
        excerpt: input.description,
        subject: reportSubject(facts),
        at: new Date().toISOString(),
      },
    ],
    dedupeKey: maintenanceDedupeKey({
      propertyId: input.propertyId,
      conversationId: input.conversationId,
      category,
      fallbackId: input.guestUserId,
    }),
  };
}

type GuestReport = {
  organizationId: string;
  propertyId: string;
  conversationId: string | null;
  guestUserId: string;
  description: string;
};

const reportDeps = {
  getSettings: getAgentOrgSettings,
  getEntitlements: resolvePropertyEntitlements,
  file: fileProposals,
};

/**
 * Never throws: a guest's report must reach the host. `failed` means no decision was stored, so
 * the caller writes the maintenance item itself.
 */
export async function fileGuestMaintenanceReport(
  input: GuestReport,
  deps = reportDeps
): Promise<GuestReportOutcome> {
  const steps: Step[] = [];
  try {
    return await fileReport(input, deps, steps);
  } catch (err) {
    const stored = steps.some((step) => step.name === 'file' && step.outcome === 'ok');
    console.warn('[guestReportDecision] report failed', {
      property_id: input.propertyId,
      stored,
      error: err instanceof Error ? err.name : 'unknown',
    });
    return stored ? 'filed' : 'failed';
  }
}

async function fileReport(
  input: GuestReport,
  deps: typeof reportDeps,
  steps: Step[]
): Promise<GuestReportOutcome> {
  const settings = await deps.getSettings(input.organizationId);
  if (!agentsActiveForProperty(settings, input.propertyId)) return 'agents_inactive';
  const entitlements = await deps.getEntitlements(input.propertyId);
  if (!entitlements.aiDashboardAssistant) return 'agents_inactive';
  if (resolveAutonomy(settings.autonomy, 'maintenance.create_item', true) === 'off') {
    return 'autonomy_off';
  }
  const proposal = buildGuestReportProposal({
    ...input,
    todayYmd: manilaTodayYmd(),
    notifyGuest: settings.notifyGuest,
  });
  const filed = await deps.file([proposal], settings.autonomy, steps);
  return filed.autoExecuted > 0 ? 'auto_done' : 'filed';
}
