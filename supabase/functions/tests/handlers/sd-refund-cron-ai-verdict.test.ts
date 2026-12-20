import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

// https://github.com/sprmke/kame-space/issues/733

const FUNCTIONS_URL = 'http://127.0.0.1:54321';
const SECRET = 'test-sd-refund-secret';
const BOOKING_ID = '11111111-1111-4111-8111-111111111111';

const ORIGINAL_ENVIRONMENT = Deno.env.get('ENVIRONMENT');
const ORIGINAL_SECRET = Deno.env.get('SD_REFUND_CRON_SECRET');

Deno.env.set('EDGE_HANDLER_TEST', '1');
Deno.env.set('SUPABASE_URL', FUNCTIONS_URL);
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
Deno.env.set('SUPABASE_ANON_KEY', 'test-anon-key');

const booking = {
  id: BOOKING_ID,
  property_id: '22222222-2222-4222-8222-222222222222',
  status: 'READY_FOR_CHECKIN',
  check_in_date: '01-01-2026',
  check_out_date: '01-02-2026',
  check_out_time: '11:00 AM',
  guest_facebook_name: 'Seed Guest',
  guest_email: '',
  booking_rate: 5000,
  down_payment: 2000,
  security_deposit: 0,
  pet_fee: 0,
  parking_rate_guest: 0,
  guest_additional_fee: 0,
  guest_balance_paid_amount: 3000,
  guest_balance_payment_receipt_url: 'https://example.test/seed-receipt.png',
  balance_receipt_ai_verdict: 'invalid',
  sd_refund_form_emailed_at: '2026-01-02T00:00:00.000Z',
};

const property = {
  id: booking.property_id,
  organization_id: '33333333-3333-4333-8333-333333333333',
  slug: 'seed-property',
  name: 'Seed Property',
};

const writes: string[] = [];
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const method = init?.method ?? 'GET';
  const headers = new Headers(init?.headers);
  const single = (headers.get('accept') ?? '').includes('vnd.pgrst.object');
  if (method !== 'GET' && method !== 'HEAD') writes.push(`${method} ${url}`);
  const row = !['GET', 'HEAD'].includes(method)
    ? null
    : url.includes('/rest/v1/guest_submissions')
      ? booking
      : url.includes('/rest/v1/properties')
        ? property
        : null;
  const select = new URL(url).searchParams.get('select');
  const picked =
    row && select && select !== '*'
      ? Object.fromEntries(
          select
            .split(',')
            .map((c) => c.trim())
            .filter((c) => c in row)
            .map((c) => [c, row[c as keyof typeof row]])
        )
      : row;
  const body = picked ? (single ? picked : [picked]) : single ? null : [];
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  );
}) as typeof fetch;

await import('../../sd-refund-cron/index.ts');
const { getMountedEdgeHandler } = await import('../../_shared/serveEdge.ts');

const handler = getMountedEdgeHandler('sd-refund-cron');
assert(handler, 'serveHandler must mount sd-refund-cron in test mode');

type Envelope = {
  success?: boolean;
  transitioned?: number;
  results?: { bookingId: string; action: string; reason?: string }[];
};

Deno.test(
  'sd-refund-cron skips a paid booking whose balance receipt AI verdict is invalid (not a failed transition)',
  async () => {
    Deno.env.set('SD_REFUND_CRON_SECRET', SECRET);
    Deno.env.delete('ENVIRONMENT');

    const res = await handler(
      new Request(`${FUNCTIONS_URL}/sd-refund-cron`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-sd-refund-cron-secret': SECRET },
        body: '{}',
      })
    );
    const json = (await res.json()) as Envelope;
    const row = json.results?.find((r) => r.bookingId === BOOKING_ID);

    assertEquals(json.transitioned, 0);
    assertEquals(
      { action: row?.action, reason: row?.reason },
      { action: 'skipped', reason: 'ai_verdict_blocked' }
    );
  }
);

Deno.test('restores the environment for later test files', () => {
  if (ORIGINAL_ENVIRONMENT === undefined) Deno.env.delete('ENVIRONMENT');
  else Deno.env.set('ENVIRONMENT', ORIGINAL_ENVIRONMENT);
  if (ORIGINAL_SECRET === undefined) Deno.env.delete('SD_REFUND_CRON_SECRET');
  else Deno.env.set('SD_REFUND_CRON_SECRET', ORIGINAL_SECRET);
});
