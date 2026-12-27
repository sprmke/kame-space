import { useCallback, useMemo } from 'react';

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
import { useProperties } from '@/features/dashboard/org/hooks/useOrganizations';
import { useOrgSlugParam } from '@/features/dashboard/org/lib/adminApiScope';
import { propertyInboxPath } from '@/features/dashboard/org/lib/tenantPaths';
import { useOrgPermissions } from '@/features/dashboard/team/hooks/useOrgPermissions';

import { AdminMobilePage } from '@/components/mobile/MobileBrandHero';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const ALL = 'all';

export function OrgDecisionsPage() {
  const orgSlug = useOrgSlugParam() ?? '';
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = parseDecisionFilter(searchParams.get('tab'));
  const propertyFilter = searchParams.get('property');
  const scope = orgSlug ? { orgSlug } : null;
  const counts = useDecisionCounts(scope);
  const { data: propertiesData } = useProperties(orgSlug || undefined);
  const { data: orgAccess } = useOrgPermissions();

  const properties = useMemo(() => propertiesData?.properties ?? [], [propertiesData]);
  const byId = useMemo(() => new Map(properties.map((p) => [p.id, p])), [properties]);

  const setFilter = useCallback(
    (next: DecisionFilter) =>
      setSearchParams((params) => writeDecisionFilter(params, next), { replace: true }),
    [setSearchParams]
  );

  const setProperty = (value: string) =>
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params);
        if (value === ALL) next.delete('property');
        else next.set('property', value);
        return next;
      },
      { replace: true }
    );

  const propertyPicker =
    properties.length > 1 ? (
      <Select value={propertyFilter ?? ALL} onValueChange={setProperty}>
        <SelectTrigger
          className="h-10 min-h-[44px] w-full sm:min-h-10 sm:w-56"
          aria-label="Property"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All properties</SelectItem>
          {properties.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ) : null;

  return (
    <AdminMobilePage
      title={DECISIONS_TITLE}
      titleId="org-decisions-heading"
      desktopActions={propertyPicker}
      desktopActionsClassName="w-full sm:w-auto"
    >
      {propertyPicker ? <div className="lg:hidden">{propertyPicker}</div> : null}
      <DecisionsPanel
        scope={scope}
        filter={filter}
        onFilterChange={setFilter}
        propertyFilter={propertyFilter}
        agentsEnabled={counts.data?.enabled ?? true}
        settingsHref={orgAccess?.canEditAiAssistant ? agentSettingsHref(orgSlug) : null}
        // The server checks each property's permission on every decision.
        canDecide={() => true}
        canUndo={() => true}
        propertyName={(decision) =>
          decision.propertyId ? (byId.get(decision.propertyId)?.name ?? null) : null
        }
        threadHref={(decision) => {
          const property = decision.propertyId ? byId.get(decision.propertyId) : null;
          const conversationId = decision.payload.conversation_id;
          return property && conversationId
            ? `${propertyInboxPath(orgSlug, property.slug)}?conversationId=${conversationId}`
            : null;
        }}
      />
    </AdminMobilePage>
  );
}
