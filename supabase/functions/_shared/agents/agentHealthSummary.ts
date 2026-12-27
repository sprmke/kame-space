/**
 * Shapes the `super_admin_agent_health` rollup (migration 20261352000300) for the agent health
 * card on the AI Usage tab. Mirror of the response type:
 * ui/.../super-admin/hooks/useSuperAdminAiUsage.ts#AgentHealth.
 */

import { num } from '../aiUsageConsoleSummary.ts';

export type AgentHealthRow = {
  dimension: string;
  key: string;
  total: number | string;
  latency_p50_ms: number | null;
  latency_p95_ms: number | null;
  credits: number | string;
};

export type AgentHealthCount = { key: string; count: number };

export type AgentHealth = {
  runs: number;
  failedRuns: number;
  /** Failed share of the runs that called the model. */
  failureRatePct: number | null;
  latencyP50Ms: number | null;
  latencyP95Ms: number | null;
  credits: number;
  skipReasons: AgentHealthCount[];
  errorCodes: AgentHealthCount[];
  prepared: number;
  waiting: number;
  declined: number;
  autoDone: number;
  undone: number;
  expired: number;
  /** Approved / (approved + declined + undone): how often hosts agree with the AI. */
  acceptRatePct: number | null;
  /** Share of approvals the host edited first. */
  editRatePct: number | null;
  deadEvents: number;
  queuedEvents: number;
};

const pct = (part: number, whole: number): number | null =>
  whole === 0 ? null : Math.round((part / whole) * 1000) / 10;

export function summarizeAgentHealth(rows: AgentHealthRow[]): AgentHealth {
  const of = (dimension: string) => rows.filter((r) => r.dimension === dimension);
  const count = (dimension: string, key: string) =>
    num(of(dimension).find((r) => r.key === key)?.total);
  const ranked = (dimension: string): AgentHealthCount[] =>
    of(dimension)
      .map((r) => ({ key: r.key, count: num(r.total) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

  const runRows = of('run_status');
  const runs = runRows.reduce((sum, r) => sum + num(r.total), 0);
  const model = of('model_runs')[0];
  const modelRuns = num(model?.total);
  const failedRuns = count('run_status', 'failed');

  const approved = count('suggestion_status', 'executed');
  const declined = count('suggestion_status', 'declined');
  const undone = count('suggestion_status', 'undone');
  const approvedEdited = count('suggestion_edited', 'edited');

  return {
    runs,
    failedRuns,
    failureRatePct: pct(failedRuns, modelRuns),
    latencyP50Ms: model?.latency_p50_ms ?? null,
    latencyP95Ms: model?.latency_p95_ms ?? null,
    credits: Math.round(runRows.reduce((sum, r) => sum + num(r.credits), 0) * 100) / 100,
    skipReasons: ranked('skip_reason'),
    errorCodes: ranked('error_code'),
    prepared: of('suggestion_status').reduce((sum, r) => sum + num(r.total), 0),
    waiting: count('suggestion_status', 'pending'),
    declined,
    autoDone: count('suggestion_status', 'auto_executed'),
    undone,
    expired: count('suggestion_status', 'expired'),
    acceptRatePct: pct(approved, approved + declined + undone),
    editRatePct: pct(approvedEdited, approved),
    deadEvents: count('event_status', 'dead'),
    queuedEvents: count('event_status', 'pending') + count('event_status', 'processing'),
  };
}
