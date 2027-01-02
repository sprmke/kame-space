import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { callFunction, OWN } from '../harness/agentAccess.ts';

/*
 * The real `maintenance-items` handler against an in-memory `maintenance_items` table that caps
 * every answer at 1,000 rows, as PostgREST does (`max_rows` in `supabase/config.toml`).
 */

type Row = Record<string, unknown>;
const MAX_ROWS = 1000;
const ROW_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
let table: Row[] = [];
/** Runs between the handler's scope check and its write, like another host acting in that moment. */
let beforeWrite: (() => void) | null = null;
let beforeRead: (() => void) | null = null;

function item(over: Row): Row {
  return {
    id: ROW_ID,
    property_id: OWN.property,
    label: 'Deep clean',
    category: 'Cleaning',
    scheduled_on: '2026-10-01',
    notes: 'Bring the ladder',
    recurrence_series_id: null,
    recurrence_interval: null,
    completed_at: null,
    created_at: '2026-10-01T00:00:00.000Z',
    updated_at: '2026-10-01T00:00:00.000Z',
    ...over,
  };
}

function matches(row: Row, column: string, filter: string): boolean {
  const [op, ...rest] = filter.split('.');
  const wanted = rest.join('.');
  const value = row[column];
  if (op === 'is') return value === null;
  if (value === null || value === undefined) return false;
  if (op === 'eq') return String(value) === wanted;
  if (op === 'gt') return String(value) > wanted;
  if (op === 'gte') return String(value) >= wanted;
  if (op === 'lt') return String(value) < wanted;
  if (op === 'lte') return String(value) <= wanted;
  throw new Error(`unsupported filter ${column}=${filter}`);
}

/** `(scheduled_on.gt.D,and(scheduled_on.eq.D,id.gt.X))`, the only `or` this handler sends. */
function matchesCursor(row: Row, or: string): boolean {
  const cursor = or.match(
    /^\((\w+)\.(\w+)\.([^,]+),and\((\w+)\.eq\.([^,]+),id\.(\w+)\.([^)]+)\)\)$/
  );
  if (!cursor) throw new Error(`unsupported or=${or}`);
  const [, column, op, value, tieColumn, tieValue, idOp, id] = cursor;
  return (
    matches(row, column, `${op}.${value}`) ||
    (matches(row, tieColumn, `eq.${tieValue}`) && matches(row, 'id', `${idOp}.${id}`))
  );
}

function selectRows(query: URLSearchParams): Row[] {
  const found = table.filter((row) =>
    [...query].every(([column, filter]) => {
      if (['select', 'order', 'limit'].includes(column)) return true;
      return column === 'or' ? matchesCursor(row, filter) : matches(row, column, filter);
    })
  );
  const order = (query.get('order') ?? '').split(',').filter(Boolean);
  found.sort((a, b) => {
    for (const part of order) {
      const [column, direction] = part.split('.');
      const compared = String(a[column]).localeCompare(String(b[column]));
      if (compared) return direction === 'desc' ? -compared : compared;
    }
    return 0;
  });
  return found.slice(0, Math.min(MAX_ROWS, Number(query.get('limit') ?? MAX_ROWS)));
}

const otherTables = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (url.pathname !== '/rest/v1/maintenance_items') return otherTables(request);
  if (request.method === 'PATCH') beforeWrite?.();
  if (request.method === 'GET') beforeRead?.();
  const found = selectRows(url.searchParams);
  if (request.method === 'PATCH') {
    const patch = await request.json();
    found.forEach((row) => Object.assign(row, patch));
  }
  const single = (request.headers.get('accept') ?? '').includes('vnd.pgrst.object');
  if (single && found.length === 0) {
    return Response.json(
      { code: 'PGRST116', details: 'The result contains 0 rows', message: 'no rows' },
      { status: 406 }
    );
  }
  return Response.json(single ? found[0] : found);
}) as typeof fetch;

const session = { token: 'browser-session', query: { property_id: OWN.property } };
const patchItem = (body: Row) =>
  callFunction('maintenance-items', { ...session, method: 'PATCH', body: { id: ROW_ID, ...body } });
const list = async (query: Record<string, string> = {}): Promise<Row[]> => {
  const response = await callFunction('maintenance-items', {
    ...session,
    query: { ...session.query, ...query },
  });
  assertEquals(response.status, 200);
  return (await response.json()).data;
};
const backlog = (count: number, over: Row = {}) =>
  Array.from({ length: count }, (_, i) =>
    item({
      id: `row-${String(i).padStart(5, '0')}`,
      scheduled_on: `2026-0${1 + (i % 9)}-15`,
      ...over,
    })
  );
const uniqueIds = (rows: Row[]) => new Set(rows.map((row) => row.id)).size;

Deno.test('Mark done saves the completion and keeps the other fields', async () => {
  table = [item({ label: 'Renamed by a co-host' })];
  const response = await patchItem({ marked_complete: true, expected_completed_at: null });
  assertEquals(response.status, 200);
  assertEquals(typeof table[0].completed_at, 'string');
  assertEquals(table[0].label, 'Renamed by a co-host');
  assertEquals(table[0].notes, 'Bring the ladder');
});

Deno.test('Undo clears the completion the host last saw', async () => {
  const seen = '2026-12-01T04:00:00.000+00:00';
  table = [item({ completed_at: seen })];
  const response = await patchItem({ marked_complete: false, expected_completed_at: seen });
  assertEquals(response.status, 200);
  assertEquals(table[0].completed_at, null);
});

Deno.test('a completion that changed since the host loaded it answers 409', async () => {
  const saved = '2026-12-01T04:00:00.000+00:00';
  table = [item({ completed_at: saved })];
  const response = await patchItem({ marked_complete: true, expected_completed_at: null });
  assertEquals(response.status, 409);
  assertEquals(
    (await response.json()).error,
    'This reminder changed since you loaded it. Refresh and try again.'
  );
  assertEquals(table[0].completed_at, saved);
});

Deno.test('editing a reminder deleted in that moment does not claim it changed', async () => {
  table = [item({})];
  beforeWrite = () => (table = []);
  const response = await patchItem({ notes: 'New note' });
  beforeWrite = null;
  assertEquals(response.status, 404);
});

Deno.test('Mark done on a reminder deleted in that moment answers 404, not 409', async () => {
  table = [item({})];
  beforeWrite = () => (table = []);
  const response = await patchItem({ marked_complete: true, expected_completed_at: null });
  beforeWrite = null;
  assertEquals(response.status, 404);
});

Deno.test('a reminder deleted before the service reads it answers 404', async () => {
  table = [item({})];
  let reads = 0;
  beforeRead = () => {
    reads += 1;
    if (reads === 2) table = [];
  };
  const response = await patchItem({ notes: 'New note' });
  beforeRead = null;
  assertEquals(response.status, 404);
});

const REJECTED: Record<string, Row> = {
  'only an id': {},
  'only an expected completion': { expected_completed_at: null },
  'a label that is not text': { label: 7, notes: 'New note' },
  'a category that is not text': { category: null, notes: 'New note' },
  'notes that are not text': { notes: 7 },
  'a date that is not text': { scheduled_on: 7, notes: 'New note' },
  'a completion that is not a boolean': { marked_complete: 'yes' },
  'an expected completion for a series': {
    marked_complete: true,
    expected_completed_at: null,
    scope: 'all',
  },
  'an empty repeat end date': { notes: 'New note', recurrence_until: '' },
  'a repeat end date that is not text': { notes: 'New note', recurrence_until: 7 },
  'an expected completion with an empty repeat field': {
    marked_complete: true,
    expected_completed_at: null,
    recurrence_interval: null,
  },
  'an expected completion with a new schedule': {
    marked_complete: true,
    expected_completed_at: null,
    recurrence_interval: 'weekly',
  },
};
for (const [name, body] of Object.entries(REJECTED)) {
  Deno.test(`PATCH rejects ${name} and writes nothing`, async () => {
    table = [item({ recurrence_series_id: 'series-1', recurrence_interval: 'monthly' })];
    const before = structuredClone(table);
    const response = await patchItem(body);
    assertEquals(response.status, 400);
    assertEquals(table, before);
  });
}

Deno.test('a period returns its whole overdue backlog, once each', async () => {
  table = backlog(1201);
  const rows = await list({ from: '2026-12-01', to: '2026-12-31' });
  assertEquals(rows.length, 1201);
  assertEquals(uniqueIds(rows), 1201);
});

Deno.test('All dates returns more rows than one database page, newest first', async () => {
  table = backlog(1201, { completed_at: '2026-10-02T00:00:00.000Z' });
  const rows = await list();
  assertEquals(rows.length, 1201);
  assertEquals(uniqueIds(rows), 1201);
  const dates = rows.map((row) => String(row.scheduled_on));
  assertEquals(dates, [...dates].sort().reverse());
});

Deno.test('a period returns every reminder due in it by Telegram date, once each', async () => {
  table = backlog(1201, { scheduled_on: '2027-02-01' }).map((row, i) => ({
    ...row,
    telegram_due_date: `2026-12-0${1 + (i % 9)}`,
  }));
  const rows = await list({ from: '2026-12-01', to: '2026-12-31', include_due_in_range: 'true' });
  assertEquals(rows.length, 1201);
  assertEquals(uniqueIds(rows), 1201);
});
