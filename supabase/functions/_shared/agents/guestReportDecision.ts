/**
 * The guest chat tool `report_maintenance_issue`, routed through Decisions (#846).
 *
 * When the org has agents on, a guest's report becomes a maintenance decision for the host
 * (or runs on its own in auto mode) instead of a maintenance item written straight away. No
 * model call: the guest stated the problem, so certainty is Clear and the category is keyword-
 * matched. Orgs that have not opted in keep the old behaviour (the caller falls back).
 */

import { manilaTodayYmd } from '../calendarAvailabilityManila.ts';
import { resolvePropertyEntitlements } from '../planEntitlements.ts';
import { maintenanceGuestNote, type MaintenanceCreateItemPayload } from './agentActions.ts';
import {
  clipText,
  maintenanceCategoryFor,
  maintenanceDedupeKey,
  priorityForIssue,
  resolveAutonomy,
  scheduledOnForPriority,
} from './agentPolicy.ts';
import { agentsActiveForProperty, getAgentOrgSettings } from './agentSettings.ts';
import type { CreateSuggestionInput } from './agentSuggestions.ts';
import { fileProposals } from './agentWorker.ts';

export const GUEST_REPORT_SKILL = 'guest_chat_report';

export type GuestReportOutcome = 'filed' | 'auto_done' | 'autonomy_off' | 'agents_inactive';

/** Pure: the decision a guest's own report becomes. */
export function buildGuestReportProposal(input: {
  organizationId: string;
  propertyId: string;
  conversationId: string | null;
  guestUserId: string;
  description: string;
  todayYmd: string;
  notifyGuest: boolean;
}): CreateSuggestionInput {
  const category = maintenanceCategoryFor(input.description);
  const priority = priorityForIssue('normal', 'degrades_stay', true);
  const scheduledOn = scheduledOnForPriority(priority, input.todayYmd);
  const notifyGuest = input.notifyGuest && Boolean(input.conversationId);
  const payload: MaintenanceCreateItemPayload = {
    label: clipText(input.description, 80) || 'Guest-reported issue',
    category,
    priority,
    scheduled_on: scheduledOn,
    notes: `Reported by a guest staying now, via the AI receptionist: "${clipText(input.description, 1500)}"`,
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

export async function fileGuestMaintenanceReport(input: {
  organizationId: string;
  propertyId: string;
  conversationId: string | null;
  guestUserId: string;
  description: string;
}): Promise<GuestReportOutcome> {
  const settings = await getAgentOrgSettings(input.organizationId);
  if (!agentsActiveForProperty(settings, input.propertyId)) return 'agents_inactive';
  const entitlements = await resolvePropertyEntitlements(input.propertyId);
  if (!entitlements.aiDashboardAssistant) return 'agents_inactive';
  if (resolveAutonomy(settings.autonomy, 'maintenance.create_item', true) === 'off') {
    return 'autonomy_off';
  }
  const proposal = buildGuestReportProposal({
    ...input,
    todayYmd: manilaTodayYmd(),
    notifyGuest: settings.notifyGuest,
  });
  const filed = await fileProposals([proposal], settings.autonomy, []);
  return filed.autoExecuted > 0 ? 'auto_done' : 'filed';
}
