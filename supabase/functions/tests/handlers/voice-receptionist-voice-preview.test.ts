import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { getMountedEdgeHandler } from '../../_shared/serveEdge.ts';
import { authenticatedPostContract } from '../harness/authenticatedPostContract.ts';

const FN = 'voice-receptionist-voice-preview';

authenticatedPostContract(FN);

const USER = '11111111-1111-4111-8111-111111111111';
const ORG = { id: 'org-1', owner_id: USER, name: 'Own', slug: 'own', settings: {} };

const ROWS_TO_REACH_MODEL_CALL: Record<string, unknown> = {
  organizations: ORG,
  properties: { id: 'property-1' },
  pricing_plans: { id: 'plan-1', code: 'plan', features: { aiReceptionist: true } },
};

const rejected = () =>
  Response.json(
    { error: { code: 400, message: 'This request is not supported.' } },
    { status: 400 }
  );

async function previewAnswer(apiKey: string | undefined, gemini = rejected) {
  await import(`../../${FN}/index.ts`);
  const contractFetch = globalThis.fetch;
  const names = ['GEMINI_API_KEYS', 'GEMINI_API_KEY'];
  const saved = names.map((name) => [name, Deno.env.get(name)] as const);
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.hostname === 'generativelanguage.googleapis.com') {
      return Promise.resolve(gemini());
    }
    if (url.pathname === '/auth/v1/user') {
      return Promise.resolve(Response.json({ id: USER, email: 'owner@example.test' }));
    }
    const row = ROWS_TO_REACH_MODEL_CALL[url.pathname.replace('/rest/v1/', '')];
    const single = request.headers.get('accept')?.includes('vnd.pgrst.object');
    return Promise.resolve(Response.json(single ? (row ?? null) : row ? [row] : []));
  }) as typeof fetch;
  for (const name of names) Deno.env.delete(name);
  if (apiKey) Deno.env.set('GEMINI_API_KEY', apiKey);
  try {
    const response = await getMountedEdgeHandler(FN)!(
      new Request(`http://127.0.0.1:54321/${FN}?org_slug=own`, {
        method: 'POST',
        headers: { authorization: 'Bearer session', 'content-type': 'application/json' },
        body: JSON.stringify({ voiceId: 'Puck' }),
      })
    );
    return [response.status, (await response.json()).error];
  } finally {
    globalThis.fetch = contractFetch;
    for (const [name, value] of saved) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

Deno.test(`${FN} keeps the provider error text from the host`, async () => {
  assertEquals(await previewAnswer('test-key'), [502, 'Could not preview voice']);
});

Deno.test(`${FN} answers with the fallback when Gemini returns no audio`, async () => {
  const noAudio = () => Response.json({ candidates: [{ content: { parts: [] } }] });
  assertEquals(await previewAnswer('test-key', noAudio), [502, 'Could not preview voice']);
});

Deno.test(`${FN} answers with the fallback when Gemini returns a null body`, async () => {
  const nullBody = () => Response.json(null);
  assertEquals(await previewAnswer('test-key', nullBody), [502, 'Could not preview voice']);
});

Deno.test(`${FN} does not name the missing setting to the host`, async () => {
  assertEquals(await previewAnswer(undefined), [502, 'This is temporarily unavailable.']);
});
