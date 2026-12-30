import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { type AgentHealthRow, summarizeAgentHealth } from './agentHealthSummary.ts';

const row = (
  dimension: string,
  key: string,
  total: number | string,
  extra: Partial<AgentHealthRow> = {}
): AgentHealthRow => ({
  dimension,
  key,
  total,
  latency_p50_ms: null,
  latency_p95_ms: null,
  credits: 0,
  ...extra,
});

Deno.test('summarizeAgentHealth: empty rollup has no rates', () => {
  const h = summarizeAgentHealth([]);
  assertEquals(h.runs, 0);
  assertEquals(h.failureRatePct, null);
  assertEquals(h.acceptRatePct, null);
  assertEquals(h.editRatePct, null);
  assertEquals(h.latencyP95Ms, null);
  assertEquals(h.skipReasons, []);
});

Deno.test('summarizeAgentHealth: runs, failures and latency', () => {
  const h = summarizeAgentHealth([
    row('run_status', 'proposed', '6', { credits: '1.25' }),
    row('run_status', 'noop', 3, { credits: '0.5' }),
    row('run_status', 'failed', 2),
    row('run_status', 'skipped', 9),
    row('triage_runs', 'all', 8, { latency_p50_ms: 700, latency_p95_ms: 2400 }),
    row('triage_runs', 'failed', 1, { latency_p50_ms: 700, latency_p95_ms: 2400 }),
    row('skip_reason', 'trivial', 7),
    row('skip_reason', 'no_property', 3),
    row('error_code', 'model_error', 1),
  ]);
  assertEquals(h.runs, 20);
  assertEquals(h.failedRuns, 2);
  assertEquals([h.triageRuns, h.triageFailed], [8, 1]);
  assertEquals(h.failureRatePct, 12.5);
  assertEquals(h.latencyP50Ms, 700);
  assertEquals(h.latencyP95Ms, 2400);
  assertEquals(h.credits, 1.75);
  assertEquals(h.skipReasons, [
    { key: 'trivial', count: 7 },
    { key: 'no_property', count: 3 },
  ]);
  assertEquals(h.errorCodes, [{ key: 'model_error', count: 1 }]);
});

Deno.test('summarizeAgentHealth: host agreement and edit rates', () => {
  const h = summarizeAgentHealth([
    row('suggestion_status', 'executed', 8),
    row('suggestion_status', 'declined', 1),
    row('suggestion_status', 'undone', 1),
    row('suggestion_status', 'pending', 4),
    row('suggestion_status', 'auto_executed', 2),
    row('suggestion_status', 'expired', 1),
    row('suggestion_edited', 'edited', 2),
    row('event_status', 'dead', 1),
    row('event_status', 'pending', 2),
    row('event_status', 'processing', 1),
  ]);
  assertEquals(h.prepared, 17);
  assertEquals(h.waiting, 4);
  assertEquals(h.acceptRatePct, 80);
  assertEquals(h.editRatePct, 25);
  assertEquals(h.autoDone, 2);
  assertEquals(h.expired, 1);
  assertEquals(h.deadEvents, 1);
  assertEquals(h.queuedEvents, 3);
});
