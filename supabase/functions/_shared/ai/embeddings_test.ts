import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { EMBEDDING_DIMENSIONS, normalizeVector, parseEmbedding, toPgVector } from './embeddings.ts';

Deno.test('parseEmbedding: accepts 768 finite numbers and returns a unit vector', () => {
  const values = new Array(EMBEDDING_DIMENSIONS)
    .fill(0)
    .map((_, i) => (i === 0 ? 3 : i === 1 ? 4 : 0));
  const vector = parseEmbedding({ embedding: { values } });
  assert(vector);
  assertEquals(vector.slice(0, 2), [0.6, 0.8]);
});

Deno.test('parseEmbedding: rejects a wrong size or a bad value', () => {
  assertEquals(parseEmbedding({ embedding: { values: [1, 2, 3] } }), null);
  assertEquals(parseEmbedding({}), null);
  const bad = new Array(EMBEDDING_DIMENSIONS).fill(0.1);
  bad[5] = Number.NaN;
  assertEquals(parseEmbedding({ embedding: { values: bad } }), null);
});

Deno.test('normalizeVector and toPgVector', () => {
  assertEquals(normalizeVector([0, 0]), [0, 0]);
  assertEquals(toPgVector([0.5, -1]), '[0.5,-1]');
  assertEquals(toPgVector(null), null);
});
