/**
 * Terms and right-to-rent acceptance recorded once per organization at onboarding.
 * Stored on `organizations.settings.termsAcceptance`; `update-organization` never writes it.
 */

/** Server copy of `LEGAL_LAST_UPDATED` (`ui/src/lib/legal/legalMeta.ts`); a parity test keeps them equal. */
export const TERMS_VERSION = '9 November 2026';

export type TermsAcceptance = {
  version: string;
  acceptedAt: string;
  acceptedBy: string;
};

export function hostAcceptedTerms(body: Record<string, unknown>): boolean {
  return body.termsAccepted === true;
}

export function buildTermsAcceptance(userId: string, now: Date = new Date()): TermsAcceptance {
  return { version: TERMS_VERSION, acceptedAt: now.toISOString(), acceptedBy: userId };
}

/** Org settings after onboarding: keeps existing keys, adds contact and (when accepted) terms. */
export function buildOnboardingOrgSettings(
  current: Record<string, unknown>,
  input: {
    contactName: string;
    contactRole: string;
    contactPhone: string;
    termsAcceptance: TermsAcceptance | null;
  }
): Record<string, unknown> {
  return {
    ...current,
    contactName: input.contactName,
    contactRole: input.contactRole,
    contactPhone: input.contactPhone,
    ...(input.termsAcceptance ? { termsAcceptance: input.termsAcceptance } : {}),
  };
}
