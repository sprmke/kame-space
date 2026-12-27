import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { AGENT_OPERATIONS } from '../../_shared/agentAccess/registry.ts';
import { addToken, callFunction, resetDb, USER_ID } from '../harness/agentAccess.ts';

type Operation = { id: string; path: string; access: string; input: { body?: unknown } };

Deno.test('agent-manifest needs an agent token, not a browser session', async () => {
  resetDb();
  assertEquals((await callFunction('agent-manifest')).status, 401);
  assertEquals((await callFunction('agent-manifest', { token: 'browser-session' })).status, 401);
});

Deno.test('agent-manifest lists every operation for a read and write token', async () => {
  resetDb();
  const token = await addToken({ scopes: ['read', 'write'] });
  const manifest = await (await callFunction('agent-manifest', { token })).json();
  assertEquals(manifest.app, 'kame-space');
  assertEquals(manifest.account, { id: USER_ID, label: 'My agent' });
  assertEquals(manifest.scopes, ['read', 'write']);
  assertEquals(manifest.operations.length, AGENT_OPERATIONS.length);
  assertEquals(
    manifest.operations.find((operation: Operation) => operation.id === 'calendar.block'),
    {
      id: 'calendar.block',
      title: 'Block dates',
      method: 'PATCH',
      path: '/property-pricing',
      access: 'write',
      risk: 'low',
      input: {
        query: {
          property_id: {
            type: 'string',
            description: 'Property id from properties.list',
            required: true,
          },
        },
        body: {
          blockRange: {
            type: 'object',
            required: true,
            properties: {
              startDate: { type: 'string', description: 'YYYY-MM-DD', required: true },
              endDate: { type: 'string', description: 'YYYY-MM-DD', required: true },
              note: { type: 'string' },
            },
          },
        },
      },
    }
  );
});

Deno.test('agent-manifest leaves writes out for a read token', async () => {
  resetDb();
  const manifest = await (await callFunction('agent-manifest', { token: await addToken() })).json();
  assert(manifest.operations.length > 0);
  assert(manifest.operations.every((operation: Operation) => operation.access === 'read'));
});
