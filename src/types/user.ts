/**
 * The signed-in user as the app holds it (from /api/auth/me or the Google
 * sign-in response). Older code paths use `id`; newer ones use `user_id`.
 */
export interface AppUser {
  user_id?: number;
  id?: number;
  email?: string;
  display_name?: string;
  fullName?: string;
  avatar_url?: string | null;
  /** 'google' for accounts created through Google sign-in. */
  auth_provider?: string;
}
