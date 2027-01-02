import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

const ORIGINAL_FETCH = globalThis.fetch;
const ORIGINAL_SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const ORIGINAL_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
Deno.env.set('SUPABASE_URL', 'http://127.0.0.1:54321');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
const { sendTelegramAdminChatMessage } = await import('./telegramAdmin.ts');
if (ORIGINAL_SUPABASE_URL === undefined) Deno.env.delete('SUPABASE_URL');
else Deno.env.set('SUPABASE_URL', ORIGINAL_SUPABASE_URL);
if (ORIGINAL_SERVICE_KEY === undefined) Deno.env.delete('SUPABASE_SERVICE_ROLE_KEY');
else Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', ORIGINAL_SERVICE_KEY);

Deno.test('admin telegram network reset returns ok:false and logs without throwing', async () => {
  let fetchCalls = 0;
  const logs: Array<{ ok: boolean; error?: string }> = [];
  globalThis.fetch = (() => {
    fetchCalls += 1;
    return Promise.reject(
      new TypeError(
        'error sending request for url (https://api.telegram.org/botsecret/sendMessage): client error (SendRequest): connection error: connection reset'
      )
    );
  }) as typeof fetch;
  try {
    const result = await sendTelegramAdminChatMessage({
      token: 'secret',
      chatId: '-100123',
      text: 'hello',
      logSend: async (ok, error) => {
        logs.push({ ok, error });
      },
    });

    assertEquals(result.ok, false);
    assertEquals(result.error, 'Could not reach Telegram. Check your connection and try again.');
    assertEquals(fetchCalls, 1);
    assertEquals(logs, [{ ok: false, error: result.error }]);
  } finally {
    globalThis.fetch = ORIGINAL_FETCH;
  }
});
