import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { getMountedEdgeHandler } from '../../_shared/serveEdge.ts';
import { authenticatedPostContract } from '../harness/authenticatedPostContract.ts';

const FN = 'dashboard-assistant-chat';

authenticatedPostContract(FN);

const USER = '11111111-1111-4111-8111-111111111111';
const ORG = { id: 'org-1', owner_id: USER, name: 'Own', slug: 'own', settings: {} };

/** The rows the handler needs to get to the model call; every other table is empty. */
const ROWS: Record<string, unknown> = {
  organizations: ORG,
  ai_dashboard_assistant_global_settings: { enabled: true },
  ai_dashboard_assistant_org_settings: { enabled: true },
  properties: { id: 'property-1' },
  pricing_plans: { id: 'plan-1', code: 'plan', features: { aiDashboardAssistant: true } },
  ai_dashboard_assistant_conversations: { id: 'conversation-1', user_id: USER },
  ai_dashboard_assistant_messages: { id: 'message-1' },
};

/**
 * Chat messages written to the database. Shared, because the Supabase client keeps the `fetch` it
 * was created with, so later tests still reach the first test's stub.
 */
const savedMessages: unknown[] = [];

/** Sign-in and database answers. */
async function supabaseAnswer(request: Request) {
  const { pathname } = new URL(request.url);
  if (pathname === '/auth/v1/user') {
    return Response.json({ id: USER, email: 'owner@example.test' });
  }
  if (request.method === 'POST' && pathname === '/rest/v1/ai_dashboard_assistant_messages') {
    savedMessages.push(await request.json());
  }
  const row = ROWS[pathname.replace('/rest/v1/', '')];
  const single = request.headers.get('accept')?.includes('vnd.pgrst.object');
  return Response.json(single ? (row ?? null) : row ? [row] : []);
}

Deno.test(`${FN} answers 499 when a JSON request is cancelled`, async () => {
  await import(`../../${FN}/index.ts`);
  const cancel = new AbortController();
  const contractFetch = globalThis.fetch;
  const key = Deno.env.get('GEMINI_API_KEY');
  let modelCalls = 0;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.hostname === 'generativelanguage.googleapis.com') {
      modelCalls++;
      cancel.abort();
      return Promise.reject(new DOMException('cancelled', 'AbortError'));
    }
    return supabaseAnswer(request);
  }) as typeof fetch;
  Deno.env.set('GEMINI_API_KEY', 'test-key');
  try {
    const response = await getMountedEdgeHandler(FN)!(
      new Request(`http://127.0.0.1:54321/${FN}`, {
        method: 'POST',
        headers: { authorization: 'Bearer session', 'content-type': 'application/json' },
        body: JSON.stringify({ orgSlug: 'own', message: 'Which bookings need my review?' }),
        signal: cancel.signal,
      })
    );
    const body = await response.json();
    assertEquals([modelCalls, response.status, body.error], [1, 499, 'Request cancelled']);
  } finally {
    globalThis.fetch = contractFetch;
    if (key) Deno.env.set('GEMINI_API_KEY', key);
    else Deno.env.delete('GEMINI_API_KEY');
  }
});

const CONTINUE = 'Continue with the rest';

/**
 * One streamed turn: the first round calls `tool`, then the reply is cut off by the token cap.
 * `summary` is the model's answer when it is asked to sum up; null means that is cut off too.
 */
async function cutOffTurn(tool: { name: string; args: unknown }, summary: string | null) {
  await import(`../../${FN}/index.ts`);
  const contractFetch = globalThis.fetch;
  const key = Deno.env.get('GEMINI_API_KEY');
  savedMessages.length = 0;
  const answer = (parts: unknown[], finishReason?: string) => ({
    candidates: [{ content: { parts }, finishReason }],
  });
  const call = (name: string, args: unknown) =>
    Response.json(answer([{ functionCall: { name, args } }], 'STOP'));
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.hostname === 'generativelanguage.googleapis.com') {
      const { toolConfig, tools } = await request.json();
      if (url.pathname.includes('streamGenerateContent')) {
        const events = [
          answer([{ text: 'Cut off after ' }]),
          answer([{ text: 'the' }], 'MAX_TOKENS'),
        ];
        return new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''));
      }
      if (!toolConfig) return call(tool.name, tool.args);
      const [{ name, parameters }] = tools[0].functionDeclarations;
      if (parameters.properties.ok) return call(name, { ok: true }); // the safety check
      return summary
        ? call(name, { blocks: [{ type: 'text', text: summary }] })
        : Response.json(answer([], 'MAX_TOKENS'));
    }
    return supabaseAnswer(request);
  }) as typeof fetch;
  Deno.env.set('GEMINI_API_KEY', 'test-key');
  try {
    const response = await getMountedEdgeHandler(FN)!(
      new Request(`http://127.0.0.1:54321/${FN}`, {
        method: 'POST',
        headers: { authorization: 'Bearer session', 'content-type': 'application/json' },
        body: JSON.stringify({
          orgSlug: 'own',
          message: 'Which bookings need my review?',
          stream: true,
        }),
      })
    );
    const events = (await response.text())
      .split('\n\n')
      .filter((e) => e.startsWith('data:'))
      .map((e) => JSON.parse(e.slice(5)));
    const cutAt = events.findIndex((e) => e.type === 'text_chunk' && e.delta === 'Cut off after ');
    assertEquals(cutAt >= 0, true, events.map((e) => e.type).join(', '));
    // An empty preview lets the chat show its progress steps again.
    assertEquals(events[cutAt + 1], { type: 'retract', fallbackText: '' });
    assertEquals(savedMessages.length, 2, 'the host message and the reply are saved');
    const final = JSON.stringify([events.find((e) => e.type === 'blocks'), savedMessages]);
    assertEquals(final.includes('Cut off after'), false);
    return final;
  } finally {
    globalThis.fetch = contractFetch;
    if (key) Deno.env.set('GEMINI_API_KEY', key);
    else Deno.env.delete('GEMINI_API_KEY');
  }
}

for (const tool of [
  { name: 'plan_task', args: { goals: ['Check bookings'] } },
  { name: 'list_bookings', args: {} },
]) {
  Deno.test(`${FN} sums up again when the reply after ${tool.name} is cut off`, async () => {
    const final = await cutOffTurn(tool, 'Whole answer.');
    assertEquals([final.includes('Whole answer.'), final.includes(CONTINUE)], [true, false], final);
  });
}

Deno.test(`${FN} says so when the summary is cut off as well`, async () => {
  const final = await cutOffTurn({ name: 'list_bookings', args: {} }, null);
  assertEquals([final.includes('was cut off'), final.includes(CONTINUE)], [true, true], final);
});
