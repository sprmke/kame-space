import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { authenticatedPostContract } from '../harness/authenticatedPostContract.ts';

const FN = 'dashboard-assistant-chat';

authenticatedPostContract(FN);

/* Regenerate and edit & resend replace saved messages only once the new answer is saved (#1050). */

const URL_BASE = 'http://127.0.0.1:54321';
const USER = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'host@example.test',
  aud: 'authenticated',
};
const ORG = { id: 'org-1', name: 'Test org', slug: 'test-org', owner_id: USER.id };

type Row = { id: string; role: string; content_text: string; created_at: string };

const savedThread = (): Row[] => [
  { id: 'q1', role: 'user', content_text: 'First question', created_at: '2026-12-01T00:00:01Z' },
  { id: 'a1', role: 'assistant', content_text: 'First answer', created_at: '2026-12-01T00:00:02Z' },
  { id: 'q2', role: 'user', content_text: 'Second question', created_at: '2026-12-01T00:00:03Z' },
  {
    id: 'a2',
    role: 'assistant',
    content_text: 'Second answer',
    created_at: '2026-12-01T00:00:04Z',
  },
];

type Outcome =
  | 'answers'
  | 'refused'
  | 'empty'
  | 'gives up'
  | 'finds nothing'
  | 'provider fails'
  | 'save fails'
  | 'history fails';

/** What the first model call asks for, and whether another tab posts while it runs. */
type Extras = {
  cancelsInvitation?: boolean;
  proposesInvite?: boolean;
  otherTab?: boolean;
  writeLimitReached?: boolean;
  changeFails?: boolean;
  opensPage?: boolean;
};

/** The rows the messages table would return for a PostgREST query string. */
function select(thread: Row[], query: URLSearchParams): Row[] {
  let rows = [...thread];
  for (const [key, value] of query) {
    const [op, ...rest] = value.split('.');
    const arg = rest.join('.');
    if (key === 'id' && op === 'eq') rows = rows.filter((row) => row.id === arg);
    if (key === 'id' && op === 'in') {
      const ids = arg.slice(1, -1).split(',');
      rows = rows.filter((row) => ids.includes(row.id));
    }
    if (key === 'created_at' && op === 'gte') rows = rows.filter((row) => row.created_at >= arg);
    if (key === 'created_at' && op === 'lt') rows = rows.filter((row) => row.created_at < arg);
  }
  return query.get('order')?.includes('desc') ? rows.reverse() : rows;
}

let thread: Row[] = [];
let outcome: Outcome = 'answers';
let prompts: string[] = [];
let added = 0;
let extras: Extras = {};
let writes: string[] = [];
let expired: string[] = [];
let messagesRead = false;
let openActionIds: string[] = [];
let answerIds: string[] = [];
let auditedMessages: (string | null)[] = [];
let countedMessages = 0;

function addMessage(role: string, text: string | null): Row {
  added += 1;
  const created_at = `2026-12-02T00:00:0${added}Z`;
  const row = { id: `new${added}`, role, content_text: text ?? '', created_at };
  thread.push(row);
  return row;
}

/** One function for every turn: the shared service client keeps the first `fetch` it sees. */
async function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const method = init?.method ?? 'GET';
  const payload = typeof init?.body === 'string' && init.body ? JSON.parse(init.body) : null;
  const wantsObject = new Headers(init?.headers).get('accept')?.includes('pgrst.object');
  const reply = (rows: unknown[]) => Response.json(wantsObject ? (rows[0] ?? null) : rows);

  if (url.hostname.includes('googleapis')) {
    prompts.push(String(init?.body));
    if (outcome === 'provider fails')
      return new Response('{"error":{"code":400}}', { status: 400 });
    const answerText = outcome === 'refused' ? 'password: 1234' : 'New answer';
    const blocksJson = JSON.stringify({ blocks: [{ type: 'text', text: answerText }] });
    const textByOutcome: Partial<Record<Outcome, string>> = {
      empty: '',
      'gives up': "I couldn't generate a response. Please try again.",
    };
    const text = textByOutcome[outcome] ?? blocksJson;
    const first = prompts.length === 1;
    if (first && extras.otherTab) addMessage('user', 'From another tab');
    let part: Record<string, unknown> = { text };
    if (outcome === 'finds nothing') {
      part = { functionCall: { name: 'propose_revoke_invitation', args: {} } };
    }
    if (first && extras.cancelsInvitation) {
      const args = { invitationId: 'inv-1' };
      part = { functionCall: { name: 'propose_revoke_invitation', args } };
    }
    if (first && extras.opensPage) {
      part = { functionCall: { name: 'open_page', args: { routeKey: 'org.team' } } };
    }
    if (first && extras.proposesInvite) {
      const args = { email: 'new@example.test' };
      part = { functionCall: { name: 'propose_invite_team_member', args } };
    }
    if (String(init?.body).includes('You are a safety reviewer')) {
      const args = { ok: true, violation: null };
      part = { functionCall: { name: 'extract_structured_data', args } };
    }
    const answer = { candidates: [{ content: { parts: [part] } }], usageMetadata: {} };
    return url.searchParams.get('alt') === 'sse'
      ? new Response(`data: ${JSON.stringify(answer)}\n\n`)
      : Response.json(answer);
  }
  if (url.pathname.endsWith('/auth/v1/user')) return Response.json(USER);
  if (url.pathname.endsWith('/rpc/replace_ai_dashboard_assistant_messages')) {
    openActionIds = payload.p_open_action_ids;
    if (outcome === 'save fails') return Response.json({ message: 'down' }, { status: 500 });
    const from = thread.findIndex((row) => row.id === payload.p_question_id);
    const known = [payload.p_question_id, ...payload.p_replaced_ids];
    if (thread.slice(from).some((row) => !known.includes(row.id))) {
      return Response.json({ message: 'This chat changed in another tab.' }, { status: 400 });
    }
    if (!payload.p_answer) return Response.json(null);
    thread = thread.filter((row) => !payload.p_replaced_ids.includes(row.id));
    if (payload.p_edited_question) addMessage('user', payload.p_edited_question.content_text);
    answerIds.push(payload.p_answer.id);
    return Response.json(addMessage('assistant', payload.p_answer.content_text).id);
  }
  if (url.pathname.endsWith('/rpc/increment_ai_dashboard_assistant_usage_daily')) {
    countedMessages += payload.p_messages;
    return Response.json(null);
  }
  if (url.pathname.includes('/rpc/')) return Response.json(null);
  if (url.pathname.endsWith('/organizations')) return reply([ORG]);
  if (url.pathname.includes('invitations')) {
    if (method !== 'GET') writes.push(`${method} ${url.pathname.split('/').pop()}`);
    if (method !== 'GET' && extras.changeFails) {
      return Response.json({ message: 'down' }, { status: 500 });
    }
    return reply([{ id: 'inv-1', organization_id: ORG.id, status: 'pending' }]);
  }
  if (url.pathname.endsWith('/ai_dashboard_assistant_pending_actions')) {
    if (method === 'POST') return reply([{ id: 'this-turn' }]);
    if (method === 'PATCH') {
      expired.push(`${url.searchParams.get('id')} ${url.searchParams.get('message_id')}`);
    }
    // Another tab confirms every proposal as soon as the chat is read.
    return reply(
      messagesRead
        ? []
        : [
            { id: 'open-a1', message_id: 'a1' },
            { id: 'open-a2', message_id: 'a2' },
          ]
    );
  }
  if (url.pathname.endsWith('/ai_dashboard_assistant_action_audit')) {
    auditedMessages.push(payload.message_id);
    return reply([]);
  }
  if (url.pathname.endsWith('/ai_dashboard_assistant_global_settings')) {
    return reply([{ id: true, enabled: true, agentic_mode_enabled: true }]);
  }
  if (url.pathname.endsWith('/ai_dashboard_assistant_usage_daily') && extras.writeLimitReached) {
    return reply([{ message_count: 0, write_action_count: 1_000_000 }]);
  }
  if (url.pathname.endsWith('/ai_dashboard_assistant_org_settings')) {
    return reply([{ organization_id: ORG.id, enabled: true }]);
  }
  if (url.pathname.endsWith('/properties')) return reply([{ id: 'p1', organization_id: ORG.id }]);
  if (url.pathname.endsWith('/pricing_plans')) {
    return reply([{ id: 'plan', code: 'test', features: { aiDashboardAssistant: true } }]);
  }
  if (url.pathname.endsWith('/ai_dashboard_assistant_conversations')) {
    return reply([{ id: 'c1', user_id: USER.id }]);
  }
  if (url.pathname.endsWith('/ai_dashboard_assistant_messages')) {
    if (method === 'POST') {
      return reply([addMessage(payload.role, payload.content_text)]);
    }
    if (outcome === 'history fails' && url.searchParams.get('select')?.includes('entity_refs')) {
      return Response.json({ message: 'down' }, { status: 500 });
    }
    messagesRead = true;
    const rows = select(thread, url.searchParams);
    if (method === 'DELETE') {
      for (const row of rows) thread.splice(thread.indexOf(row), 1);
      return new Response(null, { status: 204 });
    }
    return reply(rows.map((row) => ({ ...row, conversation_id: 'c1' })));
  }
  return reply([]);
}

/** Runs one turn against the in-memory messages table and returns the thread it leaves behind. */
async function runTurn(
  body: Record<string, unknown>,
  turnOutcome: Outcome,
  turnExtras: Extras = {}
) {
  thread = savedThread();
  outcome = turnOutcome;
  prompts = [];
  added = 0;
  extras = turnExtras;
  writes = [];
  expired = [];
  messagesRead = false;
  openActionIds = [];
  answerIds = [];
  auditedMessages = [];
  countedMessages = 0;
  const realFetch = globalThis.fetch;
  const env = { GEMINI_API_KEY: 'test', SUPER_ADMIN_EMAILS: USER.email };
  for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
  globalThis.fetch = fakeFetch;

  try {
    const { getMountedEdgeHandler } = await import('../../_shared/serveEdge.ts');
    await import(`../../${FN}/index.ts`);
    const response = await getMountedEdgeHandler(FN)!(
      new Request(`${URL_BASE}/${FN}`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test-jwt', 'content-type': 'application/json' },
        body: JSON.stringify({ orgSlug: ORG.slug, conversationId: 'c1', pageContext: {}, ...body }),
      })
    );
    const { success } = await response.json();
    return {
      success,
      ids: thread.map((row) => row.id),
      prompts,
      writes,
      expired,
      openActionIds,
      answerIds,
      auditedMessages,
      countedMessages,
    };
  } finally {
    globalThis.fetch = realFetch;
    for (const key of Object.keys(env)) Deno.env.delete(key);
  }
}

const regenerate = { regenerate: true };
const edit = { editMessageId: 'q2', message: 'Edited question' };

Deno.test('a failed regenerate keeps the saved answer', async () => {
  const turn = await runTurn(regenerate, 'provider fails');
  assertEquals([turn.success, turn.prompts.length, turn.ids], [false, 1, ['q1', 'a1', 'q2', 'a2']]);
});

Deno.test('a failed edit keeps the saved messages and saves no question', async () => {
  const turn = await runTurn(edit, 'provider fails');
  assertEquals([turn.success, turn.prompts.length, turn.ids], [false, 1, ['q1', 'a1', 'q2', 'a2']]);
});

Deno.test('an answer that cannot be saved keeps the saved messages', async () => {
  for (const body of [regenerate, edit]) {
    const turn = await runTurn(body, 'save fails');
    assertEquals([turn.success, turn.ids], [false, ['q1', 'a1', 'q2', 'a2']]);
  }
});

for (const [label, noAnswer] of [
  ['an answer that the safety check refuses', 'refused'],
  ['an empty answer', 'empty'],
  ['a model that gives up', 'gives up'],
  ['a turn whose lookups all fail', 'finds nothing'],
] as const) {
  Deno.test(`${label} keeps the saved messages`, async () => {
    for (const body of [regenerate, edit]) {
      const turn = await runTurn(body, noAnswer);
      assertEquals([turn.success, turn.ids], [false, ['q1', 'a1', 'q2', 'a2']]);
      // Counted like any other reply.
      assertEquals(turn.countedMessages, 1);
    }
    const newQuestion = await runTurn({ message: 'New question' }, noAnswer);
    assertEquals(newQuestion.success, true);
  });
}

Deno.test('a replacement does not run without the earlier messages', async () => {
  for (const body of [regenerate, edit]) {
    const turn = await runTurn(body, 'history fails');
    assertEquals([turn.success, turn.prompts.length], [false, 0]);
    assertEquals(turn.ids, ['q1', 'a1', 'q2', 'a2']);
  }
});

Deno.test('a regenerate replaces the old answer once the new one is saved', async () => {
  const turn = await runTurn(regenerate, 'answers');
  assertEquals([turn.success, turn.ids], [true, ['q1', 'a1', 'q2', 'new1']]);
});

Deno.test('an edit replaces the old messages once the new answer is saved', async () => {
  const turn = await runTurn(edit, 'answers');
  assertEquals([turn.success, turn.ids], [true, ['q1', 'a1', 'new1', 'new2']]);
  const prompts = turn.prompts.join('\n');
  assertEquals(
    [prompts.includes('First answer'), prompts.includes('Second answer')],
    [true, false]
  );
});

Deno.test('a replacement applies no changes when another tab changed the chat', async () => {
  const ask = { editMessageId: 'q2', message: 'Cancel the pending team invitation' };
  const alone = await runTurn(ask, 'answers', { cancelsInvitation: true });
  assertEquals([alone.success, alone.writes.length], [true, 1]);
  // Not the old question: another tab may delete it before the audit row is written.
  assertEquals(alone.auditedMessages, [null]);

  const raced = await runTurn(ask, 'answers', { cancelsInvitation: true, otherTab: true });
  assertEquals([raced.success, raced.writes], [false, []]);
  assertEquals(raced.ids, ['q1', 'a1', 'q2', 'a2', 'new1']);
});

Deno.test('a page to open is an answer, also without any text', async () => {
  const turn = await runTurn(
    { editMessageId: 'q2', message: 'Where do I manage my team?' },
    'empty',
    { opensPage: true }
  );
  assertEquals([turn.success, turn.ids], [true, ['q1', 'a1', 'new1', 'new2']]);
});

Deno.test('an answer whose change failed keeps the saved messages', async () => {
  const ask = { editMessageId: 'q2', message: 'Cancel the pending team invitation' };
  for (const text of ['answers', 'empty'] as const) {
    const failed = await runTurn(ask, text, { cancelsInvitation: true, changeFails: true });
    assertEquals([failed.success, failed.writes.length], [false, 1]);
    assertEquals(failed.ids, ['q1', 'a1', 'q2', 'a2']);
  }

  const applied = await runTurn(ask, 'empty', { cancelsInvitation: true });
  assertEquals([applied.success, applied.ids], [true, ['q1', 'a1', 'new1', 'new2']]);
});

Deno.test('a change refused by the daily change limit keeps the saved messages', async () => {
  const turn = await runTurn(
    { editMessageId: 'q2', message: 'Cancel the pending team invitation' },
    'answers',
    { cancelsInvitation: true, writeLimitReached: true }
  );
  assertEquals([turn.success, turn.writes], [false, []]);
  assertEquals(turn.ids, ['q1', 'a1', 'q2', 'a2']);
});

Deno.test(
  'a replacement is refused when the chat has a newer message than the host sees',
  async () => {
    for (const body of [regenerate, edit]) {
      const stale = await runTurn({ ...body, lastMessageId: 'a1' }, 'answers');
      assertEquals([stale.success, stale.prompts.length], [false, 0]);
      assertEquals(stale.ids, ['q1', 'a1', 'q2', 'a2']);

      const current = await runTurn({ ...body, lastMessageId: 'a2' }, 'answers');
      assertEquals(current.success, true);
    }
  }
);

Deno.test('a replacement that is not saved closes only its own proposal', async () => {
  const turn = await runTurn(
    { editMessageId: 'q2', message: 'Invite new@example.test to the team' },
    'save fails',
    { proposesInvite: true }
  );
  assertEquals([turn.success, turn.expired], [false, ['eq.this-turn eq.q2']]);
});

Deno.test('a save is checked against the proposals open before the chat was read', async () => {
  for (const body of [regenerate, edit]) {
    assertEquals((await runTurn(body, 'answers')).openActionIds, ['open-a2']);
  }
});

Deno.test('a replacement is saved with the id the app chose', async () => {
  const answerId = '00000000-0000-4000-8000-00000000000a';
  const turn = await runTurn({ ...regenerate, answerId }, 'answers');
  assertEquals(turn.answerIds, [answerId]);
});
