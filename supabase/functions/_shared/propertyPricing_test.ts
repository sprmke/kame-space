import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { savePropertyPricing } from './propertyPricing.ts';

const TABLE = 'property_pricing_date_overrides';

/** Runs `fn` against a database that answers every request with no rows, and lists the writes. */
async function writesOf(fn: () => Promise<unknown>): Promise<URL[]> {
  const env = { SUPABASE_URL: 'http://db.test', SUPABASE_SERVICE_ROLE_KEY: 'test' };
  const before = Object.keys(env).map((key) => [key, Deno.env.get(key)] as const);
  for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
  const realFetch = globalThis.fetch;
  const writes: URL[] = [];
  globalThis.fetch = (input, init) => {
    const request = new Request(input, init);
    if (request.method !== 'GET') {
      const url = new URL(request.url);
      url.hash = request.method;
      writes.push(url);
    }
    return Promise.resolve(Response.json([]));
  };
  try {
    await fn();
  } finally {
    globalThis.fetch = realFetch;
    for (const [key, value] of before) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  }
  return writes;
}

Deno.test('a bad price override changes nothing, not even the rates sent with it', async () => {
  for (const [dateOverrides, message] of [
    [{ '2027-01-01': 3000, '2027-02-30': 3000 }, 'Override dates must be valid YYYY-MM-DD dates'],
    [{ soon: 3000 }, 'Override dates must be valid YYYY-MM-DD dates'],
    [{ '2027-01-01': -1 }, 'Override rate must be a non-negative number'],
  ] as Array<[Record<string, number>, string]>) {
    const writes = await writesOf(() =>
      assertRejects(
        () => savePropertyPricing('p', { weekdayNightlyRate: 2000, dateOverrides }),
        Error,
        message
      )
    );
    assertEquals(writes, []);
  }
});

Deno.test('new price overrides are saved before the old ones go', async () => {
  const writes = await writesOf(() =>
    savePropertyPricing('p', { dateOverrides: { '2027-01-01': 3000 } })
  );
  const [saved, removed, ...rest] = writes.filter((url) => url.pathname.endsWith(TABLE));
  assertEquals(rest, []);
  assertEquals([saved.hash, removed.hash], ['#POST', '#DELETE']);
  assertEquals(saved.searchParams.get('on_conflict'), 'property_id,pricing_date');
  assertEquals(removed.searchParams.get('property_id'), 'eq.p');
  assertEquals(removed.searchParams.get('updated_at')?.startsWith('lt.'), true);
});
