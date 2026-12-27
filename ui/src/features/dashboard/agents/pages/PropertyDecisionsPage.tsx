import { useCallback } from 'react';

import { useSearchParams } from 'react-router-dom';

import { DecisionsPanel } from '@/features/dashboard/agents/components/DecisionsPanel';
import { useDecisionCounts } from '@/features/dashboard/agents/hooks/useDecisions';
import type { DecisionFilter } from '@/features/dashboard/agents/lib/agentDecisionsApi';
import { DECISIONS_TITLE } from '@/features/dashboard/agents/lib/decisionLabels';
import {
  agentSettingsHref,
  parseDecisionFilter,
  writeDecisionFilter,
} from '@/features/dashboard/agents/lib/decisionsPageState';
import { useOrgContext } from '@/features/dashboard/org/components/RequireOrgContext';
import { propertyInboxPath } from '@/features/dashboard/org/lib/tenantPaths';
import { useOrgPermissions } from '@/features/dashboard/team/hooks/useOrgPermissions';
import { usePropertyPermissions } from '@/features/dashboard/team/hooks/usePropertyPermissions';
import { hasPropertyPermission } from '@/features/dashboard/team/lib/propertyPermissions';

import { AdminMobilePage } from '@/components/mobile/MobileBrandHero';

export function PropertyDecisionsPage() {
  const { property, orgSlug, propertySlug } = useOrgContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = parseDecisionFilter(searchParams.get('tab'));
  const scope = { propertyId: property.id };
  const counts = useDecisionCounts(scope);
  const { data: access } = usePropertyPermissions();
  const { data: orgAccess } = useOrgPermissions();

  const permissions = access?.permissions;
  const canDecide = hasPropertyPermission(permissions, 'maintenance.reminders:add');
  const canUndo = hasPropertyPermission(permissions, 'maintenance.reminders:delete');
  const canOpenInbox = hasPropertyPermission(permissions, 'inbox:view');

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
        canDecide={() => canDecide}
        canUndo={() => canUndo}
        threadHref={(decision) =>
          canOpenInbox && decision.payload.conversation_id
            ? `${propertyInboxPath(orgSlug, propertySlug)}?conversationId=${decision.payload.conversation_id}`
            : null
        }
      />
    </AdminMobilePage>
  );
}
