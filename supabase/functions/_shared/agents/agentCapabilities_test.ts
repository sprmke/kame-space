import '../testSupabaseEnv.ts';
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { capabilityCheck } from './agentCapabilities.ts';

const maintenanceLeaves = new Set([
  'maintenance:view',
  'maintenance.reminders:add',
  'maintenance.reminders:delete',
]);
const hasLeaf = (leaf: string) => maintenanceLeaves.has(leaf);

Deno.test('capabilityCheck: AI notes need the org leaf, maintenance does not', () => {
  const withoutOrgLeaf = capabilityCheck(hasLeaf, ['org.settings:view']);
  assertEquals(withoutOrgLeaf('memory.remember', 'p1'), {
    decide: false,
    undo: false,
    openChat: false,
  });
  assertEquals(withoutOrgLeaf('maintenance.create_item', 'p1').decide, true);

  const withOrgLeaf = capabilityCheck(hasLeaf, ['org.settings.aiAssistant:edit']);
  assertEquals(withOrgLeaf('memory.remember', 'p1'), { decide: true, undo: true, openChat: false });
});

Deno.test('capabilityCheck: the org leaf alone is not enough without the property leaf', () => {
  const check = capabilityCheck(() => false, ['org.settings.aiAssistant:edit']);
  assertEquals(check('memory.remember', 'p1').decide, false);
  assertEquals(check('unknown.action', 'p1'), { decide: false, undo: false, openChat: false });
});
