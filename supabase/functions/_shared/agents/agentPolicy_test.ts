import { assert, assertEquals, assertNotEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  canonicalJson,
  canSuggestPromotion,
  isTrivialGuestMessage,
  maintenanceCategoryFor,
  maintenanceDedupeKey,
  normalizeMaintenanceCategory,
  payloadHash,
  priorityForIssue,
  resolveAutonomy,
  retryDelaySeconds,
  scheduledOnForPriority,
  shouldAutoExecute,
} from './agentPolicy.ts';

Deno.test('resolveAutonomy: defaults to suggest and ignores junk', () => {
  assertEquals(resolveAutonomy({}, 'maintenance.create_item', true), 'suggest');
  assertEquals(resolveAutonomy(null, 'maintenance.create_item', true), 'suggest');
  assertEquals(
    resolveAutonomy({ 'maintenance.create_item': 'yolo' }, 'maintenance.create_item', true),
    'suggest'
  );
  assertEquals(
    resolveAutonomy({ 'maintenance.create_item': 'off' }, 'maintenance.create_item', true),
    'off'
  );
});

Deno.test('resolveAutonomy: auto only when the action type allows it', () => {
  const settings = { 'maintenance.create_item': 'auto' };
  assertEquals(resolveAutonomy(settings, 'maintenance.create_item', true), 'auto');
  assertEquals(resolveAutonomy(settings, 'maintenance.create_item', false), 'suggest');
});

Deno.test('shouldAutoExecute: only auto + clear', () => {
  assert(shouldAutoExecute('auto', 'clear'));
  assert(!shouldAutoExecute('auto', 'likely'));
  assert(!shouldAutoExecute('auto', 'unsure'));
  assert(!shouldAutoExecute('suggest', 'clear'));
  assert(!shouldAutoExecute('off', 'clear'));
});

Deno.test('priorityForIssue: guest in the unit raises the stakes', () => {
  assertEquals(priorityForIssue('normal', 'blocks_stay', true), 'urgent');
  assertEquals(priorityForIssue('normal', 'blocks_stay', false), 'high');
  assertEquals(priorityForIssue('normal', 'degrades_stay', true), 'high');
  assertEquals(priorityForIssue('low', 'degrades_stay', true), 'normal');
  assertEquals(priorityForIssue('low', 'cosmetic', true), 'low');
  assertEquals(priorityForIssue('urgent', 'cosmetic', false), 'urgent');
  assertEquals(priorityForIssue('normal', 'degrades_stay', false), 'normal');
});

Deno.test('scheduledOnForPriority: offsets in Manila days', () => {
  assertEquals(scheduledOnForPriority('urgent', '2026-12-31'), '2026-12-31');
  assertEquals(scheduledOnForPriority('high', '2026-12-31'), '2027-01-01');
  assertEquals(scheduledOnForPriority('normal', '2026-12-31'), '2027-01-03');
  assertEquals(scheduledOnForPriority('low', '2026-12-31'), '2027-01-07');
});

Deno.test('canonicalJson / payloadHash: key order never changes the hash', async () => {
  const a = { label: 'Leak', nested: { b: 1, a: [2, { y: 1, x: 2 }] }, skip: undefined };
  const b = { nested: { a: [2, { x: 2, y: 1 }], b: 1 }, label: 'Leak' };
  assertEquals(canonicalJson(a), canonicalJson(b));
  assertEquals(await payloadHash(a), await payloadHash(b));
  assertNotEquals(await payloadHash(a), await payloadHash({ ...b, label: 'Leak!' }));
  assertEquals((await payloadHash(a)).length, 64);
});

Deno.test('maintenanceCategoryFor: English and Tagalog', () => {
  assertEquals(maintenanceCategoryFor('The bathroom faucet is leaking'), 'Plumbing');
  assertEquals(maintenanceCategoryFor('may tulo po sa CR'), 'Plumbing');
  assertEquals(maintenanceCategoryFor('hindi malamig yung aircon'), 'Aircon');
  assertEquals(maintenanceCategoryFor('walang kuryente sa kwarto'), 'Electrical');
  assertEquals(maintenanceCategoryFor('maraming ipis'), 'Pest Control');
  assertEquals(maintenanceCategoryFor('the wifi keeps dropping'), 'Utilities');
  assertEquals(maintenanceCategoryFor('sira yung pinto'), 'Repairs');
  assertEquals(maintenanceCategoryFor('something feels off'), 'Other');
});

Deno.test('normalizeMaintenanceCategory: case-insensitive, unknown to Other', () => {
  assertEquals(normalizeMaintenanceCategory('plumbing'), 'Plumbing');
  assertEquals(normalizeMaintenanceCategory('PEST CONTROL'), 'Pest Control');
  assertEquals(normalizeMaintenanceCategory('rocket repair'), 'Other');
  assertEquals(normalizeMaintenanceCategory(42), 'Other');
});

Deno.test('maintenanceDedupeKey: same conversation and category collide', () => {
  const a = maintenanceDedupeKey({ propertyId: 'p1', conversationId: 'c1', category: 'Plumbing' });
  const b = maintenanceDedupeKey({ propertyId: 'p1', conversationId: 'c1', category: 'Plumbing' });
  const c = maintenanceDedupeKey({ propertyId: 'p1', conversationId: 'c1', category: 'Aircon' });
  const d = maintenanceDedupeKey({
    propertyId: 'p1',
    conversationId: null,
    category: 'Pest Control',
    fallbackId: 'g1',
  });
  assertEquals(a, b);
  assertNotEquals(a, c);
  assertEquals(d, 'maintenance:p1:g1:pest_control');
});

Deno.test('isTrivialGuestMessage: skips thanks and emoji, keeps real reports', () => {
  for (const text of ['ok', 'Thanks!', 'salamat po', 'noted po', '👍', 'Good morning']) {
    assert(isTrivialGuestMessage(text), text);
  }
  for (const text of ['the sink is leaking', 'thanks, but the aircon is not cold']) {
    assert(!isTrivialGuestMessage(text), text);
  }
});

Deno.test('canSuggestPromotion: needs volume, a high unchanged rate and no undo', () => {
  assert(!canSuggestPromotion({ decided: 9, approvedUnchanged: 9, undone: 0 }));
  assert(canSuggestPromotion({ decided: 10, approvedUnchanged: 9, undone: 0 }));
  assert(!canSuggestPromotion({ decided: 10, approvedUnchanged: 8, undone: 0 }));
  assert(!canSuggestPromotion({ decided: 20, approvedUnchanged: 20, undone: 1 }));
});

Deno.test('retryDelaySeconds: doubles and caps', () => {
  assertEquals(retryDelaySeconds(1), 30);
  assertEquals(retryDelaySeconds(2), 60);
  assertEquals(retryDelaySeconds(4), 240);
  assertEquals(retryDelaySeconds(20), 3600);
});
