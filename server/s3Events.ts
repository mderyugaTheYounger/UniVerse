import type { Kysely } from 'kysely';
import { markProfilePictureUploaded, type UserDatabase } from '../src/database/userDB.ts';
import { deleteObject, isProfilePictureKey } from '../src/s3.ts';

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
  ignored: number;
}

/** S3 URL-encodes object keys in notifications (spaces become '+'). */
function decodeKey(rawKey: string): string {
  return decodeURIComponent(rawKey.replace(/\+/g, ' '));
}

export async function handleS3Event(
  db: Kysely<UserDatabase>,
  event: S3EventNotification
): Promise<S3EventResult> {
  const result: S3EventResult = { confirmed: [], orphaned: [], ignored: 0 };

  // Events without Records (e.g. AWS's s3:TestEvent) are ignored.
  for (const record of event.Records ?? []) {
    const rawKey = record.s3?.object?.key;
    // AWS sends "ObjectCreated:Post"; MinIO-style servers send "s3:ObjectCreated:Post".
    if (!rawKey || !record.eventName?.includes('ObjectCreated')) {
      result.ignored++;
      continue;
    }

    const key = decodeKey(rawKey);
    if (!isProfilePictureKey(key)) {
      result.ignored++;
      continue;
    }

    const owner = await markProfilePictureUploaded(db, key);
    if (owner) {
      result.confirmed.push(key);
    } else {
      // No user currently points at this key: the picture was replaced
      // before this upload landed. Delete it so it doesn't linger in S3.
      await deleteObject(key);
      result.orphaned.push(key);
    }
  }

  return result;
}
