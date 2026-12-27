import { assert, assertEquals, assertMatch } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { hashAgentToken } from '../../_shared/agentAccess/agentAuth.ts';
import { addToken, callFunction, db, resetDb, USER_ID } from '../harness/agentAccess.ts';

const token = 'browser-session';
const create = (body: Record<string, unknown>) =>
  callFunction('agent-tokens', { method: 'POST', token, body: { action: 'create', ...body } });

Deno.test('agent-tokens needs a session', async () => {
  resetDb();
  assertEquals((await callFunction('agent-tokens')).status, 401);
});

Deno.test('agent-tokens creates a token, shows it once and stores only its hash', async () => {
  resetDb();
  const response = await create({ name: ' My agent ', access: 'write', expiresInDays: 30 });
  assertEquals(response.status, 200);
  const { data } = await response.json();
  assertMatch(data.token, /^kame_agt_[A-Za-z0-9_-]{43}$/);

  const [row] = db.tokens;
  assertEquals(row.token_hash, await hashAgentToken(data.token));
  assertEquals(row.user_id, USER_ID);
  assertEquals(row.name, 'My agent');
  assertEquals(row.scopes, ['read', 'write']);
  const days = Date.parse(String(row.expires_at)) - Date.parse(String(row.created_at));
  assertEquals(days / 86_400_000, 30);
  assert(!JSON.stringify(db.calls).includes(data.token), 'the token must never reach the database');

  const list = await (await callFunction('agent-tokens', { token })).text();
  assert(list.includes(data.agentToken.prefix));
  assert(!list.includes(data.token) && !list.includes(String(row.token_hash)));
});

Deno.test('agent-tokens defaults to 180 days and refuses bad input', async () => {
  resetDb();
  await create({ name: 'A', access: 'read' });
  const [row] = db.tokens;
  const days = Date.parse(String(row.expires_at)) - Date.parse(String(row.created_at));
  assertEquals(days / 86_400_000, 180);

  for (const body of [
    { name: '', access: 'read' },
    { name: 'x'.repeat(61), access: 'read' },
    { name: 'A', access: 'admin' },
    { name: 'A', access: 'read', expiresInDays: 0 },
    { name: 'A', access: 'read', expiresInDays: 366 },
    { name: 'A', access: 'read', expiresInDays: '30' },
  ]) {
    assertEquals((await create(body)).status, 400, JSON.stringify(body));
  }
  assertEquals(db.tokens.length, 1);
});

Deno.test('agent-tokens stops at 20 active tokens', async () => {
  resetDb();
  for (let i = 0; i < 20; i++) await addToken();
  assertEquals((await create({ name: 'A', access: 'read' })).status, 409);
});

Deno.test('creates at the same moment never pass 20 active tokens', async () => {
  resetDb();
  for (let i = 0; i < 18; i++) await addToken();
  const answers = await Promise.all(
    Array.from({ length: 5 }, () => create({ name: 'A', access: 'read' }))
  );
  assert(db.tokens.length <= 20, `${db.tokens.length} tokens`);
  assertEquals(answers.filter((answer) => answer.status === 200).length, db.tokens.length - 18);
});

Deno.test('agent-tokens revokes only the caller tokens', async () => {
  resetDb();
  const mine = crypto.randomUUID();
  const theirs = crypto.randomUUID();
  await addToken({ id: mine });
  await addToken({ id: theirs, user_id: 'someone-else' });
  const revoke = (id: string) =>
    callFunction('agent-tokens', { method: 'POST', token, body: { action: 'revoke', id } });

  assertEquals((await revoke(theirs)).status, 404);
  assertEquals(db.tokens[1].revoked_at, null);
  assertEquals((await revoke(mine)).status, 200);
  assert(db.tokens[0].revoked_at);
  assertEquals((await revoke('not-a-uuid')).status, 400);
});
