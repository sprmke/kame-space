import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  buildRecallScope,
  MEMORY_CONTENT_MAX,
  memoryQueryText,
  normalizeMemoryContent,
} from './agentMemory.ts';

Deno.test('buildRecallScope: event scopes only, no guest scope without a property', () => {
  assertEquals(
    buildRecallScope({ organizationId: 'org', propertyId: 'p1', conversationId: 'c1' }),
    { organizationId: 'org', propertyIds: ['p1'], conversationId: 'c1' }
  );
  assertEquals(
    buildRecallScope({ organizationId: 'org', propertyId: null, conversationId: 'c1' }),
    {
      organizationId: 'org',
      propertyIds: [],
      conversationId: null,
    }
  );
  assertEquals(buildRecallScope({ organizationId: 'org', propertyId: 'p1' }).conversationId, null);
});

Deno.test('memoryQueryText: drops filler and short words, keeps distinct terms', () => {
  assertEquals(
    memoryQueryText(['Plumbing', 'Fix the leaking faucet in the CR', null]),
    'plumbing fix leaking faucet'
  );
  assertEquals(memoryQueryText(['Tumutulo ang gripo sa CR po', 'gripo']), 'tumutulo gripo');
  assertEquals(memoryQueryText(['', undefined]), '');
});

Deno.test('normalizeMemoryContent: trims, single-spaces, enforces length', () => {
  assertEquals(normalizeMemoryContent('  Plumber is\n Mang   Jun '), 'Plumber is Mang Jun');
  assertEquals(normalizeMemoryContent('ok'), null);
  assertEquals(normalizeMemoryContent('x'.repeat(MEMORY_CONTENT_MAX + 1)), null);
  assertEquals(normalizeMemoryContent(42), null);
});
