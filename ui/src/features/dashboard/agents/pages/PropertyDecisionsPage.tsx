import { useCallback } from 'react';

import { useSearchParams } from 'react-router-dom';

import { DecisionsPanel } from '@/features/dashboard/agents/components/DecisionsPanel';
import { useDecisionCounts } from '@/features/dashboard/agents/hooks/useDecisions';
import type { DecisionFilter } from '@/features/dashboard/agents/lib/agentDecisionsApi';
import {
  DECISIONS_TITLE,
  decisionConversationId,
} from '@/features/dashboard/agents/lib/decisionLabels';
import {
  agentSettingsHref,
  parseDecisionFilter,
  writeDecisionFilter,
} from '@/features/dashboard/agents/lib/decisionsPageState';
import { useOrgContext } from '@/features/dashboard/org/components/RequireOrgContext';
import { propertyInboxPath } from '@/features/dashboard/org/lib/tenantPaths';
import { useOrgPermissions } from '@/features/dashboard/team/hooks/useOrgPermissions';

import { AdminMobilePage } from '@/components/mobile/MobileBrandHero';

export function PropertyDecisionsPage() {
  const { property, orgSlug, propertySlug } = useOrgContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = parseDecisionFilter(searchParams.get('tab'));
  const scope = { propertyId: property.id };
  const counts = useDecisionCounts(scope);
  const { data: orgAccess } = useOrgPermissions();

  const setFilter = useCallback(
    (next: DecisionFilter) =>
      setSearchParams((params) => writeDecisionFilter(params, next), { replace: true }),
    [setSearchParams]
  );

  return (
    <AdminMobilePage title={DECISIONS_TITLE} titleId="decisions-heading">
      <DecisionsPanel
        scope={scope}
        filter={filter}
        onFilterChange={setFilter}
        agentsEnabled={counts.data?.enabled ?? true}
        settingsHref={orgAccess?.canEditAiAssistant ? agentSettingsHref(orgSlug) : null}
        threadHref={(decision) => {
          const conversationId = decisionConversationId(decision);
          return conversationId
            ? `${propertyInboxPath(orgSlug, propertySlug)}?conversationId=${conversationId}`
            : null;
        }}
      />
    </AdminMobilePage>
  );
}
