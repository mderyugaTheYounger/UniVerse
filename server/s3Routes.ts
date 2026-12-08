import { Router, type Request, type RequestHandler, type Response } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Kysely } from 'kysely';
import {
  beginProfilePictureUpload,
  clearProfilePicture,
  getProfilePictureState,
  type ProfilePictureState,
  type UserDatabase,
} from '../src/database/userDB.ts';
import {
  ALLOWED_TYPES,
  MAX_UPLOAD_BYTES,
  PRESIGNED_URL_TTL_SECONDS,
  createDownloadUrl,
  createUploadUrl,
  deleteObject,
  isS3Configured,
  newProfilePictureKey,
} from '../src/s3.ts';
import { verifyUpload } from './profilePictureVerify.ts';
import { handleS3Event } from './s3Events.ts';

/**
 * Profile picture routes (see the upload diagram in the README):
 *
 *   POST /api/users/me/profile-picture   -> presigned POST (client uploads to S3)
 *   POST /webhooks/s3                    <- S3 ObjectCreated notification
 *   POST /api/users/me/profile-picture/confirm
 *                                        <- client says "done"; server checks S3
 *                                           (fallback when notifications can't
 *                                           reach the server, e.g. local dev)
 *   GET  /api/users/:id/profile-picture  -> presigned GET (client displays it)
 *   DELETE /api/users/me/profile-picture -> back to the Google avatar
 *
 * An upload only replaces the current picture once the server has checked that
 * the uploaded file really is an image (see ./profilePictureVerify.ts).
 *
 * The /api routes require a logged-in user (`authenticate` is the server's
 * JWT middleware, which sets `req.user.userId`). The webhook is not user
 * facing: it is protected by a shared secret instead.
 */
export interface S3RouterOptions {
  db: Kysely<UserDatabase>;
  /** Express middleware that rejects unauthenticated requests and sets `req.user` */
  authenticate: RequestHandler;
  /** Shared secret S3 notifications send as `Authorization: Bearer <secret>` */
  webhookSecret: string | undefined;
  /** Whether other signed-in users may see this user's picture */
  isSeekingRoommate: (userId: number) => Promise<boolean>;
  /** Deletes an object from S3 (tests pass a fake) */
  deletePicture?: (key: string) => Promise<void>;
}

function authenticatedUserId(req: Request): number | undefined {
  const id = (req as Request & { user?: { userId?: unknown } }).user?.userId;
  return typeof id === 'number' ? id : undefined;
}

function bearerTokenMatches(header: string | undefined, secret: string): boolean {
  if (!header?.startsWith('Bearer ')) {
    return false;
  }
  // Comparing digests keeps the comparison constant-time without revealing the length
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(header.slice('Bearer '.length)), digest(secret));
}

function notConfigured(res: Response) {
  return res.status(503).json({ error: 'Profile pictures are not configured on this server.' });
}

/**
 * Fallback for when the S3 notification hasn't arrived (it never does in
 * local dev, where S3 can't reach localhost): if an upload is pending, check
 * it against S3 now. Only the server's own check counts; the client's word is
 * never trusted. Returns the state after that check.
 */
async function confirmPending(
  db: Kysely<UserDatabase>,
  state: ProfilePictureState
): Promise<{ state: ProfilePictureState; rejected: boolean }> {
  if (!state.pending_s3_object_key) {
    return { state, rejected: false };
  }
  const outcome = await verifyUpload(db, state.pending_s3_object_key);
  if (outcome === 'missing') {
    return { state, rejected: false };
  }
  const updated = await getProfilePictureState(db, state.user_id);
  return { state: updated ?? state, rejected: outcome === 'rejected' };
}

export function createS3Router({
  db,
  authenticate,
  webhookSecret,
  isSeekingRoommate,
  deletePicture = deleteObject,
}: S3RouterOptions): Router {
  const router = Router();

  /**
   * Request a presigned POST for the logged-in user's profile picture, to
   * set it for the first time, replace it, or retry an expired upload.
   *
   * Body: { contentType }
   * 200:  { key, url, fields, maxBytes, expiresIn }
   */
  router.post('/api/users/me/profile-picture', authenticate, async (req, res) => {
    if (!isS3Configured()) {
      return notConfigured(res);
    }
    const userId = authenticatedUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'Not authenticated.' });
    }

    const contentType: unknown = req.body?.contentType;
    if (typeof contentType !== 'string' || !ALLOWED_TYPES.includes(contentType)) {
      return res
        .status(400)
        .json({ error: `contentType must be one of: ${ALLOWED_TYPES.join(', ')}.` });
    }

    // Save the new key as pending before handing out the URL, so the S3
    // notification can always find its owner. The current picture stays.
    const key = newProfilePictureKey(userId, contentType);
    const begun = await beginProfilePictureUpload(db, userId, key);
    if (!begun) {
      return res.status(404).json({ error: 'User not found.' });
    }

    // An earlier upload that never finished is no longer referenced.
    if (begun.abandonedKey) {
      await deletePicture(begun.abandonedKey).catch((err) =>
        console.warn(`Could not delete abandoned upload ${begun.abandonedKey}:`, err)
      );
    }

    const { url, fields } = await createUploadUrl(key, contentType);
    return res.json({
      key,
      url,
      fields,
      maxBytes: MAX_UPLOAD_BYTES,
      expiresIn: PRESIGNED_URL_TTL_SECONDS,
    });
  });

  /**
   * Called by the browser after its upload to S3 finishes. The server checks
   * the file in S3 itself before it becomes the picture.
   *
   * Body: { key? }    the key returned with the presigned POST
   * 200:  { status }  'UPLOADED' once verified; otherwise the current status
   *                   ('UPLOADING' if the file isn't there)
   * 422:              the file was not a valid image and was deleted
   */
  router.post('/api/users/me/profile-picture/confirm', authenticate, async (req, res) => {
    if (!isS3Configured()) {
      return notConfigured(res);
    }
    const userId = authenticatedUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'Not authenticated.' });
    }
    const state = await getProfilePictureState(db, userId);
    if (!state) {
      return res.status(404).json({ error: 'User not found.' });
    }
    const checked = await confirmPending(db, state);

    // The client names the upload it means. If that key is neither the picture
    // nor still pending, it was rejected (perhaps already, by the notification).
    const key: unknown = req.body?.key;
    const dropped =
      typeof key === 'string' &&
      key !== checked.state.s3_object_key &&
      key !== checked.state.pending_s3_object_key;
    if (checked.rejected || dropped) {
      return res.status(422).json({ error: 'That file is not a valid JPEG, PNG or WebP image.' });
    }
    return res.json({ status: checked.state.upload_status });
  });

  /**
   * Removes the logged-in user's uploaded picture (and any upload still in
   * progress), so their Google avatar is shown again. Safe to repeat.
   *
   * 200: { status: 'PENDING' }
   */
  router.delete('/api/users/me/profile-picture', authenticate, async (req, res) => {
    if (!isS3Configured()) {
      return notConfigured(res);
    }
    const userId = authenticatedUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'Not authenticated.' });
    }

    const cleared = await clearProfilePicture(db, userId);
    if (!cleared) {
      return res.status(404).json({ error: 'User not found.' });
    }

    // The database no longer points at these files, so the reset already
    // holds; a file S3 fails to delete is only left behind, never shown.
    await Promise.all(
      cleared.removedKeys.map((key) =>
        deletePicture(key).catch((err) => console.warn(`Could not delete picture ${key}:`, err))
      )
    );
    return res.json({ status: 'PENDING' });
  });

  /**
   * Request a presigned GET for a user's profile picture. `:id` is a user
   * id or "me". Users see their own picture, and the pictures of people who
   * are looking for roommates. Asking for your own checks any pending upload
   * first (see confirmPending).
   *
   * 200: { url, expiresIn }   the latest verified picture
   * 404: user missing, or not visible to the caller
   * 409: { status }           no verified picture yet (PENDING / UPLOADING)
   */
  router.get('/api/users/:id/profile-picture', authenticate, async (req, res) => {
    if (!isS3Configured()) {
      return notConfigured(res);
    }
    const userId =
      req.params.id === 'me' ? authenticatedUserId(req) : Number(req.params.id);
    if (!userId || !Number.isInteger(userId) || userId < 1) {
      return res.status(400).json({ error: 'Invalid user id.' });
    }

    // Others may only see people who are looking for roommates. Everyone else
    // gets the same answer as a missing user, so ids can't be probed.
    const isSelf = userId === authenticatedUserId(req);
    if (!isSelf && !(await isSeekingRoommate(userId))) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const found = await getProfilePictureState(db, userId);
    if (!found) {
      return res.status(404).json({ error: 'User not found.' });
    }
    let state = found;
    if (isSelf) {
      // If S3 can't be checked right now, still show the picture we already have
      try {
        state = (await confirmPending(db, found)).state;
      } catch (err) {
        console.warn(`Could not check the pending upload for user ${userId}:`, err);
      }
    }
    // s3_object_key is always a verified picture, even while a new one uploads
    if (!state.s3_object_key) {
      return res
        .status(409)
        .json({ error: 'No profile picture uploaded yet.', status: state.upload_status });
    }

    const url = await createDownloadUrl(state.s3_object_key);
    return res.json({ url, expiresIn: PRESIGNED_URL_TTL_SECONDS });
  });

  /**
   * S3 event notifications (ObjectCreated) -> mark uploads as UPLOADED.
   * Disabled (404) unless S3_WEBHOOK_SECRET is set.
   */
  router.post('/webhooks/s3', async (req, res) => {
    if (!webhookSecret) {
      return res.status(404).json({ error: 'Not found.' });
    }
    if (!bearerTokenMatches(req.get('authorization'), webhookSecret)) {
      return res.status(401).json({ error: 'Unauthorized.' });
    }
    if (!isS3Configured()) {
      return notConfigured(res);
    }
    const result = await handleS3Event(db, req.body ?? {});
    return res.json(result);
  });

  return router;
}
