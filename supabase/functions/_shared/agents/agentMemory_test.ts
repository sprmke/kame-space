import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  buildRecallScope,
  canReadMemory,
  MEMORY_CONTENT_MAX,
  memoryQueryText,
  normalizeMemoryContent,
} from './agentMemory.ts';

Deno.test('buildRecallScope: only the event organization, property and conversation', () => {
  assertEquals(
    buildRecallScope({ organizationId: 'org', propertyId: 'p1', conversationId: 'c1' }),
    { organizationId: 'org', propertyIds: ['p1'], conversationId: 'c1' }
  );
  assertEquals(
    buildRecallScope({ organizationId: 'org', propertyId: 'p1', conversationId: null })
      .conversationId,
    null
  );
});

Deno.test('canReadMemory: guest notes need the inbox, property notes the listing', () => {
  const base = {
    id: 'm1',
    organization_id: 'org',
    kind: 'fact' as const,
    content: 'note',
    status: 'active' as const,
    created_by: null,
    updated_by: null,
    created_at: '',
    updated_at: '',
  };
  const guest = {
    ...base,
    scope_type: 'guest' as const,
    property_id: 'p1',
    conversation_id: 'c1',
  };
  const property = {
    ...base,
    scope_type: 'property' as const,
    property_id: 'p2',
    conversation_id: null,
  };
  const org = {
    ...base,
    scope_type: 'organization' as const,
    property_id: null,
    conversation_id: null,
  };
  const access = (guest: string[], listings: string[]) => ({
    guestPropertyIds: new Set(guest),
    propertyIds: new Set(listings),
  });
  assertEquals(canReadMemory(guest, access(['p1'], [])), true);
  assertEquals(canReadMemory(guest, access(['p2'], ['p1'])), false);
  assertEquals(canReadMemory(property, access([], ['p2'])), true);
  assertEquals(canReadMemory(property, access(['p2'], ['p1'])), false);
  assertEquals(canReadMemory(org, access([], [])), true);
});

Deno.test('memoryQueryText: drops filler and short words, keeps distinct terms', () => {
  assertEquals(
    memoryQueryText('Plumbing Fix the leaking faucet in the CR'),
    'plumbing fix leaking faucet'
  );
  assertEquals(memoryQueryText('Tumutulo ang gripo sa CR po gripo'), 'tumutulo gripo');
  assertEquals(memoryQueryText(''), '');
});

Deno.test('normalizeMemoryContent: trims, single-spaces, enforces length', () => {
  assertEquals(normalizeMemoryContent('  Plumber is\n Mang   Jun '), 'Plumber is Mang Jun');
  assertEquals(normalizeMemoryContent('ok'), null);
  assertEquals(normalizeMemoryContent('x'.repeat(MEMORY_CONTENT_MAX + 1)), null);
  assertEquals(normalizeMemoryContent('🔧A'), null);
  assertEquals(normalizeMemoryContent('🔧AB'), '🔧AB');
  assertEquals(
    normalizeMemoryContent('🔧'.repeat(MEMORY_CONTENT_MAX)),
    '🔧'.repeat(MEMORY_CONTENT_MAX)
  );
  assertEquals(normalizeMemoryContent('🔧'.repeat(MEMORY_CONTENT_MAX + 1)), null);
});
