import { cronPostContract } from '../harness/cronPostContract.ts';

cronPostContract('agent-worker-cron', 'AGENT_WORKER_CRON_SECRET', 'x-agent-worker-cron-secret');
