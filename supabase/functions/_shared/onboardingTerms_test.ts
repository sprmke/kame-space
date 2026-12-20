import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  buildOnboardingOrgSettings,
  buildTermsAcceptance,
  hostAcceptedTerms,
  TERMS_VERSION,
} from './onboardingTerms.ts';

Deno.test('hostAcceptedTerms: needs an explicit true', () => {
  assertEquals(hostAcceptedTerms({}), false);
  assertEquals(hostAcceptedTerms({ termsAccepted: 'true' }), false);
  assertEquals(hostAcceptedTerms({ termsAccepted: true }), true);
});

Deno.test('buildTermsAcceptance: records the server version, time and user', () => {
  assertEquals(buildTermsAcceptance('user-1', new Date('2026-12-21T00:00:00Z')), {
    version: TERMS_VERSION,
    acceptedAt: '2026-12-21T00:00:00.000Z',
    acceptedBy: 'user-1',
  });
});

Deno.test('buildOnboardingOrgSettings: keeps existing keys and adds contact and terms', () => {
  const terms = buildTermsAcceptance('user-1', new Date('2026-12-21T00:00:00Z'));
  assertEquals(
    buildOnboardingOrgSettings(
      { brandColor: '#000000', contactName: 'Old' },
      {
        contactName: 'Test Host',
        contactRole: 'property_owner',
        contactPhone: '09171234567',
        termsAcceptance: terms,
      }
    ),
    {
      brandColor: '#000000',
      contactName: 'Test Host',
      contactRole: 'property_owner',
      contactPhone: '09171234567',
      termsAcceptance: terms,
    }
  );
});

Deno.test('buildOnboardingOrgSettings: no terms key when not accepted', () => {
  const settings = buildOnboardingOrgSettings(
    {},
    {
      contactName: 'Test Host',
      contactRole: 'property_owner',
      contactPhone: '09171234567',
      termsAcceptance: null,
    }
  );
  assertEquals('termsAcceptance' in settings, false);
});
