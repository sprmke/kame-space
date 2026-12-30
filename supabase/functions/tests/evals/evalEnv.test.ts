import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { stub } from 'https://deno.land/std@0.224.0/testing/mock.ts';

import {
  DEFAULT_PUBLIC_GUEST_APP_ORIGIN,
  resolvePublicGuestAppOrigin,
} from '../../_shared/publicAppOrigin.ts';

Deno.test('offline eval setup ignores a localhost app address in supabase/.env.local', async () => {
  const origin = Deno.env.get('PUBLIC_GUEST_APP_ORIGIN');
  Deno.env.delete('PUBLIC_GUEST_APP_ORIGIN');
  const readFile = Deno.readTextFileSync;
  const localEnv = stub(Deno, 'readTextFileSync', (path: string | URL) =>
    String(path).endsWith('/.env.local')
      ? 'PUBLIC_GUEST_APP_ORIGIN=http://localhost:5173\n'
      : readFile(path)
  );
  try {
    await import('./evalEnv.ts');
    assertEquals(resolvePublicGuestAppOrigin(), DEFAULT_PUBLIC_GUEST_APP_ORIGIN);
  } finally {
    localEnv.restore();
    if (origin === undefined) Deno.env.delete('PUBLIC_GUEST_APP_ORIGIN');
    else Deno.env.set('PUBLIC_GUEST_APP_ORIGIN', origin);
  }
});
