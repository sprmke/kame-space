import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { stub } from 'https://deno.land/std@0.224.0/testing/mock.ts';

import {
  DEFAULT_PUBLIC_GUEST_APP_ORIGIN,
  resolvePublicGuestAppOrigin,
} from '../../_shared/publicAppOrigin.ts';

Deno.test('offline eval setup ignores a localhost app address in supabase/.env.local', async () => {
  const env = new Map<string, string>();
  const stubs = [
    stub(Deno.env, 'get', (key: string) => env.get(key)),
    stub(Deno.env, 'set', (key: string, value: string) => void env.set(key, value)),
    stub(Deno, 'readTextFileSync', () => 'PUBLIC_GUEST_APP_ORIGIN=http://localhost:5173\n'),
  ];
  try {
    await import('./evalEnv.ts');
    assertEquals(resolvePublicGuestAppOrigin(), DEFAULT_PUBLIC_GUEST_APP_ORIGIN);
  } finally {
    for (const s of stubs) s.restore();
  }
});
