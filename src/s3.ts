import { S3Client, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';

/**
 * S3 helpers for UniVerse profile pictures. Server-side only (uses Node APIs
 * and AWS credentials); never import this from React code.
 *
 * Flow: the server issues a presigned POST, the browser uploads straight to
 * S3, S3 sends an ObjectCreated notification back to the server, and the
 * browser later reads the picture through a presigned GET. File bytes never
 * pass through our server.
 *
 * Required env vars: S3_BUCKET, S3_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
 * Optional (S3-compatible storage for local dev): S3_ENDPOINT, e.g. http://localhost:9000
 *
 * Configuration is read on first use, not at import time, so the server can
 * load `.env` after its imports and can still start without S3 configured.
 */

/** True when the S3 environment variables needed by this module are set. */
export function isS3Configured(): boolean {
  return Boolean(process.env.S3_BUCKET);
}

let cached: { client: S3Client; bucket: string } | undefined;

function config(): { client: S3Client; bucket: string } {
  if (!cached) {
    const bucket = process.env.S3_BUCKET;
    if (!bucket) {
      throw new Error('S3_BUCKET is not set');
    }
    cached = {
      bucket,
      client: new S3Client({
        region: process.env.S3_REGION ?? 'us-east-1',
        ...(process.env.S3_ENDPOINT
          ? { endpoint: process.env.S3_ENDPOINT, forcePathStyle: true }
          : {}),
      }),
    };
  }
  return cached;
}

/** Image types accepted for profile pictures. */
export const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Maximum upload size in bytes (5 MB). */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** How long presigned URLs stay valid, in seconds. */
export const PRESIGNED_URL_TTL_SECONDS = 300;

const PROFILE_PICTURE_PREFIX = 'profile-pictures/';

/** Picks a fresh object key for a user's profile picture. The client never chooses it. */
export function newProfilePictureKey(userId: number): string {
  return `${PROFILE_PICTURE_PREFIX}${userId}/${randomUUID()}`;
}

/** True if `key` is in the profile picture namespace. */
export function isProfilePictureKey(key: string): boolean {
  return key.startsWith(PROFILE_PICTURE_PREFIX);
}

/**
 * Creates a presigned POST so the browser can upload straight to S3.
 * S3 itself enforces the size limit and content type.
 */
export async function createUploadUrl(key: string, contentType: string) {
  const { client, bucket } = config();
  const { url, fields } = await createPresignedPost(client, {
    Bucket: bucket,
    Key: key,
    Fields: { 'Content-Type': contentType },
    Conditions: [
      ['content-length-range', 1, MAX_UPLOAD_BYTES],
      ['eq', '$Content-Type', contentType],
    ],
    Expires: PRESIGNED_URL_TTL_SECONDS,
  });

  return { url, fields };
}

/** Creates a short-lived presigned GET URL for displaying a stored picture. */
export function createDownloadUrl(key: string): Promise<string> {
  const { client, bucket } = config();
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), {
    expiresIn: PRESIGNED_URL_TTL_SECONDS,
  });
}

/** Returns true if an object exists at `key`. */
export async function objectExists(key: string): Promise<boolean> {
  const { client, bucket } = config();
  try {
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}

/** Deletes an object (use when a picture is replaced or the user is deleted). */
export async function deleteObject(key: string): Promise<void> {
  const { client, bucket } = config();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}
