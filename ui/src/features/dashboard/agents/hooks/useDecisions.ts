import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  decide,
  fetchDecisionCounts,
  fetchDecisions,
  type DecideInput,
  type DecidedRow,
  type Decision,
  type DecisionFilter,
  type DecisionScope,
} from '@/features/dashboard/agents/lib/agentDecisionsApi';
import { MAINTENANCE_SUMMARY_KEY } from '@/features/dashboard/maintenance/hooks/useMaintenanceSummary';
import { AGENT_MEMORIES_KEY } from '@/features/dashboard/agents/hooks/useAgentMemories';

export const DECISIONS_KEY = ['agent-decisions'] as const;
export const DECISION_COUNTS_KEY = ['agent-decision-counts'] as const;

function scopeKey(scope: DecisionScope | null): string {
  if (!scope) return 'none';
  return 'propertyId' in scope ? `p:${scope.propertyId}` : `o:${scope.orgSlug}`;
}

export function useDecisions(scope: DecisionScope | null, filter: DecisionFilter) {
  return useQuery({
    queryKey: [...DECISIONS_KEY, scopeKey(scope), filter],
    queryFn: () => fetchDecisions(scope as DecisionScope, filter),
    enabled: !!scope,
    staleTime: 30_000,
  });
}

/** Pending count for the nav badge. `enabled` is false until the org turns agents on. */
export function useDecisionCounts(scope: DecisionScope | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: [...DECISION_COUNTS_KEY, scopeKey(scope)],
    queryFn: () => fetchDecisionCounts(scope as DecisionScope),
    enabled: !!scope && options?.enabled !== false,
    staleTime: 60_000,
    refetchInterval: (query) => (query.state.data?.enabled === false ? false : 120_000),
    refetchIntervalInBackground: false,
  });
}

export function useDecide() {
  const queryClient = useQueryClient();
  return useMutation<DecidedRow, Error, DecideInput>({
    mutationFn: decide,
    onSuccess: (updated) => {
      queryClient.setQueriesData<Decision[]>({ queryKey: DECISIONS_KEY }, (rows) =>
        rows?.map((row) => (row.id === updated.id ? { ...row, ...updated } : row))
      );
    },
    onSettled: (_row, error) => {
      const decisions = queryClient.invalidateQueries({ queryKey: DECISIONS_KEY });
      void queryClient.invalidateQueries({ queryKey: DECISION_COUNTS_KEY });
      void queryClient.invalidateQueries({ queryKey: ['maintenance-items'] });
      void queryClient.invalidateQueries({ queryKey: MAINTENANCE_SUMMARY_KEY });
      void queryClient.invalidateQueries({ queryKey: AGENT_MEMORIES_KEY });
      // After a failure the next try needs the decision's current version, so wait for it.
      return error ? decisions : undefined;
    },
  });
}
