import '../testSupabaseEnv.ts';
import {
  assert,
  assertEquals,
  assertStringIncludes,
} from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { maintenanceGuestNote, validateAgentEdit } from './agentActions.ts';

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
