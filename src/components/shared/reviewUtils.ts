/**
 * Shared review constants and helpers (STORY-20). Kept separate from
 * ReviewWidgets.jsx so that file only exports components (react-refresh).
 */

export const MAX_TITLE = 150;
export const MAX_COMMENT = 2000;

/** Formats an ISO date string to a readable short date. */
export function formatDate(iso?: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

/** Returns a user-facing message for an HTTP error response. */
export async function extractErrorMessage(
  res: Response,
  fallbackDuplicate = 'You have already reviewed this item. Edit your existing review instead.'
): Promise<string> {
  try {
    const body = await res.json();
    if (body?.error) return body.error;
  } catch {
    /* ignore parse errors */
  }
  if (res.status === 401) return 'Please sign in again to continue.';
  if (res.status === 403) return 'You are not authorized to do that.';
  if (res.status === 409) return fallbackDuplicate;
  if (res.status === 400) return 'Invalid input. Please check your entries.';
  return `Server error (${res.status}). Please try again.`;
}
