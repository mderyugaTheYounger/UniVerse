export const TERMS_VERSION = '2026-12-04';

export class TermsAcceptanceRequiredError extends Error {}

export function newAccountTermsAcceptance(acceptedVersion: unknown) {
  if (acceptedVersion !== TERMS_VERSION) {
    throw new TermsAcceptanceRequiredError('Agree to the Terms of Service to create your UniVerse account.');
  }
  return {
    terms_version: TERMS_VERSION,
    terms_accepted_at: new Date(),
  };
}
