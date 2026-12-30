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
    if (url.pathname === '/auth/v1/user') {
      return Promise.resolve(Response.json({ id: USER, email: 'owner@example.test' }));
    }
    const row = ROWS[url.pathname.replace('/rest/v1/', '')];
    const single = request.headers.get('accept')?.includes('vnd.pgrst.object');
    return Promise.resolve(Response.json(single ? (row ?? null) : row ? [row] : []));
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

Deno.test(`${FN} takes back a streamed reply that was cut off`, async () => {
  await import(`../../${FN}/index.ts`);
  const contractFetch = globalThis.fetch;
  const key = Deno.env.get('GEMINI_API_KEY');
  const saved: unknown[] = [];
  const call = (name: string, args: unknown) =>
    Response.json({
      candidates: [
        { content: { parts: [{ functionCall: { name, args } }] }, finishReason: 'STOP' },
      ],
    });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.hostname === 'generativelanguage.googleapis.com') {
      const { toolConfig } = await request.json();
      if (url.pathname.includes('streamGenerateContent')) {
        const event = {
          candidates: [
            { content: { parts: [{ text: 'Cut off after ' }] }, finishReason: 'MAX_TOKENS' },
          ],
        };
        return new Response(`data: ${JSON.stringify(event)}\n\n`);
      }
      return toolConfig
        ? call('extract_structured_data', { blocks: [{ type: 'text', text: 'Whole answer.' }] })
        : call('plan_task', { goals: ['Check bookings'] });
    }
    if (url.pathname === '/auth/v1/user') {
      return Response.json({ id: USER, email: 'owner@example.test' });
    }
    if (request.method === 'POST' && url.pathname.endsWith('/ai_dashboard_assistant_messages')) {
      saved.push(await request.json());
    }
    const row = ROWS[url.pathname.replace('/rest/v1/', '')];
    const single = request.headers.get('accept')?.includes('vnd.pgrst.object');
    return Response.json(single ? (row ?? null) : row ? [row] : []);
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
    const types = events.map((e) => e.type);
    const cutAt = events.findIndex((e) => e.type === 'text_chunk' && e.delta === 'Cut off after ');
    assertEquals(cutAt >= 0, true, types.join(', '));
    // An empty preview lets the chat show its progress steps again.
    assertEquals(events[cutAt + 1], { type: 'retract', fallbackText: '' });
    const final = JSON.stringify([events.find((e) => e.type === 'blocks'), saved]);
    assertEquals(final.includes('Cut off after'), false);
  } finally {
    globalThis.fetch = contractFetch;
    if (key) Deno.env.set('GEMINI_API_KEY', key);
    else Deno.env.delete('GEMINI_API_KEY');
  }
});
