import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  CONTINUE_REST_ACTION,
  CUT_OFF_NOTICE,
} from '../../_shared/dashboardAssistantResponseShape.ts';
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

/**
 * One streamed turn that the token cap cuts off: in the round after `tool`, or in the first round
 * when there is no tool. Returns what the host gets and the model calls that were made.
 */
async function cutOffTurn(tool: { name: string; args: unknown } | null) {
  await import(`../../${FN}/index.ts`);
  const contractFetch = globalThis.fetch;
  const key = Deno.env.get('GEMINI_API_KEY');
  savedMessages.length = 0;
  const modelCalls: string[] = [];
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
        modelCalls.push('streamed round');
        const events = [
          answer([{ text: 'Cut off after ' }]),
          answer([{ text: 'the' }], 'MAX_TOKENS'),
        ];
        return new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''));
      }
      if (!toolConfig) {
        modelCalls.push('round');
        return tool
          ? call(tool.name, tool.args)
          : Response.json(answer([{ text: 'Cut off after ' }], 'MAX_TOKENS'));
      }
      const [{ name, parameters }] = tools[0].functionDeclarations;
      const isSafetyCheck = Boolean(parameters.properties.ok);
      modelCalls.push(isSafetyCheck ? 'safety check' : 'summary');
      // A summary would hold only a block the chat cannot show.
      return call(name, isSafetyCheck ? { ok: true } : { blocks: [{ type: 'unknown' }] });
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
    if (tool) {
      const cutAt = events.findIndex((e) => e.delta === 'Cut off after ');
      // An empty preview lets the chat show its progress steps again.
      assertEquals(events[cutAt + 1], { type: 'retract', fallbackText: '' });
    }
    assertEquals(savedMessages.length, 2, 'the host message and the reply are saved');
    const { blocks } = events.find((e) => e.type === 'blocks');
    assertEquals(JSON.stringify([blocks, savedMessages]).includes('Cut off after'), false);
    assertEquals((savedMessages[1] as { blocks: unknown }).blocks, blocks);
    return { blocks, modelCalls };
  } finally {
    globalThis.fetch = contractFetch;
    if (key) Deno.env.set('GEMINI_API_KEY', key);
    else Deno.env.delete('GEMINI_API_KEY');
  }
}

for (const [when, tool, expectedCalls] of [
  ['in the first round', null, ['round']],
  [
    'after a plan',
    { name: 'plan_task', args: { goals: ['Check bookings'] } },
    ['round', 'streamed round'],
  ],
  [
    'after a booking search',
    { name: 'list_bookings', args: {} },
    ['round', 'streamed round', 'safety check'],
  ],
] as const) {
  Deno.test(`${FN} says a reply was cut off ${when}, with no extra model call`, async () => {
    const { blocks, modelCalls } = await cutOffTurn(tool);
    assertEquals(modelCalls, [...expectedCalls]);
    const [notice, chips] = blocks.slice(-2);
    assertEquals(notice, { type: 'text', text: CUT_OFF_NOTICE });
    assertEquals([chips.type, chips.actions[0]], ['quick_actions', CONTINUE_REST_ACTION]);
  });
}
