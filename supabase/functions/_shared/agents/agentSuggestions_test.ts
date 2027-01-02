import '../testSupabaseEnv.ts';
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { approvalShown, payloadToRun } from './agentDecisions.ts';
import { maintenanceGuestNote } from './guestNote.ts';
import {
  type AgentSuggestionRow,
  listCursorFilter,
  serializeSuggestion,
} from './agentSuggestions.ts';

const row = {
  id: 's1',
  property_id: 'p1',
  evidence: [
    {
      kind: 'message',
      conversationId: 'c1',
      messageId: 'm1',
      excerpt: 'Leak in the CR, call me at 0917 000 0000',
      at: '2026-12-27T01:00:00Z',
    },
  ],
} as unknown as AgentSuggestionRow;

Deno.test('serializeSuggestion: guest words only for callers who can read the chat', () => {
  assertEquals(
    serializeSuggestion(row, true).evidence[0].excerpt,
    'Leak in the CR, call me at 0917 000 0000'
  );
  const hidden = serializeSuggestion(row, false).evidence[0];
  assertEquals(hidden.excerpt, null);
  assertEquals(hidden.conversationId, 'c1');
  assertEquals(hidden.messageId, 'm1');
});

Deno.test('serializeSuggestion: the AI summary of a chat needs Messages access too', () => {
  const triage = { ...row, skill_id: 'guest_message_triage', summary: 'Leak in the CR.' };
  assertEquals(serializeSuggestion(triage, true).summary, 'Leak in the CR.');
  assertEquals(serializeSuggestion(triage, false).summary, null);
  const repeat = { ...row, skill_id: 'maintenance_repeat_issue', summary: 'A quarterly check.' };
  assertEquals(serializeSuggestion(repeat, false).summary, 'A quarterly check.');
});

Deno.test('serializeSuggestion: a waiting draft shows what an approval today would run', () => {
  const draft = {
    ...row,
    action_type: 'maintenance.create_item',
    status: 'pending',
    payload: {
      label: 'Fix sink',
      category: 'Plumbing',
      priority: 'high',
      scheduled_on: '2026-12-27',
      notify_guest: true,
      guest_note: maintenanceGuestNote('2026-12-27', '2026-12-26'),
    },
  } as unknown as AgentSuggestionRow;
  const shown = serializeSuggestion(draft, true, '2026-12-28').payload;
  assertEquals(shown.scheduled_on, '2026-12-28');
  assertEquals(shown.guest_note, maintenanceGuestNote('2026-12-28', '2026-12-28'));
  const done = serializeSuggestion({ ...draft, status: 'executed' }, true, '2026-12-28').payload;
  assertEquals(done.scheduled_on, '2026-12-27');
});

Deno.test('listCursorFilter: only cursors this API made reach the query', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const at = '2026-12-27T01:00:00.123456+00:00';
  assertEquals(
    listCursorFilter('done', `${at}_${id}`),
    `updated_at.lt."${at}",and(updated_at.eq."${at}",id.lt.${id})`
  );
  assertEquals(listCursorFilter('pending', `${at}_${id}`), null);
  assertEquals(listCursorFilter('done', `${at}",status.eq.pending_${id}`), null);
});

Deno.test('an edit that keeps the old guest message runs with the new date in it', () => {
  const payload = {
    label: 'Faucet issue reported by a guest',
    category: 'Plumbing',
    priority: 'high',
    scheduled_on: '2026-12-31',
    conversation_id: '00000000-0000-4000-8000-000000000001',
    notify_guest: true,
    guest_note: maintenanceGuestNote('2026-12-31', '2026-12-30'),
  };
  const runs = payloadToRun(
    { action_type: 'maintenance.create_item', payload },
    { ...payload, scheduled_on: '2027-01-02' },
    '2026-12-30'
  );
  assertEquals(approvalShown(runs, true), {
    scheduled_on: '2027-01-02',
    guest_note: maintenanceGuestNote('2027-01-02', '2026-12-30'),
  });
  assertEquals(approvalShown(runs, false).guest_note, null);
});
