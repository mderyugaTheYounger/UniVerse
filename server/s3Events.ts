import type { Kysely } from 'kysely';
import type { UserDatabase } from '../src/database/userDB.ts';
import { isProfilePictureKey } from '../src/s3.ts';
import { verifyUpload } from './profilePictureVerify.ts';

/**
 * S3 event notifications ("CDC" in the architecture diagram).
 *
 * When the browser finishes its presigned POST, S3 emits an ObjectCreated
 * event. This module turns those events into database updates
 * (UPLOADING -> UPLOADED). It is transport-agnostic: the same
 * `handleS3Event` can be called from the HTTP webhook (local S3-compatible
 * storage), an SQS poller, or an AWS Lambda handler.
 */

/** The subset of the S3 event notification format we rely on. */
export interface S3EventNotification {
  Records?: Array<{
    eventName?: string;
    s3?: {
      bucket?: { name?: string };
      object?: { key?: string; size?: number };
    };
  }>;
}

export interface S3EventResult {
  confirmed: string[];
  orphaned: string[];
  rejected: string[];
  ignored: number;
}

/**
 * S3 URL-encodes object keys in notifications (spaces become '+').
 * Returns null for a malformed encoding.
 */
function decodeKey(rawKey: string): string | null {
  try {
    return decodeURIComponent(rawKey.replace(/\+/g, ' '));
  } catch {
    return null;
  }
}

export async function handleS3Event(
  db: Kysely<UserDatabase>,
  event: S3EventNotification,
  verify = verifyUpload
): Promise<S3EventResult> {
  const result: S3EventResult = { confirmed: [], orphaned: [], rejected: [], ignored: 0 };

  // Events without Records (e.g. AWS's s3:TestEvent) are ignored.
  for (const record of event.Records ?? []) {
    const rawKey = record.s3?.object?.key;
    // AWS sends "ObjectCreated:Post"; MinIO-style servers send "s3:ObjectCreated:Post".
    if (!rawKey || !record.eventName?.includes('ObjectCreated')) {
      result.ignored++;
      continue;
    }

    // Only events from our own bucket count
    const key = record.s3?.bucket?.name === process.env.S3_BUCKET ? decodeKey(rawKey) : null;
    if (!key || !isProfilePictureKey(key)) {
      result.ignored++;
      continue;
    }

    const outcome = await verify(db, key);
    if (outcome === 'missing') {
      result.ignored++;
    } else {
      result[outcome].push(key);
    }
  }

  return result;
}
