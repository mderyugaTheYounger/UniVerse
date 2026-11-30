import { Router, type Request, type RequestHandler, type Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import type { Kysely } from 'kysely';
import {
  beginProfilePictureUpload,
  getProfilePictureState,
  markProfilePictureUploaded,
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
  objectExists,
} from '../src/s3.ts';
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
}

function authenticatedUserId(req: Request): number | undefined {
  const id = (req as Request & { user?: { userId?: unknown } }).user?.userId;
  return typeof id === 'number' ? id : undefined;
}

function bearerTokenMatches(header: string | undefined, secret: string): boolean {
  if (!header?.startsWith('Bearer ')) {
    return false;
  }
  const given = Buffer.from(header.slice('Bearer '.length));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function notConfigured(res: Response) {
  return res.status(503).json({ error: 'Profile pictures are not configured on this server.' });
}

/**
 * Fallback for when the S3 notification hasn't arrived (it never does in
 * local dev, where S3 can't reach localhost): if a picture is UPLOADING,
 * ask S3 whether the object exists and, if so, mark it UPLOADED. Only the
 * server's own check counts; the client's word is never trusted. Safe to
 * run alongside the webhook, since marking is idempotent.
 */
async function confirmIfUploaded(
  db: Kysely<UserDatabase>,
  state: ProfilePictureState
): Promise<ProfilePictureState> {
  if (state.upload_status !== 'UPLOADING' || !state.s3_object_key) {
    return state;
  }
  if (!(await objectExists(state.s3_object_key))) {
    return state;
  }
  const marked = await markProfilePictureUploaded(db, state.s3_object_key);
  return marked ? { ...state, upload_status: 'UPLOADED' } : state;
}

export function createS3Router({ db, authenticate, webhookSecret }: S3RouterOptions): Router {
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

    // Save the new key (status UPLOADING) before handing out the URL, so the
    // S3 notification can always find its owner.
    const key = newProfilePictureKey(userId);
    const begun = await beginProfilePictureUpload(db, userId, key);
    if (!begun) {
      return res.status(404).json({ error: 'User not found.' });
    }

    // The replaced picture is no longer referenced; remove it from S3.
    if (begun.previousKey) {
      await deleteObject(begun.previousKey).catch((err) =>
        console.warn(`Could not delete replaced picture ${begun.previousKey}:`, err)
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
   * S3 itself before marking the picture UPLOADED.
   *
   * 200: { status }   'UPLOADED' once S3 has the object; otherwise the
   *                   current status ('UPLOADING' if the file isn't there)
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
    const confirmed = await confirmIfUploaded(db, state);
    return res.json({ status: confirmed.upload_status });
  });

  /**
   * Request a presigned GET for a user's profile picture. `:id` is a user
   * id or "me". Any logged-in user may view any user's picture. A picture
   * still UPLOADING is checked against S3 first (see confirmIfUploaded).
   *
   * 200: { url, expiresIn }   picture is UPLOADED
   * 404: user missing
   * 409: { status }           no confirmed picture yet (PENDING / UPLOADING)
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

    const found = await getProfilePictureState(db, userId);
    if (!found) {
      return res.status(404).json({ error: 'User not found.' });
    }
    const state = await confirmIfUploaded(db, found);
    if (state.upload_status !== 'UPLOADED' || !state.s3_object_key) {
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
