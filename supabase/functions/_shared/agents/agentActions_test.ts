import '../testSupabaseEnv.ts';
import {
  assert,
  assertEquals,
  assertStringIncludes,
} from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { AgentMemoryError } from './agentMemory.ts';

import {
  AI_NOTES_PERMISSION,
  getAgentAction,
  refreshAgentPayloadForToday,
  validateAgentEdit,
  validateAgentPayload,
} from './agentActions.ts';
import { maintenanceGuestNote } from './guestNote.ts';
import { resolveAutonomy } from './agentPolicy.ts';

const base = {
  label: 'Fix leaking sink',
  category: 'Plumbing',
  priority: 'high',
  scheduled_on: '2026-12-28',
  notes: null,
  recurrence_interval: null,
  conversation_id: null,
  notify_guest: true,
  guest_note: maintenanceGuestNote('2026-12-28'),
};

Deno.test('validateAgentEdit: a new date rewrites the untouched guest note', () => {
  const out = validateAgentEdit('maintenance.create_item', base, {
    ...base,
    scheduled_on: '2027-01-04',
  });
  assert(out.ok);
  assertEquals(out.payload.guest_note, maintenanceGuestNote('2027-01-04'));
  assertStringIncludes(String(out.payload.guest_note), 'Jan 4');
});

Deno.test('validateAgentEdit: keeps a note the host wrote', () => {
  const out = validateAgentEdit('maintenance.create_item', base, {
    ...base,
    scheduled_on: '2027-01-04',
    guest_note: 'Our handyman comes Monday.',
  });
  assert(out.ok);
  assertEquals(out.payload.guest_note, 'Our handyman comes Monday.');
});

Deno.test('validateAgentEdit: turning guest notes on fills the fixed note', () => {
  const out = validateAgentEdit(
    'maintenance.create_item',
    { ...base, notify_guest: false, guest_note: null },
    { ...base, notify_guest: true, guest_note: null, priority: 'urgent' }
  );
  assert(out.ok);
  assertEquals(out.payload.guest_note, maintenanceGuestNote('2026-12-28'));
});

Deno.test('maintenanceGuestNote: says today only when the fix is today', () => {
  assertStringIncludes(maintenanceGuestNote('2026-12-28', '2026-12-28'), 'for today (');
  const later = maintenanceGuestNote('2027-01-04', '2026-12-28');
  assertEquals(later.includes('today'), false);
  assertStringIncludes(later, 'Jan 4');
});

Deno.test('validateAgentEdit: rejects an unknown field', () => {
  const out = validateAgentEdit('maintenance.create_item', base, { ...base, refund: 5000 });
  assertEquals(out.ok, false);
});

Deno.test('refreshAgentPayloadForToday: a past date moves to today with a today note', () => {
  const dayOld = {
    ...base,
    scheduled_on: '2026-12-27',
    guest_note: maintenanceGuestNote('2026-12-27', '2026-12-27'),
  };
  const out = refreshAgentPayloadForToday('maintenance.create_item', dayOld, '2026-12-28');
  assertEquals(out.scheduled_on, '2026-12-28');
  assertEquals(out.guest_note, maintenanceGuestNote('2026-12-28', '2026-12-28'));
  assertStringIncludes(String(out.guest_note), 'for today (Mon, Dec 28)');
});

Deno.test('refreshAgentPayloadForToday: "today" becomes a date once the day passes', () => {
  const proposed = {
    ...base,
    scheduled_on: '2026-12-29',
    guest_note: maintenanceGuestNote('2026-12-29', '2026-12-29'),
  };
  const out = refreshAgentPayloadForToday('maintenance.create_item', proposed, '2026-12-28');
  assertEquals(out.scheduled_on, '2026-12-29');
  assertEquals(out.guest_note, maintenanceGuestNote('2026-12-29', '2026-12-28'));
});

Deno.test('refreshAgentPayloadForToday: keeps a note the host wrote', () => {
  const custom = { ...base, scheduled_on: '2026-12-27', guest_note: 'Our handyman comes today.' };
  const out = refreshAgentPayloadForToday('maintenance.create_item', custom, '2026-12-28');
  assertEquals(out.scheduled_on, '2026-12-28');
  assertEquals(out.guest_note, 'Our handyman comes today.');
});

Deno.test('refreshAgentPayloadForToday: a future proposal is left alone', () => {
  const future = {
    ...base,
    scheduled_on: '2027-01-04',
    guest_note: maintenanceGuestNote('2027-01-04', '2026-12-27'),
  };
  assertEquals(
    refreshAgentPayloadForToday('maintenance.create_item', future, '2026-12-28'),
    future
  );
});

Deno.test('memory.remember: trims the note and checks its length and kind', () => {
  const ok = validateAgentPayload('memory.remember', {
    content: '  Our plumber is Mang Jun.  ',
    kind: 'fact',
  });
  assert(ok.ok);
  assertEquals(ok.payload.content, 'Our plumber is Mang Jun.');
  assert(!validateAgentPayload('memory.remember', { content: 'ok', kind: 'fact' }).ok);
  assert(!validateAgentPayload('memory.remember', { content: 'x'.repeat(501), kind: 'fact' }).ok);
  assert(!validateAgentPayload('memory.remember', { content: '👍a', kind: 'fact' }).ok);
  assert(validateAgentPayload('memory.remember', { content: '👍'.repeat(500), kind: 'fact' }).ok);
  assert(
    !validateAgentPayload('memory.remember', { content: 'Gate code 1234', kind: 'secret' }).ok
  );
  assert(
    !validateAgentPayload('memory.remember', {
      content: 'Gate code 1234',
      kind: 'fact',
      scope: 'organization',
    }).ok
  );
});

Deno.test('memory.remember: never runs alone and needs the AI notes org leaf', () => {
  const def = getAgentAction('memory.remember');
  assertEquals(def.autoAllowed, false);
  assertEquals(def.revisable, false);
  assertEquals(def.orgPermission, AI_NOTES_PERMISSION);
  assertEquals(resolveAutonomy({ 'memory.remember': 'auto' }, 'memory.remember', false), 'suggest');
  assertEquals(getAgentAction('maintenance.create_item').orgPermission, undefined);
});

Deno.test(
  'memory.remember: a full notes list found while saving keeps the decision pending',
  () => {
    const action = getAgentAction('memory.remember');
    assertEquals(
      action.holdOnError?.(new AgentMemoryError('limit_reached', 'full'))?.code,
      'memory_limit'
    );
    assertEquals(action.holdOnError?.(new Error('provider down')) ?? null, null);
    assertEquals(getAgentAction('maintenance.create_item').holdOnError, undefined);
  }
);
