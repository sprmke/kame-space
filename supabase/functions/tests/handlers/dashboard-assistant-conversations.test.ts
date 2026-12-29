import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { authenticatedPostContract } from '../harness/authenticatedPostContract.ts';

const FN = 'dashboard-assistant-conversations';

authenticatedPostContract(FN);

Deno.test('a long chat loads its newest messages, oldest first', async () => {
  const user = { id: 'user-1', email: 'host@example.test', aud: 'authenticated' };
  const rows = Array.from({ length: 600 }, (_, index) => ({ id: `m${index + 1}`, role: 'user' }));
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname.endsWith('/auth/v1/user')) return Promise.resolve(Response.json(user));
    if (url.pathname.endsWith('/ai_dashboard_assistant_conversations')) {
      return Promise.resolve(Response.json({ id: 'c1', user_id: user.id }));
    }
    if (url.pathname.endsWith('/ai_dashboard_assistant_messages')) {
      const newestFirst = url.searchParams.get('order')?.includes('desc');
      const ordered = newestFirst ? rows.toReversed() : rows;
      return Promise.resolve(
        Response.json(ordered.slice(0, Number(url.searchParams.get('limit'))))
      );
    }
    return Promise.resolve(Response.json([]));
  }) as typeof fetch;

  try {
    const { getMountedEdgeHandler } = await import('../../_shared/serveEdge.ts');
    await import(`../../${FN}/index.ts`);
    const response = await getMountedEdgeHandler(FN)!(
      new Request(`http://127.0.0.1:54321/${FN}?conversation_id=c1`, {
        headers: { Authorization: 'Bearer test-jwt' },
      })
    );
    const { data } = await response.json();
    assertEquals(
      [data.messages.length, data.messages[0].id, data.messages.at(-1).id],
      [500, 'm101', 'm600']
    );
  } finally {
    globalThis.fetch = realFetch;
  }
});
