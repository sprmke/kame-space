/** Own file: the shared service client keeps the first `fetch` it sees, so every test uses `stub`. */
import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { enforceChainOverrides } from '../aiModelRouter.ts';
import { reportBreakerTrip } from './breakerReport.ts';
import { resetBreakersForTests } from './chainRunner.ts';
import { generateText, type LlmRequest } from './llmClient.ts';
import { generateWithTools } from './llmTools.ts';

const ENV: Record<string, string | null> = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_SERVICE_ROLE_KEY: 'test',
  ANTHROPIC_API_KEY: 'empty',
  GEMINI_API_KEYS: 'free',
  OPENAI_API_KEY: null,
  GEMINI_API_KEY: null,
  GROQ_API_KEY: null,
  AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT: 'anthropic,gemini_free',
};

const request: LlmRequest = {
  feature: 'import_column_map',
  prompt: { id: 'test_prompt', version: '2026-12-27.1' },
  system: 'Map columns.',
  user: 'Name, Date',
  billing: { organizationId: 'org-1', quotaChecked: true },
};

type SavedRow = { probe_id: string; status: string; detail: string; meta: { down_until: string } };

/** `system_health_probe_results`, answering inserts and filtered updates as PostgREST does. */
const table = new Map<string, SavedRow>();

function writeRow(url: URL, init?: RequestInit): void {
  const row: SavedRow = JSON.parse(String(init?.body));
  const saved = table.get(row.probe_id);
  if (init?.method === 'POST') {
    const prefer = new Headers(init.headers).get('prefer') ?? '';
    if (!saved || prefer.includes('resolution=merge-duplicates')) table.set(row.probe_id, row);
    return;
  }
  const before = url.searchParams.get('meta->>down_until')?.replace(/^lt\./, '');
  const isMatch = url.searchParams.get('probe_id') === `eq.${row.probe_id}`;
  if (saved && isMatch && (!before || saved.meta.down_until < before)) table.set(row.probe_id, row);
}

const stub = ((input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(String(input));
  if (url.pathname.endsWith('/system_health_probe_results')) writeRow(url, init);
  if (url.host === 'db.test') return Promise.resolve(Response.json([]));
  return Promise.resolve(
    url.host.includes('anthropic')
      ? Response.json(
          { error: { type: 'billing_error', message: 'Your credit balance is too low' } },
          { status: 400 }
        )
      : Response.json({ candidates: [{ content: { parts: [{ text: '{}' }] } }] })
  );
}) as typeof fetch;

/** Rows saved by `run`, once all of its after-response work is done. */
async function savedRows(run: () => Promise<unknown>): Promise<SavedRow[]> {
  const realFetch = globalThis.fetch;
  const before = Object.keys(ENV).map((key) => [key, Deno.env.get(key)] as const);
  for (const [key, value] of Object.entries(ENV)) {
    if (value === null) Deno.env.delete(key);
    else Deno.env.set(key, value);
  }
  const pending: Promise<unknown>[] = [];
  const edgeRuntime = { waitUntil: (work: Promise<unknown>) => pending.push(work) };
  Object.assign(globalThis, { EdgeRuntime: edgeRuntime });
  resetBreakersForTests();
  table.clear();
  globalThis.fetch = stub;
  try {
    await run();
    await Promise.all(pending);
    return [...table.values()];
  } finally {
    globalThis.fetch = realFetch;
    Reflect.deleteProperty(globalThis, 'EdgeRuntime');
    for (const [key, value] of before) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  }
}

/** Claude is out of credit, so Gemini answers. */
async function answerFromGemini(billing: LlmRequest['billing']): Promise<void> {
  const result = await generateText({ ...request, billing });
  assertEquals([result.provider, result.fallbackUsed], ['gemini', true]);
}

Deno.test('a provider out of credit is saved for the health page', async () => {
  const [row] = await savedRows(() => answerFromGemini(request.billing));
  assertEquals(
    [row.probe_id, row.status, row.detail],
    ['ai_breaker.anthropic:claude-haiku-5-5:quota_exhausted', 'warn', 'quota_exhausted']
  );
});

Deno.test('a tool round reports its trips too', async () => {
  enforceChainOverrides(true);
  const rows = await savedRows(() =>
    generateWithTools({ ...request, user: 'Hi', feature: 'dashboard_assistant' })
  ).finally(() => enforceChainOverrides(false));
  assertEquals(
    rows.map((row) => row.probe_id),
    ['ai_breaker.anthropic:claude-sonnet-5-5:quota_exhausted']
  );
});

Deno.test('calls with no organization (evals, probes) save nothing', async () => {
  assertEquals(await savedRows(() => answerFromGemini({ organizationId: null })), []);
});

Deno.test('the longest trip stays saved, whichever isolate reports last', async () => {
  const short = Date.parse('2026-12-28T04:00:00Z');
  const long = Date.parse('2026-12-28T04:10:00Z');
  const step = { provider: 'anthropic', model: 'claude-haiku-5-5' } as const;
  for (const order of [
    [long, short],
    [short, long],
  ]) {
    const rows = await savedRows(async () => {
      for (const downUntil of order) {
        await reportBreakerTrip({ step, code: 'rate_limited', downUntil });
      }
    });
    assertEquals(
      rows.map((row) => row.meta.down_until),
      ['2026-12-28T04:10:00.000Z']
    );
  }
});
