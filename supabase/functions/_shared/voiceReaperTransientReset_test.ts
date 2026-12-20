import {
  assertEquals,
  assertRejects,
  assertStringIncludes,
} from 'https://deno.land/std@0.224.0/assert/mod.ts';

// Seed values only: no network, no real project, no real key.
Deno.env.set('SUPABASE_URL', 'http://seed.invalid');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'seed-not-a-real-key');

const { reapStaleVoiceReceptionistSessions } = await import('./voiceReceptionistService.ts');

// `createServiceClient` (orgAuth.ts) memoizes one Supabase client for the whole process and
// binds whatever `fetch` is ambient at its first call forever after — it does not re-read
// `globalThis.fetch` on later calls. So this file installs exactly one mock, before the first
// call to the function under test, and drives its behaviour afterward through this mutable ref
// rather than by swapping `globalThis.fetch` per scenario (a second swap would be silently
// ignored and the scenario would hit the first mock instead).
type FetchBehavior = 'reset-then-ok' | 'reset-always' | 'db-error';
const behavior: { mode: FetchBehavior } = { mode: 'reset-then-ok' };
let calls = 0;

const connectionResetError = () =>
  Promise.reject(
    new TypeError(
      'error sending request for url (http://seed.invalid/rest/v1/voice_receptionist_sessions): client error (SendRequest): connection error: connection reset'
    )
  );

const emptyOk = () =>
  Promise.resolve(
    new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })
  );

const dbError = () =>
  Promise.resolve(
    new Response(
      JSON.stringify({
        code: '42703',
        message: 'column voice_receptionist_sessions.property_id does not exist',
        details: null,
        hint: null,
      }),
      { status: 400, headers: { 'content-type': 'application/json' } }
    )
  );

globalThis.fetch = (() => {
  calls += 1;
  if (behavior.mode === 'db-error') return dbError();
  if (behavior.mode === 'reset-always') return connectionResetError();
  // 'reset-then-ok': only the very first call in this mode resets.
  return calls === 1 ? connectionResetError() : emptyOk();
}) as typeof fetch;

Deno.test('voice reaper stale-session load and incident #690 connection reset', async (t) => {
  await t.step(
    'survives one transient connection reset on the stale-session load (incident #690)',
    async () => {
      behavior.mode = 'reset-then-ok';
      calls = 0;
      const result = await reapStaleVoiceReceptionistSessions();
      console.log(`fetch calls: ${calls}; reaped: ${result.reaped}`);
      assertEquals(result.reaped, 0);
    }
  );

  await t.step(
    'still throws when the connection reset repeats (bounded retry, not a loop)',
    async () => {
      behavior.mode = 'reset-always';
      calls = 0;
      const err = await assertRejects(() => reapStaleVoiceReceptionistSessions(), Error);
      assertStringIncludes(err.message, 'Failed to load stale voice sessions');
      assertEquals(calls, 2);
    }
  );

  await t.step('still throws immediately on a real database error (no wasted retry)', async () => {
    behavior.mode = 'db-error';
    calls = 0;
    const err = await assertRejects(() => reapStaleVoiceReceptionistSessions(), Error);
    assertStringIncludes(err.message, 'does not exist');
    assertEquals(calls, 1);
  });
});
