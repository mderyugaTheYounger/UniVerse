/**
 * server/routes/users.ts
 *
 * Authenticated user profile routes (/api/users/me/profile).
 * Private fields (gender_identity, contact_phone, contact_social_handle)
 * are only ever returned here to the signed-in owner.
 */

import { Router } from 'express';
import type { CookieOptions, Request, RequestHandler } from 'express';
import type { Kysely } from 'kysely';
import { getCurrentUserId } from '../lib/getCurrentUserId.js';
import {
  deleteUserAccount,
  exportUserAccountData,
  getProfilePictureState,
  getUserWithProfile,
  type Profile,
  type UserDatabase,
} from '../../src/database/userDB.ts';
import {
  deleteUserRoommateData,
  exportUserRoommateData,
  type RoommateDatabase,
} from '../../src/database/roommateDB.ts';
import {
  deleteUserForumData,
  exportUserForumData,
  type ForumDatabase,
} from '../../src/database/forumDB.ts';
import {
  deleteUserPlanEntries,
  getPlanEntriesByUserId,
  type CoursePlanDatabase,
} from '../../src/database/coursePlanDB.ts';

const MAX_TEXT_FIELD = 2000;
const MIN_GRAD_YEAR = 1900;
const MAX_GRAD_YEAR = 2200;

type ProfileFields = Partial<Omit<Profile, 'user_id' | 'profile_id'>>;

type Validation<T> = ({ ok: true } & T) | { ok: false; error: string };

type OptionalString = Validation<{ value: string | null | undefined }>;

type ProfilePayload = Validation<{ display_name: string; profileFields: ProfileFields }>;

/** Shape formatOwnerProfile reads: a users row joined with its optional profile row. */
interface OwnerRow {
  user_id: number;
  display_name: string;
  email: string;
  avatar_url?: string | null;
  profile?: Partial<Profile> | null;
}

function normalizeOptionalString(val: unknown, maxLen: number, fieldName: string): OptionalString {
  if (val === undefined) return { ok: true, value: undefined };
  if (val === null) return { ok: true, value: null };
  if (typeof val !== 'string') {
    return { ok: false, error: `${fieldName} must be a string.` };
  }
  const trimmed = val.trim();
  if (trimmed.length > maxLen) {
    return { ok: false, error: `${fieldName} must be at most ${maxLen} characters.` };
  }
  return { ok: true, value: trimmed === '' ? null : trimmed };
}

function validateProfilePayload(body: unknown): ProfilePayload {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const {
    display_name,
    major,
    degree_level,
    gender_identity,
    contact_preferred,
    contact_phone,
    contact_social_handle,
    graduation_year,
    bio,
    interests,
  } = body as Record<string, unknown>;

  if (typeof display_name !== 'string' || display_name.trim().length === 0 || display_name.trim().length > 100) {
    return { ok: false, error: 'display_name must be a string between 1 and 100 characters.' };
  }

  const strChecks: [string, unknown, number][] = [
    ['major', major, 100],
    ['degree_level', degree_level, 100],
    ['gender_identity', gender_identity, 100],
    ['contact_preferred', contact_preferred, 100],
    ['contact_social_handle', contact_social_handle, 100],
    ['contact_phone', contact_phone, 30],
    ['bio', bio, MAX_TEXT_FIELD],
    ['interests', interests, MAX_TEXT_FIELD],
  ];

  const profileFields: ProfileFields = {};
  for (const [name, raw, maxLen] of strChecks) {
    const res = normalizeOptionalString(raw, maxLen, name);
    if (!res.ok) return res;
    if (res.value !== undefined) {
      (profileFields as Record<string, string | null>)[name] = res.value;
    }
  }

  if (graduation_year !== undefined) {
    if (graduation_year === null || graduation_year === '') {
      profileFields.graduation_year = null;
    } else {
      const parsed =
        typeof graduation_year === 'number'
          ? graduation_year
          : typeof graduation_year === 'string' && /^\d+$/.test(graduation_year.trim())
            ? Number(graduation_year.trim())
            : NaN;
      if (!Number.isInteger(parsed) || parsed < MIN_GRAD_YEAR || parsed > MAX_GRAD_YEAR) {
        return {
          ok: false,
          error: `graduation_year must be an integer between ${MIN_GRAD_YEAR} and ${MAX_GRAD_YEAR}.`,
        };
      }
      profileFields.graduation_year = parsed;
    }
  }

  return {
    ok: true,
    display_name: display_name.trim(),
    profileFields,
  };
}

function formatOwnerProfile(userRow: OwnerRow) {
  const p: Partial<Profile> = userRow.profile || {};
  return {
    user_id: userRow.user_id,
    display_name: userRow.display_name,
    email: userRow.email,
    avatar_url: userRow.avatar_url ?? null,
    bio: p.bio ?? null,
    interests: p.interests ?? null,
    graduation_year: p.graduation_year ?? null,
    major: p.major ?? null,
    degree_level: p.degree_level ?? null,
    gender_identity: p.gender_identity ?? null,
    contact_preferred: p.contact_preferred ?? null,
    contact_phone: p.contact_phone ?? null,
    contact_social_handle: p.contact_social_handle ?? null,
  };
}

// In-memory store used only when allowMemoryFallback is true and userDb is null
const inMemoryProfiles = new Map<number, OwnerRow>();

export interface UsersRouterDeps {
  userDb: Kysely<UserDatabase> | null;
  roommateDb?: Kysely<RoommateDatabase> | null;
  forumDb?: Kysely<ForumDatabase> | null;
  coursePlanDb?: Kysely<CoursePlanDatabase> | null;
  authenticateToken: RequestHandler;
  allowMemoryFallback?: boolean;
  deleteS3Object?: ((key: string) => Promise<void>) | null;
  isS3ConfiguredFn?: () => boolean;
  revokeAuthenticatedSession?: (req: Request, transaction?: Kysely<UserDatabase>) => Promise<void>;
  sessionCookieName?: string;
  sessionCookieOptions?: CookieOptions;
}

export function createUsersRouter({
  userDb,
  roommateDb = null,
  forumDb = null,
  coursePlanDb = null,
  authenticateToken,
  allowMemoryFallback = false,
  deleteS3Object = null,
  isS3ConfiguredFn = () => false,
  revokeAuthenticatedSession,
  sessionCookieName = 'universe_session',
  sessionCookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  },
}: UsersRouterDeps) {
  const router = Router();

  // GET /api/users/me/profile
  router.get('/me/profile', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) return res.status(401).json({ error: 'Authentication required.' });

    if (!userDb) {
      if (!allowMemoryFallback) {
        return res.status(503).json({ error: 'This feature is temporarily unavailable.' });
      }
      const existing = inMemoryProfiles.get(userId) || {
        user_id: userId,
        display_name: req.user?.displayName || '',
        email: req.user?.email || '',
        profile: {},
      };
      return res.json({ profile: formatOwnerProfile(existing) });
    }

    try {
      const user = await getUserWithProfile(userDb, userId);
      if (!user) return res.status(404).json({ error: 'User not found.' });
      return res.json({ profile: formatOwnerProfile(user) });
    } catch (err) {
      console.error('[users] GET /me/profile DB error:', err);
      return res.status(500).json({ error: 'Failed to load profile.' });
    }
  });

  // PUT /api/users/me/profile
  router.put('/me/profile', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) return res.status(401).json({ error: 'Authentication required.' });

    const validation = validateProfilePayload(req.body);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }

    const { display_name, profileFields } = validation;

    if (!userDb) {
      if (!allowMemoryFallback) {
        return res.status(503).json({ error: 'This feature is temporarily unavailable.' });
      }
      const prev = inMemoryProfiles.get(userId) || {
        user_id: userId,
        email: req.user?.email || '',
        profile: {},
      };
      const next = {
        ...prev,
        display_name,
        profile: { ...prev.profile, ...profileFields },
      };
      inMemoryProfiles.set(userId, next);
      return res.json({ success: true, profile: formatOwnerProfile(next) });
    }

    try {
      const saved = await userDb.transaction().execute(async (trx) => {
        const updatedUser = await trx
          .updateTable('users')
          .set({ display_name })
          .where('user_id', '=', userId)
          .returning(['user_id', 'email', 'display_name', 'avatar_url'])
          .executeTakeFirst();

        if (!updatedUser) return null;

        const insertValues = {
          user_id: userId,
          bio: profileFields.bio ?? null,
          interests: profileFields.interests ?? null,
          graduation_year: profileFields.graduation_year ?? null,
          major: profileFields.major ?? null,
          degree_level: profileFields.degree_level ?? null,
          gender_identity: profileFields.gender_identity ?? null,
          contact_preferred: profileFields.contact_preferred ?? null,
          contact_phone: profileFields.contact_phone ?? null,
          contact_social_handle: profileFields.contact_social_handle ?? null,
        };

        const updateSet = { ...profileFields };
        const profileRow =
          Object.keys(updateSet).length > 0
            ? await trx
                .insertInto('profiles')
                .values(insertValues)
                .onConflict((oc) => oc.column('user_id').doUpdateSet(updateSet))
                .returningAll()
                .executeTakeFirstOrThrow()
            : await trx
                .insertInto('profiles')
                .values(insertValues)
                .onConflict((oc) => oc.column('user_id').doNothing())
                .returningAll()
                .executeTakeFirst() ||
              (await trx
                .selectFrom('profiles')
                .selectAll()
                .where('user_id', '=', userId)
                .executeTakeFirst());

        return { ...updatedUser, profile: profileRow ?? null };
      });

      if (!saved) return res.status(404).json({ error: 'User not found.' });
      return res.json({ success: true, profile: formatOwnerProfile(saved) });
    } catch (err) {
      console.error('[users] PUT /me/profile DB error:', err);
      return res.status(500).json({ error: 'Failed to save profile.' });
    }
  });

  // GET /api/users/me/export
  router.get('/me/export', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) return res.status(401).json({ error: 'Authentication required.' });

    if (!roommateDb || !forumDb) {
      return res.status(503).json({
        error: 'Personal data export is temporarily unavailable because a required database is offline.',
      });
    }

    if (!userDb) {
      if (!allowMemoryFallback) {
        return res.status(503).json({ error: 'This feature is temporarily unavailable.' });
      }
      const existing = inMemoryProfiles.get(userId) || {
        user_id: userId,
        display_name: req.user?.displayName || '',
        email: req.user?.email || '',
        profile: {},
      };
      const [roommates, forum, course_plan] = await Promise.all([
        exportUserRoommateData(roommateDb, userId),
        exportUserForumData(forumDb, userId),
        coursePlanDb ? getPlanEntriesByUserId(coursePlanDb, userId) : Promise.resolve([]),
      ]);
      res.setHeader('Content-Disposition', 'attachment; filename="universe-data-export.json"');
      return res.json({
        exported_at: new Date().toISOString(),
        account: {
          user_id: existing.user_id,
          display_name: existing.display_name,
          email: existing.email,
        },
        profile: existing.profile || null,
        roommates,
        forum,
        course_plan,
      });
    }

    try {
      const userData = await exportUserAccountData(userDb, userId);
      if (!userData) return res.status(404).json({ error: 'User not found.' });

      const [roommates, forum, course_plan] = await Promise.all([
        roommateDb
          ? exportUserRoommateData(roommateDb, userId)
          : Promise.resolve({
              preference: null,
              saved_roommate_ids: [],
              requests: { incoming: [], outgoing: [] },
            }),
        forumDb
          ? exportUserForumData(forumDb, userId)
          : Promise.resolve({
              reviews: [],
              posted_course_plans: [],
              roommate_posts: [],
              roommate_post_comments: [],
            }),
        coursePlanDb ? getPlanEntriesByUserId(coursePlanDb, userId) : Promise.resolve([]),
      ]);

      res.setHeader('Content-Disposition', 'attachment; filename="universe-data-export.json"');
      return res.json({
        exported_at: new Date().toISOString(),
        account: userData.account,
        profile: userData.profile,
        roommates,
        forum,
        course_plan,
      });
    } catch (err) {
      console.error('[users] GET /me/export DB error:', err);
      return res.status(500).json({ error: 'Failed to export user data.' });
    }
  });

  // DELETE /api/users/me
  router.delete('/me', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) return res.status(401).json({ error: 'Authentication required.' });

    const confirmation = req.body?.confirmation;
    if (typeof confirmation !== 'string' || confirmation.trim() !== 'DELETE') {
      return res
        .status(400)
        .json({ error: 'Account deletion requires confirmation: "DELETE".' });
    }

    if (!userDb) {
      if (!allowMemoryFallback) {
        return res.status(503).json({ error: 'This feature is temporarily unavailable.' });
      }
      await revokeAuthenticatedSession?.(req);
      inMemoryProfiles.delete(userId);
      res.clearCookie(sessionCookieName, sessionCookieOptions);
      return res.json({ success: true, deleted_user_id: userId });
    }

    if (!allowMemoryFallback && (!roommateDb || !forumDb)) {
      return res.status(503).json({
        error: 'Account deletion is temporarily unavailable because a required database is offline.',
      });
    }

    try {
      // 1. Delete S3 profile picture objects BEFORE removing DB records so a
      //    storage failure never leaves orphaned S3 objects with no DB pointer.
      const picState = await getProfilePictureState(userDb, userId);
      if (!picState) {
        return res.status(404).json({ error: 'User not found.' });
      }

      const s3Keys = [picState.s3_object_key, picState.pending_s3_object_key].filter(
        (k): k is string => typeof k === 'string' && k.length > 0
      );

      if (s3Keys.length > 0) {
        if (!isS3ConfiguredFn() || !deleteS3Object) {
          return res.status(503).json({
            error: 'Profile picture storage is unavailable. Account was not deleted; please try again later.',
          });
        }
        try {
          await Promise.all(s3Keys.map((key) => deleteS3Object(key)));
        } catch (s3Err) {
          console.error('[users] DELETE /me S3 cleanup failed:', s3Err);
          return res.status(502).json({
            error: 'Failed to remove stored profile picture. Account was not deleted; please try again.',
          });
        }
      }

      // 2. Delete related records across roommate and forum databases
      if (roommateDb) {
        await deleteUserRoommateData(roommateDb, userId);
      }
      if (forumDb) {
        await deleteUserForumData(forumDb, userId);
      }
      if (coursePlanDb) {
        await deleteUserPlanEntries(coursePlanDb, userId);
      }

      // 3. Revoke the session and delete the user in the same transaction.
      const result = await deleteUserAccount(
        userDb,
        userId,
        async (transaction) => revokeAuthenticatedSession?.(req, transaction)
      );
      if (!result.deleted) {
        return res.status(404).json({ error: 'User not found.' });
      }

      res.clearCookie(sessionCookieName, sessionCookieOptions);
      return res.json({ success: true, deleted_user_id: userId });
    } catch (err) {
      console.error('[users] DELETE /me DB error:', err);
      return res.status(500).json({ error: 'Failed to delete account.' });
    }
  });

  return router;
}
