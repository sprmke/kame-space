import type { DecisionFilter } from '@/features/dashboard/agents/lib/agentDecisionsApi';
import { AI_SETTINGS_SECTION_ID } from '@/features/dashboard/org/lib/aiSettingsLabels';
import { orgSettingsPath } from '@/features/dashboard/org/lib/tenantPaths';

export function parseDecisionFilter(raw: string | null): DecisionFilter {
  return raw === 'done' || raw === 'declined' ? raw : 'pending';
}

export function writeDecisionFilter(params: URLSearchParams, filter: DecisionFilter) {
  const next = new URLSearchParams(params);
  if (filter === 'pending') next.delete('tab');
  else next.set('tab', filter);
  return next;
}

export function agentSettingsHref(orgSlug: string): string {
  return `${orgSettingsPath(orgSlug)}#section-${AI_SETTINGS_SECTION_ID}`;
}
