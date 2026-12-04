export const CAMPUS_EMAIL_REQUIRED = 'You must sign in with a @charlotte.edu or @uncc.edu email address.';

export function isCampusEmail(email) {
  if (typeof email !== 'string') return false;
  const normalized = email.toLowerCase().trim();
  return normalized.endsWith('@charlotte.edu') || normalized.endsWith('@uncc.edu');
}
