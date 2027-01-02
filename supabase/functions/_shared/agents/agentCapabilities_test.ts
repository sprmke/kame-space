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
    messageGuest: false,
  });
  assertEquals(withoutOrgLeaf('maintenance.create_item', 'p1').decide, true);

  const withOrgLeaf = capabilityCheck(hasLeaf, ['org.settings.aiAssistant:edit']);
  assertEquals(withOrgLeaf('memory.remember', 'p1'), {
    decide: true,
    undo: true,
    openChat: false,
    messageGuest: false,
  });
});

Deno.test('capabilityCheck: the org leaf alone is not enough without the property leaf', () => {
  const check = capabilityCheck(() => false, ['org.settings.aiAssistant:edit']);
  assertEquals(check('memory.remember', 'p1').decide, false);
  assertEquals(check('unknown.action', 'p1'), {
    decide: false,
    undo: false,
    openChat: false,
    messageGuest: false,
  });
});

Deno.test(
  'capabilityCheck: the org leaf without maintenance write leaves cannot save a note',
  () => {
    const viewOnly = capabilityCheck(
      (leaf) => leaf === 'maintenance:view',
      ['org.settings.aiAssistant:edit']
    );
    assertEquals(viewOnly('memory.remember', 'p1'), {
      decide: false,
      undo: false,
      openChat: false,
      messageGuest: false,
    });

    const canAddOnly = capabilityCheck(
      (leaf) => leaf === 'maintenance:view' || leaf === 'maintenance.reminders:add',
      ['org.settings.aiAssistant:edit']
    );
    assertEquals(canAddOnly('memory.remember', 'p1'), {
      decide: true,
      undo: false,
      openChat: false,
      messageGuest: false,
    });
  }
);

Deno.test('capabilityCheck: messaging the guest needs its own Messages leaf', () => {
  const check = capabilityCheck((leaf) => leaf !== 'inbox.messages:edit', []);
  assertEquals(check('maintenance.create_item', 'p1').openChat, true);
  assertEquals(check('maintenance.create_item', 'p1').messageGuest, false);
  assertEquals(capabilityCheck(() => true, [])('maintenance.create_item', 'p1').messageGuest, true);
});
