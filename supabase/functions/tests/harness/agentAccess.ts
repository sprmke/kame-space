/*
 * In-memory backend for agent token tests: the real handlers and helpers run, only the network
 * is replaced. Two organizations: `OWN` belongs to the token's user, `OTHER` to someone else.
 * The user's real email is on both admin lists on purpose.
 */
import { assert } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { hashAgentToken } from '../../_shared/agentAccess/agentAuth.ts';

export const FUNCTIONS_URL = 'http://127.0.0.1:54321';
export const USER_ID = '11111111-1111-4111-8111-111111111111';
export const ADMIN_EMAIL = 'boss@example.test';
export const OWN = { org: 'org-own', property: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };
export const OTHER = { org: 'org-other', property: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' };
export const OWN_BOOKING = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
export const OTHER_BOOKING = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

Deno.env.set('EDGE_HANDLER_TEST', '1');
Deno.env.set('SUPABASE_URL', FUNCTIONS_URL);
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
Deno.env.set('SUPABASE_ANON_KEY', 'test-anon-key');
Deno.env.set('ADMIN_ALLOWED_EMAILS', ADMIN_EMAIL);
Deno.env.set('SUPER_ADMIN_EMAILS', ADMIN_EMAIL);

type Row = Record<string, unknown>;
export type Call = { method: string; path: string; query: URLSearchParams; body: unknown };

const booking = (id: string, propertyId: string): Row => ({
  id,
  property_id: propertyId,
  parking_id: null,
  primary_guest_name: 'Test Guest',
  status: 'PENDING_REVIEW',
  check_in_date: '01-10-2027',
  check_out_date: '01-12-2027',
  booking_rate: 5000,
  valid_id_url: 'https://files.example.test/id.png',
  guest2_valid_id_ai_summary: 'Read from an ID',
  payment_receipt_url: 'https://files.example.test/receipt.png',
  sd_refund_bank: 'GCash',
  sd_refund_account_name: 'Test Guest',
  sd_refund_account_number: '000111222',
  stay_guide_token: 'stay-guide-secret',
  guest_essentials_override: { door: '1234' },
});

export const db = {
  tokens: [] as Row[],
  events: [] as Row[],
  bookings: [] as Row[],
  threads: [] as Row[],
  channels: [] as Row[],
  calls: [] as Call[],
  rateCount: 1,
  failEventInsert: false,
};

export function resetDb(): void {
  db.tokens = [];
  db.events = [];
  db.bookings = [booking(OWN_BOOKING, OWN.property), booking(OTHER_BOOKING, OTHER.property)];
  db.threads = [];
  db.channels = [];
  db.calls = [];
  db.rateCount = 1;
  db.failEventInsert = false;
}

export async function addToken(over: Row = {}): Promise<string> {
  const token = `kame_agt_${String(db.tokens.length).padStart(43, 'x')}`;
  db.tokens.push({
    id: `token-${db.tokens.length}`,
    user_id: USER_ID,
    name: 'My agent',
    token_hash: await hashAgentToken(token),
    token_prefix: token.slice(0, 15),
    scopes: ['read'],
    expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    last_used_at: null,
    revoked_at: null,
    created_at: new Date().toISOString(),
    ...over,
  });
  return token;
}

const PROPERTIES: Row[] = [
  { id: OWN.property, organization_id: OWN.org, name: 'Own place', slug: 'own-place' },
  { id: OTHER.property, organization_id: OTHER.org, name: 'Other place', slug: 'other-place' },
];
const ORGANIZATIONS: Row[] = [
  { id: OWN.org, owner_id: USER_ID, name: 'Own', slug: 'own', settings: { phone: '1' } },
  { id: OTHER.org, owner_id: 'someone-else', name: 'Other', slug: 'other', settings: {} },
];

/** `eq`, `neq`, `is.null` and `in` filters, the only ones these tables are asked for here. */
function filtered(rows: Row[], query: URLSearchParams): Row[] {
  return rows.filter((row) =>
    [...query].every(([column, filter]) => {
      if (filter.startsWith('eq.') && column in row) return String(row[column]) === filter.slice(3);
      if (filter.startsWith('neq.') && column in row)
        return String(row[column]) !== filter.slice(4);
      if (filter === 'is.null' && column in row) return row[column] === null;
      if (filter.startsWith('in.(') && column in row) {
        return filter.slice(4, -1).replaceAll('"', '').split(',').includes(String(row[column]));
      }
      return true;
    })
  );
}

function answer(call: Call, single: boolean): { status: number; body: unknown; count?: number } {
  const { path, method, query, body } = call;
  const rows = (found: Row[]) => ({
    status: 200,
    body: single ? (found[0] ?? null) : found,
    count: found.length,
  });

  switch (path) {
    case 'agent_tokens': {
      if (method === 'POST') {
        const row = {
          id: crypto.randomUUID(),
          last_used_at: null,
          revoked_at: null,
          ...(body as Row),
        };
        db.tokens.push(row);
        return rows([row]);
      }
      const found = filtered(db.tokens, query);
      if (method === 'PATCH') found.forEach((row) => Object.assign(row, body));
      if (method === 'DELETE') db.tokens = db.tokens.filter((row) => !found.includes(row));
      return rows(found);
    }
    case 'agent_write_events': {
      if (method === 'POST') {
        if (db.failEventInsert) return { status: 500, body: { message: 'insert failed' } };
        const row = { id: db.events.length + 1, status: null, ...(body as Row) };
        db.events.push(row);
        return rows([row]);
      }
      const found = filtered(db.events, query);
      found.forEach((row) => Object.assign(row, body));
      return rows(found);
    }
    case 'organizations':
      return rows(filtered(ORGANIZATIONS, query));
    case 'properties':
      return rows(filtered(PROPERTIES, query));
    case 'social_conversations': {
      const limit = Number(query.get('limit') ?? Infinity);
      return rows(filtered(db.threads, query).slice(0, limit));
    }
    case 'social_channel_connections':
      return rows(filtered(db.channels, query));
    case 'guest_submissions':
      return rows(filtered(db.bookings, query));
    case 'rpc/bump_rate_limit':
      return { status: 200, body: db.rateCount };
    case 'rpc/resolve_property_access': {
      const property = PROPERTIES.find((row) => row.id === (body as Row).p_property_id);
      if (!property) return { status: 200, body: [] };
      const org = ORGANIZATIONS.find((row) => row.id === property.organization_id);
      return { status: 200, body: [{ property, org, org_member: null, property_member: null }] };
    }
    case 'rpc/list_user_organizations':
      return {
        status: 200,
        body: ORGANIZATIONS.filter(
          (row) =>
            (body as Row).p_platform_admin === true || row.owner_id === (body as Row).p_user_id
        ).map((row) => ({ ...row, access_kind: 'owner', plan_limited: false })),
      };
    case 'rpc/list_all_organizations_for_platform_admin':
      return { status: 200, body: ORGANIZATIONS };
    case 'rpc/list_bookings_page': {
      const found = db.bookings.filter((row) => row.property_id === (body as Row).p_property_id);
      return { status: 200, body: { rows: found, total: found.length } };
    }
    default:
      return rows([]);
  }
}

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  const url = new URL(request.url);

  if (url.pathname === '/auth/v1/user') {
    const signedIn = request.headers.get('authorization') === 'Bearer browser-session';
    return Response.json(
      signedIn ? { id: USER_ID, email: ADMIN_EMAIL } : { message: 'invalid token' },
      { status: signedIn ? 200 : 401 }
    );
  }

  const raw = await request.text();
  const call: Call = {
    method: request.method,
    path: url.pathname.replace('/rest/v1/', ''),
    query: url.searchParams,
    body: raw ? JSON.parse(raw) : null,
  };
  db.calls.push(call);
  const single = (request.headers.get('accept') ?? '').includes('vnd.pgrst.object');
  const { status, body, count } = answer(call, single);
  return new Response(request.method === 'HEAD' ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'content-range': `0-0/${count ?? 0}` },
  });
}) as typeof fetch;

const { getMountedEdgeHandler } = await import('../../_shared/serveEdge.ts');

export type CallOptions = {
  method?: string;
  token?: string | null;
  query?: Record<string, string>;
  body?: unknown;
  headers?: Record<string, string>;
  path?: string;
};

export function buildRequest(fn: string, options: CallOptions = {}): Request {
  const query = new URLSearchParams(options.query);
  return new Request(`${FUNCTIONS_URL}${options.path ?? `/${fn}`}?${query}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
}

/** Import the real `index.ts` and call it the way the runtime would. */
export async function callFunction(fn: string, options: CallOptions = {}): Promise<Response> {
  await import(`../../${fn}/index.ts`);
  const handler = getMountedEdgeHandler(fn);
  assert(handler, `${fn} must mount through a serve wrapper`);
  return handler(buildRequest(fn, options));
}

/** Database calls other than the token lookup and the rate limit (and its random cleanup). */
export function dataCalls(): Call[] {
  const guard = ['agent_tokens', 'rpc/bump_rate_limit', 'request_rate_limits'];
  return db.calls.filter(({ path }) => !guard.includes(path));
}
