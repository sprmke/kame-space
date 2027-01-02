import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

Deno.env.set('OPS_ALERTS_FORCE_SEND', 'true');
Deno.env.set('TELEGRAM_OPS_BOT_TOKEN', 'test-ops-token');
Deno.env.set('TELEGRAM_OPS_CHAT_ID', '100');
Deno.env.delete('RESEND_API_KEY');
Deno.env.set('SUPABASE_URL', 'http://ops-alert.test');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'seed-service-role');

const KEY = 'test:ops-alert:claim-fallback';
const ROW = {
  id: 'alert-1',
  alert_key: KEY,
  tier: 'p0',
  source: 'probe',
  status: 'open',
  title: 'Synthetic probe failing',
  summary: null,
  links: {},
  context: {},
  occurrences: 1,
  first_seen_at: '2026-12-20T00:00:00.000Z',
  last_seen_at: '2026-12-20T00:00:00.000Z',
  last_notified_at: null,
  notify_count: 0,
};

const patches: { url: URL; body: Record<string, unknown> }[] = [];
let telegramSends = 0;

function json(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  );
}

globalThis.fetch = (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  if (url.hostname === 'api.telegram.org') {
    telegramSends += 1;
    return json({ ok: true });
  }
  if (method === 'GET') return json([]);
  if (method === 'POST') return json(ROW, 201);
  if (method === 'PATCH') {
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    patches.push({ url, body });
    if ('notify_claim_id' in body && body.notify_claim_id !== null) {
      return json(
        { code: '42703', message: 'column ops_alerts.notify_claim_id does not exist' },
        400
      );
    }
    return json([]);
  }
  return json({}, 404);
};

const { raiseOpsAlert } = await import('./opsAlert.ts');

Deno.test('raiseOpsAlert: a failed notify claim still pages and records delivery', async () => {
  const outcome = await raiseOpsAlert({
    key: KEY,
    tier: 'p0',
    source: 'probe',
    title: 'Synthetic probe failing',
  });

  assertEquals(outcome.notified, true);
  assertEquals(telegramSends, 1);
  const completion = patches.at(-1)!;
  assertEquals(typeof completion.body.last_notified_at, 'string');
  assertEquals(completion.body.notify_count, 1);
  assertEquals(completion.url.searchParams.has('notify_claim_id'), false);
});
