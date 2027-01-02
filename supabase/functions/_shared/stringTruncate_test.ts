import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { truncateUtf16Safe } from './stringTruncate.ts';

Deno.test('truncateUtf16Safe: short strings pass through', () => {
  assertEquals(truncateUtf16Safe('hello', 500), 'hello');
  assertEquals(truncateUtf16Safe('', 10), '');
});

Deno.test('truncateUtf16Safe: does not leave a lone high surrogate', () => {
  // Mathematical Bold "K" is one code point, two UTF-16 units.
  const boldK = '\uD835\uDDDE'; // 𝗞
  const input = 'ab' + boldK + 'cd';
  // Cut after the high surrogate of boldK (index 3 in UTF-16).
  const cut = truncateUtf16Safe(input, 3);
  assertEquals(cut, 'ab');
  assertEquals(cut.length, 2);
  // JSON round-trip must stay valid for PostgREST.
  assertEquals(JSON.parse(JSON.stringify({ t: cut })).t, 'ab');
});

Deno.test('truncateUtf16Safe: keeps a complete astral character when it fits', () => {
  const boldK = '\uD835\uDDDE';
  const input = 'a' + boldK + 'b';
  assertEquals(truncateUtf16Safe(input, 3), 'a' + boldK);
});
