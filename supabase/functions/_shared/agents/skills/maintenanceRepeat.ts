/**
 * Skill: repeat maintenance -> preventive check. Code only, no model call.
 *
 * When the same category breaks three times in 90 days at one property, suggest a recurring
 * preventive check. Skips when one already exists, or when the host declined the same idea in
 * the last 90 days (a "no" is remembered).
 */

import { addDaysYmd, manilaTodayYmd } from '../../calendarAvailabilityManila.ts';
import { escapeIlike } from '../../dashboardAssistantConversations.ts';
import { createServiceClient } from '../../orgAuth.ts';
import type { MaintenanceCreateItemPayload } from '../agentActions.ts';
import { normalizeMaintenanceCategory } from '../agentPolicy.ts';
import type { CreateSuggestionInput } from '../agentSuggestions.ts';

export const MAINTENANCE_REPEAT_SKILL = 'maintenance_repeat';
export const REPEAT_THRESHOLD = 3;
export const REPEAT_WINDOW_DAYS = 90;

export type RepeatHistory = {
  /** Non-recurring items in this category created in the window. */
  recentCount: number;
  /** An upcoming recurring item in this category already exists. */
  hasRecurring: boolean;
  /** The host declined this same preventive idea within the window. */
  declinedRecently: boolean;
};

export function repeatDedupeKey(propertyId: string, category: string): string {
  return `maintenance_repeat:${propertyId}:${category.toLowerCase().replace(/\s+/g, '_')}`;
}

/** Pure decision + proposal. Null means "nothing to suggest". */
export function buildRepeatProposal(input: {
  organizationId: string;
  propertyId: string;
  category: string;
  history: RepeatHistory;
  todayYmd: string;
  sourceEventId?: string | null;
}): CreateSuggestionInput | null {
  const category = normalizeMaintenanceCategory(input.category);
  if (category === 'Other') return null;
  const { recentCount, hasRecurring, declinedRecently } = input.history;
  if (recentCount < REPEAT_THRESHOLD || hasRecurring || declinedRecently) return null;

  const payload: MaintenanceCreateItemPayload = {
    label: `Preventive ${category.toLowerCase()} check`,
    category,
    priority: 'low',
    scheduled_on: addDaysYmd(input.todayYmd, 14),
    notes: `Suggested because ${recentCount} ${category.toLowerCase()} issues were logged in the last ${REPEAT_WINDOW_DAYS} days.`,
    recurrence_interval: 'quarterly',
    conversation_id: null,
    notify_guest: false,
    guest_note: null,
  };

  return {
    organizationId: input.organizationId,
    propertyId: input.propertyId,
    skillId: MAINTENANCE_REPEAT_SKILL,
    actionType: 'maintenance.create_item',
    title: payload.label,
    summary: `A quarterly ${category.toLowerCase()} check, starting ${payload.scheduled_on}.`,
    rationale: `${recentCount} ${category.toLowerCase()} items in ${REPEAT_WINDOW_DAYS} days. A regular check can catch the next one early.`,
    priority: 'low',
    certainty: 'likely',
    payload: payload as Record<string, unknown>,
    evidence: [],
    dedupeKey: repeatDedupeKey(input.propertyId, category),
    sourceEventId: input.sourceEventId ?? null,
  };
}

export async function loadRepeatHistory(input: {
  organizationId: string;
  propertyId: string;
  category: string;
  todayYmd?: string;
}): Promise<RepeatHistory> {
  const sb = createServiceClient();
  const today = input.todayYmd ?? manilaTodayYmd();
  const since = new Date(Date.now() - REPEAT_WINDOW_DAYS * 86400_000).toISOString();
  const [recent, recurring, declined] = await Promise.all([
    sb
      .from('maintenance_items')
      .select('id', { count: 'exact', head: true })
      .eq('property_id', input.propertyId)
      .ilike('category', escapeIlike(input.category))
      .is('recurrence_series_id', null)
      .gte('created_at', since),
    sb
      .from('maintenance_items')
      .select('id', { count: 'exact', head: true })
      .eq('property_id', input.propertyId)
      .ilike('category', escapeIlike(input.category))
      .not('recurrence_series_id', 'is', null)
      .gte('scheduled_on', today),
    sb
      .from('agent_suggestions')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', input.organizationId)
      .eq(
        'dedupe_key',
        repeatDedupeKey(input.propertyId, normalizeMaintenanceCategory(input.category))
      )
      .in('status', ['declined', 'undone'])
      .gte('updated_at', since),
  ]);
  return {
    recentCount: recent.count ?? 0,
    hasRecurring: (recurring.count ?? 0) > 0,
    declinedRecently: (declined.count ?? 0) > 0,
  };
}
