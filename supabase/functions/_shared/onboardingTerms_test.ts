import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { buildTermsAcceptance, readAcceptedTermsVersion } from './onboardingTerms.ts';

Deno.test('readAcceptedTermsVersion: needs an explicit true and a version', () => {
  assertEquals(readAcceptedTermsVersion({}), null);
  assertEquals(readAcceptedTermsVersion({ termsAccepted: 'true', termsVersion: 'x' }), null);
  assertEquals(readAcceptedTermsVersion({ termsAccepted: true }), null);
  assertEquals(readAcceptedTermsVersion({ termsAccepted: true, termsVersion: '   ' }), null);
  assertEquals(
    readAcceptedTermsVersion({ termsAccepted: true, termsVersion: 'x'.repeat(41) }),
    null
  );
  assertEquals(
    readAcceptedTermsVersion({ termsAccepted: true, termsVersion: ' 9 November 2026 ' }),
    '9 November 2026'
  );
});

Deno.test('buildTermsAcceptance: records version, time and user', () => {
  assertEquals(
    buildTermsAcceptance('9 November 2026', 'user-1', new Date('2026-12-21T00:00:00Z')),
    {
      version: '9 November 2026',
      acceptedAt: '2026-12-21T00:00:00.000Z',
      acceptedBy: 'user-1',
    }
  );
});
