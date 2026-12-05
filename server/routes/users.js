/**
 * server/routes/users.js
 *
 * Authenticated user profile routes (/api/users/me/profile).
 * Private fields (gender_identity, contact_phone, contact_social_handle)
 * are only ever returned here to the signed-in owner.
 */

import { Router } from 'express';
import { getCurrentUserId } from '../lib/getCurrentUserId.js';
import { getUserWithProfile } from '../../src/database/userDB.ts';

const MAX_TEXT_FIELD = 2000;
const MIN_GRAD_YEAR = 1900;
const MAX_GRAD_YEAR = 2200;

function normalizeOptionalString(val, maxLen, fieldName) {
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

function validateProfilePayload(body) {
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
  } = body;

  if (typeof display_name !== 'string' || display_name.trim().length === 0 || display_name.trim().length > 100) {
    return { ok: false, error: 'display_name must be a string between 1 and 100 characters.' };
  }

  const strChecks = [
    ['major', major, 100],
    ['degree_level', degree_level, 100],
    ['gender_identity', gender_identity, 100],
    ['contact_preferred', contact_preferred, 100],
    ['contact_social_handle', contact_social_handle, 100],
    ['contact_phone', contact_phone, 30],
    ['bio', bio, MAX_TEXT_FIELD],
    ['interests', interests, MAX_TEXT_FIELD],
  ];

  const profileFields = {};
  for (const [name, raw, maxLen] of strChecks) {
    const res = normalizeOptionalString(raw, maxLen, name);
    if (!res.ok) return res;
    if (res.value !== undefined) {
      profileFields[name] = res.value;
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

function formatOwnerProfile(userRow) {
  const p = userRow.profile || {};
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
const inMemoryProfiles = new Map();

/**
 * @param {{
 *   userDb: import('kysely').Kysely<any> | null,
 *   authenticateToken: import('express').RequestHandler,
 *   allowMemoryFallback?: boolean
 * }} deps
 */
export function createUsersRouter({ userDb, authenticateToken, allowMemoryFallback = false }) {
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

  return router;
}
