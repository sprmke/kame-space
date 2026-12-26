/**
 * Last-30-day decision numbers per action type: what the host sees next to each autonomy choice
 * and what the "you could let the AI do this" hint is based on.
 */

import { createServiceClient } from '../orgAuth.ts';
import { AGENT_ACTION_TYPES, type AgentActionType, canSuggestPromotion } from './agentPolicy.ts';

export type ActionStats = {
  prepared: number;
  approvedUnchanged: number;
  approvedEdited: number;
  declined: number;
  autoDone: number;
  undone: number;
  waiting: number;
  canPromote: boolean;
};

type Row = { action_type: string; status: string; edited: boolean };

export function summarizeActionStats(rows: Row[]): Record<AgentActionType, ActionStats> {
  const out = {} as Record<AgentActionType, ActionStats>;
  for (const type of AGENT_ACTION_TYPES) {
    const mine = rows.filter((r) => r.action_type === type);
    const approvedUnchanged = mine.filter((r) => r.status === 'executed' && !r.edited).length;
    const approvedEdited = mine.filter((r) => r.status === 'executed' && r.edited).length;
    const declined = mine.filter((r) => r.status === 'declined').length;
    const undone = mine.filter((r) => r.status === 'undone').length;
    const decided = approvedUnchanged + approvedEdited + declined + undone;
    out[type] = {
      prepared: mine.length,
      approvedUnchanged,
      approvedEdited,
      declined,
      autoDone: mine.filter((r) => r.status === 'auto_executed').length,
      undone,
      waiting: mine.filter((r) => r.status === 'pending').length,
      canPromote: canSuggestPromotion({ decided, approvedUnchanged, undone }),
    };
  }
  return out;
}

export async function loadActionStats(
  organizationId: string
): Promise<Record<AgentActionType, ActionStats>> {
  const { data, error } = await createServiceClient()
    .from('agent_suggestions')
    .select('action_type, status, edited')
    .eq('organization_id', organizationId)
    .gte('created_at', new Date(Date.now() - 30 * 86400_000).toISOString())
    .limit(5000);
  if (error) throw new Error(`agent stats read failed: ${error.message}`);
  return summarizeActionStats((data ?? []) as Row[]);
}
