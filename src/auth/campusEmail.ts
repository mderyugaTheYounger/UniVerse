export const CAMPUS_EMAIL_REQUIRED = 'You must sign in with a @charlotte.edu or @uncc.edu email address.';

export function isCampusEmail(email: unknown): boolean {
  if (typeof email !== 'string') return false;
  return /^[a-z0-9._%+-]+@(charlotte\.edu|uncc\.edu)$/.test(email.trim().toLowerCase());
}
