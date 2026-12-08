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
        region: process.env.S3_REGION || 'us-east-1',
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

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/** Picks a fresh object key for a user's profile picture. The client never chooses it. */
export function newProfilePictureKey(userId: number, contentType: string): string {
  return `${PROFILE_PICTURE_PREFIX}${userId}/${randomUUID()}.${EXTENSIONS[contentType]}`;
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

/**
 * Creates a short-lived presigned GET URL for displaying a stored picture. The
 * response is always served inline, and as an image type for keys that name one.
 */
export function createDownloadUrl(key: string): Promise<string> {
  const { client, bucket } = config();
  const contentType = Object.keys(EXTENSIONS).find((type) => key.endsWith(`.${EXTENSIONS[type]}`));
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    ResponseContentDisposition: 'inline',
    ...(contentType ? { ResponseContentType: contentType } : {}),
  });
  return getSignedUrl(client, command, { expiresIn: PRESIGNED_URL_TTL_SECONDS });
}

/** True if the first bytes of a file are a JPEG, PNG or WebP signature. */
export function isImageHeader(bytes: Uint8Array): boolean {
  const head = Buffer.from(bytes);
  const startsWith = (signature: number[]) => signature.every((byte, i) => head[i] === byte);
  return (
    startsWith([0xff, 0xd8, 0xff]) ||
    startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ||
    (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP')
  );
}

/** True if S3 answered that the object does not exist. */
function isNotFound(err: unknown): boolean {
  const { name, $metadata } = err as { name?: string; $metadata?: { httpStatusCode?: number } };
  return name === 'NotFound' || $metadata?.httpStatusCode === 404;
}

/**
 * Checks what was actually uploaded at `key`: S3 only enforces the declared
 * content type, not the file's contents. Only "not found" counts as missing.
 * Any other S3 error (permissions, outage) throws, so it is never mistaken for
 * a missing or bad file.
 *
 * Note: S3 reports a missing object as 403, not 404, unless the credentials
 * also allow s3:ListBucket on the bucket.
 */
export async function inspectUpload(key: string): Promise<'missing' | 'invalid' | 'valid'> {
  const { client, bucket } = config();
  let size: number;
  try {
    const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    size = head.ContentLength ?? 0;
  } catch (err) {
    if (isNotFound(err)) return 'missing';
    throw err;
  }
  if (size < 1 || size > MAX_UPLOAD_BYTES) return 'invalid';

  const { Body } = await client.send(
    new GetObjectCommand({ Bucket: bucket, Key: key, Range: 'bytes=0-15' })
  );
  if (!Body) throw new Error(`Empty response reading ${key}`);
  return isImageHeader(await Body.transformToByteArray()) ? 'valid' : 'invalid';
}

/** Deletes an object (use when a picture is replaced or the user is deleted). */
export async function deleteObject(key: string): Promise<void> {
  const { client, bucket } = config();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}
