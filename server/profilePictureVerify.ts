import type { Kysely } from 'kysely';
import {
  discardProfilePictureKey,
  findProfilePictureOwner,
  markProfilePictureUploaded,
  type UserDatabase,
} from '../src/database/userDB.ts';
import { deleteObject, inspectUpload } from '../src/s3.ts';

export type VerifyResult = 'confirmed' | 'rejected' | 'missing' | 'orphaned';

/**
 * Checks the object at `key` and updates its owner to match. Used by both the
 * S3 notification and the client's confirm fallback, and safe to run twice.
 *
 *   confirmed  a real image: it is now the user's picture, the old one deleted
 *   rejected   not an image or too large: deleted, previous picture kept
 *   missing    nothing uploaded (yet)
 *   orphaned   no user refers to this key any more: deleted
 */
export async function verifyUpload(
  db: Kysely<UserDatabase>,
  key: string,
  operations = { findProfilePictureOwner, inspectUpload, discardProfilePictureKey, markProfilePictureUploaded, deleteObject }
): Promise<VerifyResult> {
  const deleteQuietly = async (objectKey: string) =>
    operations.deleteObject(objectKey).catch((err) => console.warn(`Could not delete picture ${objectKey}:`, err));

  if (!(await operations.findProfilePictureOwner(db, key))) {
    await deleteQuietly(key);
    return 'orphaned';
  }

  const inspection = await operations.inspectUpload(key);
  if (inspection === 'missing') return 'missing';
  if (inspection === 'invalid') {
    await operations.discardProfilePictureKey(db, key);
    await deleteQuietly(key);
    return 'rejected';
  }

  const marked = await operations.markProfilePictureUploaded(db, key);
  if (!marked) {
    await deleteQuietly(key); // superseded while it was being checked
    return 'orphaned';
  }
  // The old picture is deleted only now that its replacement is confirmed.
  if (marked.replacedKey) await deleteQuietly(marked.replacedKey);
  return 'confirmed';
}
