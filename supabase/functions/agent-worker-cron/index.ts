/**
 * agent-worker-cron — drains the agent outbox (#846).
 * Trigger: hosted pg_cron every 30 s via `sync_agent_worker_cron()`, gated on `agent_events_due()`
 * so idle runs cost no invocations. Plan: docs/workflow/in-progress/agentic-operations-platform.md
 */

import { runAgentWorker } from '../_shared/agents/agentWorker.ts';
import { verifyCronSecret } from '../_shared/cronSecretGate.ts';
import { serveCronPost } from '../_shared/serveEdge.ts';

function verifyAgentWorkerCronSecret(req: Request): boolean {
  return verifyCronSecret(req, {
    envKey: 'AGENT_WORKER_CRON_SECRET',
    headerName: 'x-agent-worker-cron-secret',
  });
}

serveCronPost('agent-worker-cron', verifyAgentWorkerCronSecret, () => runAgentWorker());
