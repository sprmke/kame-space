import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { authenticatedPostContract } from '../harness/authenticatedPostContract.ts';

/*
 * get-booking is the host single-row read (booking detail + assistant card).
 * These cases pin the format=row path that replaced browser PostgREST+.single(),
 * including platform-admin access through edge scope (not RLS membership).
 */

authenticatedPostContract('get-booking');

const FUNCTIONS_URL = 'http://127.0.0.1:54321';

Deno.env.set('EDGE_HANDLER_TEST', '1');
Deno.env.set('SUPABASE_URL', FUNCTIONS_URL);
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
Deno.env.set('SUPABASE_ANON_KEY', 'test-anon-key');
Deno.env.set('ADMIN_ALLOWED_EMAILS', 'platform@example.test');

const PROPERTY_ID = 'c9573d84-e816-4f9a-8049-efa91e01d2d5';
const BOOKING_ID = '1f344a3c-600a-4870-9dc7-d3a58e4c7625';
const OWNER_ID = 'owner-user-1';
const PLATFORM_USER_ID = 'platform-user-1';

const BOOKING_ROW = {
  id: BOOKING_ID,
  property_id: PROPERTY_ID,
  parking_id: null,
  primary_guest_name: 'Maria Santos',
  status: 'PENDING_REVIEW',
  check_in_date: '11-20-2026',
  check_out_date: '11-22-2026',
  guest_balance_paid_amount: 0,
  booking_rate: 5000,
  down_payment: 0,
  balance: 0,
  security_deposit: 0,
  pet_fee: 0,
  parking_rate_guest: 0,
  guest_additional_fee: 0,
};

const ORG_A = 'org-a';
const ORG_B = 'org-b';
const USER_A = 'user-a';
const USER_B = 'user-b';
const PROPERTY_A = 'property-a';
const PARKING_A = 'parking-a';
const PARKING_B = 'parking-b';

const ORGS: Record<string, { id: string; name: string; slug: string; owner_id: string }> = {
  [ORG_A]: { id: ORG_A, name: 'Org A', slug: 'org-a', owner_id: USER_A },
  [ORG_B]: { id: ORG_B, name: 'Org B', slug: 'org-b', owner_id: USER_B },
};

const PARKINGS: Record<string, { id: string; organization_id: string; name: string }> = {
  [PARKING_A]: { id: PARKING_A, organization_id: ORG_A, name: 'Parking A' },
  [PARKING_B]: { id: PARKING_B, organization_id: ORG_B, name: 'Parking B' },
};

const ORG_A_PROPERTY_BOOKING = {
  ...BOOKING_ROW,
  id: 'booking-org-a-property',
  property_id: PROPERTY_A,
  parking_id: null,
  parking_request_organization_id: null,
  primary_guest_name: 'Test Guest A',
  guest_form_token: 'org-a-form-token',
};

const UNCLAIMED_PARKING_REQUEST = {
  ...BOOKING_ROW,
  id: 'booking-parking-request',
  property_id: null,
  parking_id: null,
  parking_request_organization_id: ORG_B,
  primary_guest_name: 'Test Parking Guest',
  status: 'PENDING_HOST_ACCEPTANCE',
  guest_form_token: 'parking-request-form-token',
};

const CLAIMED_PARKING_BOOKING = {
  ...BOOKING_ROW,
  id: 'booking-parking-claimed',
  property_id: null,
  parking_id: PARKING_B,
  parking_request_organization_id: ORG_B,
  primary_guest_name: 'Test Claimed Guest',
  status: 'PENDING_PAYMENT',
};

type BookingFixture = Record<string, unknown> & { id: string; property_id: string | null };

type Scenario = {
  tokenEmail: string | null;
  tokenUserId: string;
  hasPropertyAccess: boolean;
  booking: BookingFixture | null;
  broadcasts: string[];
  broadcastResponse: string;
  broadcastLookupFails: boolean;
  claimedDuringBroadcastLookupBy: string | null;
  orgMember: Record<string, unknown> | null;
};

const DEFAULT_SCENARIO: Scenario = {
  tokenEmail: 'platform@example.test',
  tokenUserId: PLATFORM_USER_ID,
  hasPropertyAccess: true,
  booking: BOOKING_ROW,
  broadcasts: [],
  broadcastResponse: 'pending',
  broadcastLookupFails: false,
  claimedDuringBroadcastLookupBy: null,
  orgMember: null,
};

const scenario: Scenario = { ...DEFAULT_SCENARIO };

function resetScenario(over: Partial<Scenario> = {}) {
  Object.assign(scenario, DEFAULT_SCENARIO, over);
}

function eqParam(url: string, column: string): string | null {
  const value = new URL(url).searchParams.get(column);
  return value?.startsWith('eq.') ? value.slice(3) : null;
}

globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const json = (body: unknown, status = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      })
    );

  if (url.includes('/auth/v1/user')) {
    const auth = new Headers(init?.headers).get('authorization') ?? '';
    if (!auth.startsWith('Bearer ') || !scenario.tokenEmail) {
      return json({ message: 'invalid token' }, 401);
    }
    return json({
      user: { id: scenario.tokenUserId, email: scenario.tokenEmail },
    });
  }

  if (url.includes('/rest/v1/rpc/resolve_property_access')) {
    if (!scenario.hasPropertyAccess) return json([]);
    return json([
      {
        property: {
          id: PROPERTY_ID,
          organization_id: 'org-1',
          name: 'Test Property',
          slug: 'test-property',
          inactive_reason: null,
        },
        org: {
          id: 'org-1',
          name: 'Test Org',
          slug: 'test-org',
          // Owner is someone else; caller is platform admin via ADMIN_ALLOWED_EMAILS.
          owner_id: OWNER_ID,
        },
        org_member: null,
        property_member: null,
      },
    ]);
  }

  if (url.includes('/rest/v1/guest_submissions')) {
    if (!scenario.booking) return json(null);
    // maybeSingle → object; select('*') or select('property_id')
    if (url.includes('select=property_id')) {
      return json({ property_id: scenario.booking.property_id });
    }
    return json(scenario.booking);
  }

  if (url.includes('/rest/v1/properties')) {
    const orgId = eqParam(url, 'organization_id');
    if (orgId) {
      return json(orgId === ORG_A ? [{ id: PROPERTY_A }] : []);
    }
    return json({ id: PROPERTY_ID, name: 'Test Property' });
  }

  if (url.includes('/rest/v1/organizations')) {
    const id = eqParam(url, 'id');
    return json(id ? (ORGS[id] ?? null) : null);
  }

  if (url.includes('/rest/v1/parkings')) {
    const id = eqParam(url, 'id');
    return json(id ? (PARKINGS[id] ?? null) : null);
  }

  if (url.includes('/rest/v1/organization_members')) {
    return json(scenario.orgMember);
  }

  if (url.includes('/rest/v1/parking_members')) {
    return json(null);
  }

  if (url.includes('/rest/v1/parking_booking_broadcasts')) {
    if (scenario.broadcastLookupFails) {
      return json({ message: 'synthetic database failure' }, 500);
    }
    const winner = scenario.claimedDuringBroadcastLookupBy;
    if (winner && scenario.booking) {
      scenario.booking = { ...scenario.booking, parking_id: winner, status: 'PENDING_PAYMENT' };
      scenario.broadcastResponse = winner === PARKING_B ? 'claimed' : 'expired';
    }
    const pair = `${eqParam(url, 'booking_id')}:${eqParam(url, 'parking_id')}`;
    return json(
      scenario.broadcasts.includes(pair)
        ? { id: 'broadcast-1', response: scenario.broadcastResponse }
        : null
    );
  }

  return json({ message: `unexpected fetch ${url}` }, 599);
}) as typeof fetch;

await import('../../get-booking/index.ts');
const { getMountedEdgeHandler } = await import('../../_shared/serveEdge.ts');

const handler = getMountedEdgeHandler('get-booking');
assert(handler, 'get-booking must mount through a serve wrapper');

Deno.test('get-booking format=row returns the full booking for a platform admin', async () => {
  resetScenario();
  const response = await handler!(
    new Request(
      `${FUNCTIONS_URL}/get-booking?booking_id=${BOOKING_ID}&property_id=${PROPERTY_ID}&format=row`,
      {
        method: 'GET',
        headers: { Authorization: 'Bearer platform-token' },
      }
    )
  );
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(body.success, true);
  assertEquals(body.data.id, BOOKING_ID);
  assertEquals(body.data.property_id, PROPERTY_ID);
  assertEquals(body.data.primary_guest_name, 'Maria Santos');
  assertEquals(body.data.status, 'PENDING_REVIEW');
});

Deno.test('get-booking format=row returns 404 when the booking is missing', async () => {
  resetScenario({ booking: null });
  const response = await handler!(
    new Request(
      `${FUNCTIONS_URL}/get-booking?booking_id=${BOOKING_ID}&property_id=${PROPERTY_ID}&format=row`,
      {
        method: 'GET',
        headers: { Authorization: 'Bearer platform-token' },
      }
    )
  );
  assertEquals(response.status, 404);
  const body = await response.json();
  assertEquals(body.success, false);
});

Deno.test('get-booking default response stays slim for assistant callers', async () => {
  resetScenario();
  const response = await handler!(
    new Request(
      `${FUNCTIONS_URL}/get-booking?booking_id=${BOOKING_ID}&property_id=${PROPERTY_ID}`,
      {
        method: 'GET',
        headers: { Authorization: 'Bearer platform-token' },
      }
    )
  );
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(body.success, true);
  assertEquals(body.data.bookingId, BOOKING_ID);
  assertEquals(body.data.guestName, 'Maria Santos');
  assertEquals(body.data.id, undefined);
});

function getBooking(query: string) {
  return handler!(
    new Request(`${FUNCTIONS_URL}/get-booking?${query}`, {
      method: 'GET',
      headers: { Authorization: `Bearer token-${scenario.tokenUserId}` },
    })
  );
}

const ORG_B_OWNER = { tokenEmail: 'owner-b@example.test', tokenUserId: USER_B };
const ORG_A_OWNER = { tokenEmail: 'owner-a@example.test', tokenUserId: USER_A };

Deno.test('get-booking parking scope hides a property booking from another org', async () => {
  resetScenario({ ...ORG_B_OWNER, booking: ORG_A_PROPERTY_BOOKING });
  const response = await getBooking(
    `booking_id=${ORG_A_PROPERTY_BOOKING.id}&parking_id=${PARKING_B}&format=row`
  );
  const text = await response.text();
  assertEquals(response.status, 404);
  assert(!text.includes('Test Guest A'));
});

Deno.test(
  'get-booking parking scope hides a request that was not broadcast to this parking',
  async () => {
    resetScenario({
      ...ORG_B_OWNER,
      booking: UNCLAIMED_PARKING_REQUEST,
      broadcasts: [`${UNCLAIMED_PARKING_REQUEST.id}:${PARKING_A}`],
    });
    const response = await getBooking(
      `booking_id=${UNCLAIMED_PARKING_REQUEST.id}&parking_id=${PARKING_B}&format=row`
    );
    assertEquals(response.status, 404);
    await response.body?.cancel();
  }
);

Deno.test('get-booking parking scope returns a broadcast request with role redaction', async () => {
  resetScenario({
    ...ORG_B_OWNER,
    booking: UNCLAIMED_PARKING_REQUEST,
    broadcasts: [`${UNCLAIMED_PARKING_REQUEST.id}:${PARKING_B}`],
  });
  const response = await getBooking(
    `booking_id=${UNCLAIMED_PARKING_REQUEST.id}&parking_id=${PARKING_B}&format=row`
  );
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(body.data.id, UNCLAIMED_PARKING_REQUEST.id);
  assertEquals(body.data.primary_guest_name, 'Test Parking Guest');
  assertEquals(body.data.guest_form_token, null);
});

for (const broadcastResponse of ['declined', 'expired']) {
  Deno.test(
    `get-booking parking scope gives a ${broadcastResponse} offer no guest details`,
    async () => {
      resetScenario({
        ...ORG_B_OWNER,
        booking: UNCLAIMED_PARKING_REQUEST,
        broadcasts: [`${UNCLAIMED_PARKING_REQUEST.id}:${PARKING_B}`],
        broadcastResponse,
      });
      for (const format of ['&format=row', '']) {
        const response = await getBooking(
          `booking_id=${UNCLAIMED_PARKING_REQUEST.id}&parking_id=${PARKING_B}${format}`
        );
        const text = await response.text();
        assertEquals(response.status, 200);
        assert(!text.includes('Test Parking Guest'));
        assertEquals(Object.keys(JSON.parse(text).data).sort(), [
          'check_in_date',
          'check_out_date',
          'id',
          'offer_closed',
          'status',
        ]);
      }
    }
  );
}

Deno.test('get-booking parking scope closes a pending offer past its deadline', async () => {
  resetScenario({
    ...ORG_B_OWNER,
    booking: { ...UNCLAIMED_PARKING_REQUEST, parking_broadcast_expires_at: '2020-01-01T00:00:00Z' },
    broadcasts: [`${UNCLAIMED_PARKING_REQUEST.id}:${PARKING_B}`],
  });
  const response = await getBooking(
    `booking_id=${UNCLAIMED_PARKING_REQUEST.id}&parking_id=${PARKING_B}&format=row`
  );
  const body = await response.json();
  assertEquals(response.status, 200);
  assertEquals(body.data.offer_closed, true);
  assertEquals(body.data.primary_guest_name, undefined);
});

Deno.test(
  'get-booking parking scope answers 404, not 500, for another org booking when the lookup fails',
  async () => {
    resetScenario({ ...ORG_B_OWNER, booking: ORG_A_PROPERTY_BOOKING, broadcastLookupFails: true });
    const response = await getBooking(
      `booking_id=${ORG_A_PROPERTY_BOOKING.id}&parking_id=${PARKING_B}&format=row`
    );
    assertEquals(response.status, 404);
    await response.body?.cancel();
  }
);

Deno.test('get-booking parking scope answers 500 when the broadcast lookup fails', async () => {
  resetScenario({
    ...ORG_B_OWNER,
    booking: UNCLAIMED_PARKING_REQUEST,
    broadcastLookupFails: true,
  });
  const response = await getBooking(
    `booking_id=${UNCLAIMED_PARKING_REQUEST.id}&parking_id=${PARKING_B}&format=row`
  );
  const text = await response.text();
  assertEquals(response.status, 500);
  assert(!text.includes('synthetic database failure'));
  assert(!text.includes('Test Parking Guest'));
});

Deno.test(
  'get-booking parking scope gives no guest details when another parking claims mid-read',
  async () => {
    resetScenario({
      ...ORG_B_OWNER,
      booking: UNCLAIMED_PARKING_REQUEST,
      broadcasts: [`${UNCLAIMED_PARKING_REQUEST.id}:${PARKING_B}`],
      claimedDuringBroadcastLookupBy: PARKING_A,
    });
    const response = await getBooking(
      `booking_id=${UNCLAIMED_PARKING_REQUEST.id}&parking_id=${PARKING_B}&format=row`
    );
    const text = await response.text();
    assertEquals(response.status, 200);
    assertEquals(JSON.parse(text).data.offer_closed, true);
    assert(!text.includes('Test Parking Guest'));
  }
);

Deno.test(
  'get-booking parking scope returns the booking when this parking claims mid-read',
  async () => {
    resetScenario({
      ...ORG_B_OWNER,
      booking: UNCLAIMED_PARKING_REQUEST,
      broadcasts: [`${UNCLAIMED_PARKING_REQUEST.id}:${PARKING_B}`],
      claimedDuringBroadcastLookupBy: PARKING_B,
    });
    const response = await getBooking(
      `booking_id=${UNCLAIMED_PARKING_REQUEST.id}&parking_id=${PARKING_B}&format=row`
    );
    assertEquals(response.status, 200);
    const body = await response.json();
    assertEquals(body.data.offer_closed, undefined);
    assertEquals(body.data.status, 'PENDING_PAYMENT');
    assertEquals(body.data.primary_guest_name, 'Test Parking Guest');
  }
);

Deno.test(
  'get-booking parking scope returns a claimed booking when the broadcast lookup fails',
  async () => {
    resetScenario({
      ...ORG_B_OWNER,
      booking: CLAIMED_PARKING_BOOKING,
      broadcastLookupFails: true,
    });
    const response = await getBooking(
      `booking_id=${CLAIMED_PARKING_BOOKING.id}&parking_id=${PARKING_B}&format=row`
    );
    assertEquals(response.status, 200);
    const body = await response.json();
    assertEquals(body.data.id, CLAIMED_PARKING_BOOKING.id);
  }
);

Deno.test('get-booking parking scope returns the parking host their claimed booking', async () => {
  resetScenario({ ...ORG_B_OWNER, booking: CLAIMED_PARKING_BOOKING });
  const response = await getBooking(
    `booking_id=${CLAIMED_PARKING_BOOKING.id}&parking_id=${PARKING_B}&format=row`
  );
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(body.data.id, CLAIMED_PARKING_BOOKING.id);
  assertEquals(body.data.primary_guest_name, 'Test Claimed Guest');
});

Deno.test('get-booking parking scope hides a booking claimed by another parking', async () => {
  resetScenario({ ...ORG_A_OWNER, booking: CLAIMED_PARKING_BOOKING });
  const response = await getBooking(
    `booking_id=${CLAIMED_PARKING_BOOKING.id}&parking_id=${PARKING_A}&format=row`
  );
  assertEquals(response.status, 404);
  await response.body?.cancel();
});

Deno.test('get-booking org scope returns an org property booking to the org owner', async () => {
  resetScenario({ ...ORG_A_OWNER, booking: ORG_A_PROPERTY_BOOKING });
  const response = await getBooking(
    `booking_id=${ORG_A_PROPERTY_BOOKING.id}&org_id=${ORG_A}&format=row`
  );
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(body.data.primary_guest_name, 'Test Guest A');
});

Deno.test('get-booking org scope returns an org property booking to an org admin', async () => {
  resetScenario({
    tokenEmail: 'admin-a@example.test',
    tokenUserId: 'admin-a',
    booking: ORG_A_PROPERTY_BOOKING,
    orgMember: {
      id: 'member-admin-a',
      status: 'active',
      role_id: 'ADMIN',
      plan_limited: false,
      permissions: null,
      all_listings: true,
    },
  });
  const response = await getBooking(
    `booking_id=${ORG_A_PROPERTY_BOOKING.id}&org_id=${ORG_A}&format=row`
  );
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(body.data.primary_guest_name, 'Test Guest A');
});

Deno.test('get-booking org scope hides another org property booking', async () => {
  resetScenario({ ...ORG_B_OWNER, booking: ORG_A_PROPERTY_BOOKING });
  const response = await getBooking(
    `booking_id=${ORG_A_PROPERTY_BOOKING.id}&org_id=${ORG_B}&format=row`
  );
  assertEquals(response.status, 404);
  await response.body?.cancel();
});
