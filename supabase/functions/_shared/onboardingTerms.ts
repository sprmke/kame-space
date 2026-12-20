/**
 * Terms and right-to-rent acceptance recorded once per organization at onboarding.
 * Stored on `organizations.settings.termsAcceptance`; `update-organization` never writes it.
 */

export const TERMS_REQUIRED_MESSAGE =
  'Accept the Terms to finish. If you do not see the checkbox, refresh the page.';

const TERMS_VERSION_MAX_LENGTH = 40;

export type TermsAcceptance = {
  version: string;
  acceptedAt: string;
  acceptedBy: string;
};

/** The version the host saw (the policies' last-updated date), or null when not accepted. */
export function readAcceptedTermsVersion(body: Record<string, unknown>): string | null {
  if (body.termsAccepted !== true) return null;
  const version = typeof body.termsVersion === 'string' ? body.termsVersion.trim() : '';
  if (!version || version.length > TERMS_VERSION_MAX_LENGTH) return null;
  return version;
}

export function buildTermsAcceptance(
  version: string,
  userId: string,
  now: Date = new Date()
): TermsAcceptance {
  return { version, acceptedAt: now.toISOString(), acceptedBy: userId };
}
