import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

const FUNCTIONS_URL = 'http://127.0.0.1:54321';

Deno.env.set('EDGE_HANDLER_TEST', '1');
Deno.env.set('SUPABASE_URL', FUNCTIONS_URL);
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
Deno.env.set('SUPER_ADMIN_EMAILS', 'boss@example.test');
Deno.env.set('SUPER_ADMIN_VERIFICATION_SECRET', 'test-sudo-secret');

const OLD = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
const KEPT = 'qr/acct-gcash01-aaaa1111.png';
const ORPHAN = 'qr/acct-maya0001-bbbb2222.png';
const removed: unknown[] = [];

const savedAccounts = [
  {
    id: 'acct-gcash01',
    type: 'gcash',
    label: 'GCash',
    accountName: 'Kame Space Inc',
    accountNumber: '0917 000 0000',
    qrPath: KEPT,
  },
];

let latestAccounts: Array<Record<string, unknown>> = [];
let failRemove = false;
const patches: string[] = [];

globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const method = init?.method ?? 'GET';
  const json = (body: unknown, status = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      })
    );

  if (url.includes('/auth/v1/user')) {
    return json({ user: { id: 'user-1', email: 'boss@example.test' } });
  }
  if (url.includes('/storage/v1/object/list/manual-payments')) {
    return json([
      { name: 'acct-gcash01-aaaa1111.png', created_at: OLD },
      { name: 'acct-maya0001-bbbb2222.png', created_at: OLD },
    ]);
  }
  if (url.includes('/storage/v1/object/manual-payments') && method === 'DELETE') {
    removed.push(JSON.parse(String(init?.body ?? '{}')));
    return failRemove ? json({ message: 'storage down' }, 500) : json([]);
  }
  if (url.includes('/storage/v1/object/sign/')) {
    return json({ signedURL: '/object/sign/manual-payments/qr/x?token=t' });
  }
  if (url.includes('/rest/v1/platform_payment_settings') && method === 'PATCH') {
    patches.push(url);
    return json({ id: 1, paymongo_enabled: false, manual_payment_accounts: savedAccounts });
  }
  if (url.includes('/rest/v1/platform_payment_settings') && method === 'GET') {
    return json({ manual_payment_accounts: latestAccounts });
  }
  return json([]);
}) as typeof fetch;

await import('../../platform-payment-settings/index.ts');
const { getMountedEdgeHandler } = await import('../../_shared/serveEdge.ts');
const { SUPER_ADMIN_OTP_HEADER, signSudoToken } =
  await import('../../_shared/superAdminVerification.ts');

const handler = getMountedEdgeHandler('platform-payment-settings');
assert(handler, 'the wrapper must mount a handler in test mode');

async function save(accounts = savedAccounts): Promise<number> {
  removed.length = 0;
  patches.length = 0;
  const { token } = await signSudoToken('user-1');
  const response = await handler!(
    new Request(`${FUNCTIONS_URL}/platform-payment-settings`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer boss-token',
        'content-type': 'application/json',
        [SUPER_ADMIN_OTP_HEADER]: token,
      },
      body: JSON.stringify({ manualPaymentAccounts: accounts }),
    })
  );
  await response.body?.cancel();
  return response.status;
}

Deno.test('saving payee accounts removes old QR images no account uses', async () => {
  latestAccounts = savedAccounts;
  assertEquals(await save(), 200);
  assertEquals(removed, [{ prefixes: [ORPHAN] }]);
});

Deno.test('a QR that a newer save points at again is kept', async () => {
  latestAccounts = [
    ...savedAccounts,
    { ...savedAccounts[0], id: 'acct-maya0001', type: 'maya', label: 'Maya', qrPath: ORPHAN },
  ];
  assertEquals(await save(), 200);
  assertEquals(removed, []);
});

Deno.test('a QR path whose file is gone is refused before the save', async () => {
  latestAccounts = savedAccounts;
  const stale = [{ ...savedAccounts[0], qrPath: 'qr/acct-gcash01-gone0000.png' }];
  assertEquals(await save(stale), 400);
  assertEquals(patches, []);
  assertEquals(removed, []);
});

Deno.test('a failed QR cleanup never fails the save', async () => {
  latestAccounts = savedAccounts;
  failRemove = true;
  try {
    assertEquals(await save(), 200);
    assertEquals(patches.length, 1);
    assertEquals(removed, [{ prefixes: [ORPHAN] }]);
  } finally {
    failRemove = false;
  }
});
