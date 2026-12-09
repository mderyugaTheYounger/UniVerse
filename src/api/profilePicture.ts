/**
 * Browser-side helpers for profile pictures.
 *
 * Pictures never pass through our server: the server hands back a presigned
 * POST, the browser uploads the file straight to S3, and S3 tells the server
 * when the upload landed. To show a picture, ask the server for a short-lived
 * presigned GET URL. All calls send the HttpOnly session cookie.
 */

import { apiJson } from './http.ts';

export type PresignedPost = { url: string; fields: Record<string, string> };
export type PictureStatus = string;

type PictureFile = Pick<File, 'type' | 'size'>;

export const ALLOWED_PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_PICTURE_BYTES = 5 * 1024 * 1024;

async function request(path: string, options: RequestInit = {}) {
  return apiJson(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    },
  });
}

/** Throws if `file` is not an acceptable profile picture. */
export function validatePicture(file: PictureFile): void {
  if (!ALLOWED_PICTURE_TYPES.includes(file.type)) {
    throw new Error('Profile picture must be a JPEG, PNG, or WebP image.');
  }
  if (file.size > MAX_PICTURE_BYTES) {
    throw new Error('Profile picture must be 5 MB or smaller.');
  }
}

/**
 * Uploads `file` directly to S3 with a presigned POST from the server.
 * The signed fields must come first; S3 requires `file` to be the last field.
 */
export async function uploadToPresignedPost(
  { url, fields }: PresignedPost,
  file: Blob,
): Promise<void> {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    form.append(name, value);
  }
  form.append('file', file);

  const res = await fetch(url, { method: 'POST', body: form });
  if (!res.ok) {
    throw new Error(`Upload to storage failed (${res.status})`);
  }
}

/**
 * Sets (or replaces) the logged-in user's profile picture: asks the server
 * for a presigned POST, uploads `file` straight to S3, then asks the server
 * to confirm (it checks S3 itself). Also use it to retry an upload that
 * failed or expired.
 * Returns the upload status: 'UPLOADED' when the picture is ready to show.
 */
export async function uploadProfilePicture(file: File): Promise<PictureStatus> {
  validatePicture(file);
  const upload = await request('/api/users/me/profile-picture', {
    method: 'POST',
    body: JSON.stringify({ contentType: file.type }),
  });
  await uploadToPresignedPost(upload, file);
  const { status } = await request('/api/users/me/profile-picture/confirm', {
    method: 'POST',
    body: JSON.stringify({ key: upload.key }),
  });
  return status;
}

/**
 * Removes the logged-in user's uploaded picture, so their Google avatar is
 * shown again. The uploaded file is deleted.
 */
export async function resetProfilePicture(): Promise<void> {
  await request('/api/users/me/profile-picture', { method: 'DELETE' });
}

/**
 * Returns a short-lived URL for a user's profile picture (default: the
 * logged-in user's), or null if they have no confirmed picture yet. The URL
 * expires after a few minutes, so fetch a fresh one rather than storing it.
 */
export async function getProfilePictureUrl(
  userId: string | number = 'me',
): Promise<string | null> {
  try {
    const { url } = await request(`/api/users/${userId}/profile-picture`);
    return url;
  } catch (err) {
    if ((err as { status?: number }).status === 409) {
      return null;
    }
    throw err;
  }
}
