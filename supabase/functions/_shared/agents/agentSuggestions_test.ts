import '../testSupabaseEnv.ts';
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { type AgentSuggestionRow, serializeSuggestion } from './agentSuggestions.ts';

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
