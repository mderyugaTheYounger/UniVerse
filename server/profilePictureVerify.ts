import type { Kysely } from 'kysely';
import {
  discardProfilePictureKey,
  findProfilePictureOwner,
  markProfilePictureUploaded,
  type UserDatabase,
} from '../src/database/userDB.ts';
import { deleteObject, inspectUpload } from '../src/s3.ts';

export type VerifyResult = 'confirmed' | 'rejected' | 'missing' | 'orphaned';

async function deleteQuietly(key: string): Promise<void> {
  await deleteObject(key).catch((err) => console.warn(`Could not delete picture ${key}:`, err));
}

/**
 * Checks the object at `key` and updates its owner to match. Used by both the
 * S3 notification and the client's confirm fallback, and safe to run twice.
 *
 *   confirmed  a real image: it is now the user's picture, the old one deleted
 *   rejected   not an image or too large: deleted, previous picture kept
 *   missing    nothing uploaded (yet)
 *   orphaned   no user refers to this key any more: deleted
 */
export async function verifyUpload(db: Kysely<UserDatabase>, key: string): Promise<VerifyResult> {
  if (!(await findProfilePictureOwner(db, key))) {
    await deleteQuietly(key);
    return 'orphaned';
  }

  const inspection = await inspectUpload(key);
  if (inspection === 'missing') return 'missing';
  if (inspection === 'invalid') {
    await discardProfilePictureKey(db, key);
    await deleteQuietly(key);
    return 'rejected';
  }

  const marked = await markProfilePictureUploaded(db, key);
  if (!marked) {
    await deleteQuietly(key); // superseded while it was being checked
    return 'orphaned';
  }
  // The old picture is deleted only now that its replacement is confirmed.
  if (marked.replacedKey) await deleteQuietly(marked.replacedKey);
  return 'confirmed';
}
