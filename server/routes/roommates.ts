/**
 * server/routes/roommates.ts
 *
 * Roommate preference matching, saved bookmarks, and connection outreach routes.
 *
 * Routes registered (mounted at /api/roommates):
 *   GET    /api/roommates                        – Search/filter active roommate candidates
 *   GET    /api/roommates/me                     – Get caller's roommate preferences (auth)
 *   PUT    /api/roommates/me                     – Upsert caller's roommate preferences (auth)
 *   DELETE /api/roommates/me                     – Delete caller's roommate preferences (auth)
 *   GET    /api/roommates/saved                  – List caller's saved candidates (auth)
 *   POST   /api/roommates/saved/:targetUserId    – Save/bookmark a candidate (auth)
 *   DELETE /api/roommates/saved/:targetUserId    – Remove a saved candidate (auth)
 *   GET    /api/roommates/requests               – List incoming & outgoing outreach requests (auth)
 *   POST   /api/roommates/:targetUserId/connect  – Send an intro/outreach request (auth)
 *   PATCH  /api/roommates/requests/:requestId    – Accept or decline an incoming request (auth)
 */

import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { Kysely } from 'kysely';
import { getCurrentUserId } from '../lib/getCurrentUserId.js';
import {
  getRoommatePreferenceByUserId,
  getRoommatePreferencesByUserIds,
  upsertRoommatePreference,
  deleteRoommatePreference,
  queryRoommateMatches,
  getSavedRoommateIds,
  saveRoommate,
  unsaveRoommate,
  createRoommateRequest,
  getPendingRoommateRequest,
  getRoommateRequestsForUser,
  getRoommateRequestById,
  updateRoommateRequestStatus,
  type RoommateDatabase,
} from '../../src/database/roommateDB.ts';
import {
  getPublicProfilesByIds,
  upsertUserProfileFields,
  type PublicProfileSummary,
  type UserDatabase,
} from '../../src/database/userDB.ts';
import { createDownloadUrl } from '../../src/s3.ts';
import {
  mockRoommates,
  normalizeSleepSchedule,
  normalizeCleanliness,
} from '../../src/data/mockRoommateData.ts';

// ---------------------------------------------------------------------------
// Constants & validation helpers
// ---------------------------------------------------------------------------

const VALID_SLEEP = new Set(['early_bird', 'night_owl', 'flexible']);
const VALID_CLEANLINESS = new Set(['neat', 'moderate', 'relaxed']);
const VALID_REQUEST_STATUS = new Set(['accepted', 'declined']);

const MAX_BUDGET = 10000;
const MAX_BIO_LEN = 2000;
const MAX_MESSAGE_LEN = 2000;
const MAX_SHORT_TEXT = 255;

/** Message of anything thrown, for logging. */
function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function parsePositiveInt(val: unknown): number | null {
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function clampString(val: unknown, maxLen: number): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : null;
}

function normalizeStringArray(val: unknown, maxItems = 20): string[] | null | undefined {
  if (val === undefined) return undefined;
  if (!Array.isArray(val)) return null;
  return val
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().slice(0, 100))
    .slice(0, maxItems);
}

/**
 * Validates and normalises a preference upsert payload (accepts snake_case or camelCase).
 */
interface PreferenceData {
  is_seeking?: boolean;
  budget_max?: number | null;
  sleep_schedule?: string | null;
  cleanliness?: string | null;
  pets_ok?: boolean;
  smoking_ok?: boolean;
  pet_policy?: string | null;
  smoking_policy?: string | null;
  study_habit?: string | null;
  social_habit?: string | null;
  overnight_guests?: string | null;
  move_in_term?: string | null;
  housing_preference?: string | null;
  preferred_areas?: string[];
  amenities?: string[];
  major?: string | null;
  degree_level?: string | null;
  graduation_year?: number | null;
  bio?: string | null;
  interests?: string | null;
}

type PreferenceValidation = { ok: true; data: PreferenceData } | { ok: false; message: string };

function validatePreferenceBody(rawBody: unknown): PreferenceValidation {
  if (!rawBody || typeof rawBody !== 'object') {
    return { ok: false, message: 'Request body must be a JSON object.' };
  }
  const body = rawBody as Record<string, unknown>;

  const rawBudget = body.budget_max ?? body.budgetMax;
  let budget_max: number | null | undefined;
  if (rawBudget !== undefined) {
    if (rawBudget === null || rawBudget === '') {
      budget_max = null;
    } else {
      const parsed = Number(rawBudget);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_BUDGET) {
        return { ok: false, message: `budget_max must be between 0 and ${MAX_BUDGET}.` };
      }
      budget_max = Math.round(parsed);
    }
  }

  const rawSleep = body.sleep_schedule ?? body.sleepSchedule;
  let sleep_schedule: string | null | undefined;
  if (rawSleep !== undefined) {
    if (rawSleep === null || rawSleep === '') {
      sleep_schedule = null;
    } else {
      const norm = normalizeSleepSchedule(rawSleep);
      if (!VALID_SLEEP.has(norm)) {
        return { ok: false, message: 'sleep_schedule must be early_bird, night_owl, or flexible.' };
      }
      sleep_schedule = norm;
    }
  }

  const rawClean = body.cleanliness;
  let cleanliness: string | null | undefined;
  if (rawClean !== undefined) {
    if (rawClean === null || rawClean === '') {
      cleanliness = null;
    } else {
      const norm = normalizeCleanliness(rawClean);
      if (!VALID_CLEANLINESS.has(norm)) {
        return { ok: false, message: 'cleanliness must be neat, moderate, or relaxed.' };
      }
      cleanliness = norm;
    }
  }

  const rawSeeking = body.is_seeking ?? body.isSeekingRoommate;
  const is_seeking = rawSeeking !== undefined ? Boolean(rawSeeking) : undefined;

  const rawPetsOk = body.pets_ok ?? body.petsOk;
  const petPolicyRaw = clampString(body.pet_policy ?? body.petPolicy, 30);
  const pets_ok =
    rawPetsOk !== undefined
      ? Boolean(rawPetsOk)
      : petPolicyRaw !== undefined
        ? petPolicyRaw !== null && petPolicyRaw !== 'No pets'
        : undefined;

  const rawSmokingOk = body.smoking_ok ?? body.smokingOk;
  const smokingPolicyRaw = clampString(body.smoking_policy ?? body.smoking, 30);
  const smoking_ok =
    rawSmokingOk !== undefined
      ? Boolean(rawSmokingOk)
      : smokingPolicyRaw !== undefined
        ? smokingPolicyRaw === 'Yes'
        : undefined;

  const rawAreas = body.preferred_areas ?? body.preferredAreas;
  const preferred_areas = normalizeStringArray(rawAreas);
  if (preferred_areas === null) {
    return { ok: false, message: 'preferred_areas must be an array of strings.' };
  }

  const rawAmenities = body.amenities;
  const amenities = normalizeStringArray(rawAmenities);
  if (amenities === null) {
    return { ok: false, message: 'amenities must be an array of strings.' };
  }

  const rawGradYear = body.graduation_year ?? body.gradYear;
  let graduation_year: number | null | undefined;
  if (rawGradYear !== undefined) {
    if (rawGradYear === null || rawGradYear === '') {
      graduation_year = null;
    } else {
      const yr = Number(rawGradYear);
      if (!Number.isInteger(yr) || yr < 1900 || yr > 2200) {
        return { ok: false, message: 'graduation_year must be a valid 4-digit year.' };
      }
      graduation_year = yr;
    }
  }

  const data: PreferenceData = {
    ...(is_seeking !== undefined && { is_seeking }),
    ...(budget_max !== undefined && { budget_max }),
    ...(sleep_schedule !== undefined && { sleep_schedule }),
    ...(cleanliness !== undefined && { cleanliness }),
    ...(pets_ok !== undefined && { pets_ok }),
    ...(smoking_ok !== undefined && { smoking_ok }),
    ...(petPolicyRaw !== undefined && { pet_policy: petPolicyRaw }),
    ...(smokingPolicyRaw !== undefined && { smoking_policy: smokingPolicyRaw }),
    ...(body.study_habit !== undefined || body.studyHabit !== undefined
      ? { study_habit: clampString(body.study_habit ?? body.studyHabit, 50) ?? null }
      : {}),
    ...(body.social_habit !== undefined || body.socialHabit !== undefined
      ? { social_habit: clampString(body.social_habit ?? body.socialHabit, 50) ?? null }
      : {}),
    ...(body.overnight_guests !== undefined || body.overnightGuests !== undefined
      ? { overnight_guests: clampString(body.overnight_guests ?? body.overnightGuests, 50) ?? null }
      : {}),
    ...(body.move_in_term !== undefined || body.moveInTerm !== undefined || body.preferred_move_in !== undefined
      ? {
          move_in_term:
            clampString(body.move_in_term ?? body.moveInTerm ?? body.preferred_move_in, 50) ?? null,
        }
      : {}),
    ...(body.housing_preference !== undefined || body.housingPreference !== undefined
      ? {
          housing_preference:
            clampString(body.housing_preference ?? body.housingPreference, MAX_SHORT_TEXT) ?? null,
        }
      : {}),
    ...(preferred_areas !== undefined && { preferred_areas }),
    ...(amenities !== undefined && { amenities }),
    ...(body.major !== undefined ? { major: clampString(body.major, 150) ?? null } : {}),
    ...(body.degree_level !== undefined || body.degreeLevel !== undefined
      ? { degree_level: clampString(body.degree_level ?? body.degreeLevel, 50) ?? null }
      : {}),
    ...(graduation_year !== undefined && { graduation_year }),
    ...(body.bio !== undefined ? { bio: clampString(body.bio, MAX_BIO_LEN) ?? null } : {}),
    ...(body.interests !== undefined
      ? { interests: clampString(body.interests, MAX_BIO_LEN) ?? null }
      : {}),
  };

  return { ok: true, data };
}

/**
 * Resolves an avatar value to a browser-usable URL (presigned S3 URL if it is an S3 key).
 */
async function resolveAvatarUrl(rawAvatar: unknown): Promise<string | null> {
  if (!rawAvatar || typeof rawAvatar !== 'string') return null;
  if (rawAvatar.startsWith('http://') || rawAvatar.startsWith('https://')) {
    return rawAvatar;
  }
  if (process.env.S3_BUCKET) {
    try {
      return await createDownloadUrl(rawAvatar);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Strips private fields (e.g. email) and merges RoommatePreference + PublicProfileSummary.
 */
/** A preference row from the database or from the in-memory store, plus optional joined fields. */
interface CandidatePreference extends Partial<Omit<MemoryPreference, 'updated_at' | 'created_at'>> {
  user_id: number;
  preference_id: number;
  updated_at?: Date | string;
}

async function formatCandidate(
  pref: CandidatePreference,
  profileMap: Map<number, PublicProfileSummary>,
  savedSet: Set<number> = new Set(),
) {
  const userInfo = profileMap.get(pref.user_id);
  const avatar_url = await resolveAvatarUrl(userInfo?.avatar_url ?? pref.avatar_url ?? null);

  return {
    user_id: pref.user_id,
    preference_id: pref.preference_id,
    is_seeking: Boolean(pref.is_seeking),
    display_name: userInfo?.display_name ?? pref.display_name ?? 'UNCC Student',
    avatar_url,
    major: pref.major ?? 'Undergraduate Studies',
    degree_level: pref.degree_level ?? 'Undergraduate',
    graduation_year: pref.graduation_year ?? userInfo?.graduation_year ?? null,
    bio: pref.bio ?? userInfo?.bio ?? null,
    interests: pref.interests ?? userInfo?.interests ?? null,
    budget_max: pref.budget_max ?? null,
    sleep_schedule: pref.sleep_schedule ?? 'flexible',
    cleanliness: pref.cleanliness ?? 'moderate',
    pets_ok: Boolean(pref.pets_ok),
    smoking_ok: Boolean(pref.smoking_ok),
    pet_policy: pref.pet_policy ?? (pref.pets_ok ? 'Pet friendly' : 'No pets'),
    smoking_policy: pref.smoking_policy ?? (pref.smoking_ok ? 'Yes' : 'No'),
    study_habit: pref.study_habit ?? null,
    social_habit: pref.social_habit ?? null,
    overnight_guests: pref.overnight_guests ?? null,
    move_in_term: pref.move_in_term ?? pref.preferred_move_in ?? null,
    preferred_move_in: pref.move_in_term ?? pref.preferred_move_in ?? null,
    housing_preference: pref.housing_preference ?? null,
    preferred_areas: Array.isArray(pref.preferred_areas) ? pref.preferred_areas : [],
    amenities: Array.isArray(pref.amenities) ? pref.amenities : [],
    is_saved: savedSet.has(pref.user_id),
    updated_at: pref.updated_at,
  };
}

// ---------------------------------------------------------------------------
// In-memory store, used only without a database (pre-seeded from mockRoommates)
// ---------------------------------------------------------------------------

interface MemoryPreference {
  preference_id: number;
  user_id: number;
  display_name?: string;
  avatar_url?: string | null;
  is_seeking: boolean;
  major?: string | null;
  degree_level?: string | null;
  graduation_year?: number | null;
  bio?: string | null;
  interests?: string | null;
  budget_max?: number | null;
  sleep_schedule?: string | null;
  cleanliness?: string | null;
  pets_ok: boolean;
  smoking_ok: boolean;
  pet_policy?: string | null;
  smoking_policy?: string | null;
  study_habit?: string | null;
  social_habit?: string | null;
  overnight_guests?: string | null;
  move_in_term?: string | null;
  preferred_move_in?: string | null;
  housing_preference?: string | null;
  preferred_areas?: string[];
  amenities?: string[];
  created_at: string;
  updated_at: string;
}

interface MemoryRequest {
  request_id: number;
  sender_id: number;
  receiver_id: number;
  status: string;
  message?: string | null;
  [field: string]: unknown;
}

const inMemoryPrefs = new Map<number, MemoryPreference>(
  mockRoommates.map((rm): [number, MemoryPreference] => [
    rm.user_id,
    {
      preference_id: rm.preference_id,
      user_id: rm.user_id,
      display_name: rm.display_name,
      avatar_url: null,
      is_seeking: true,
      major: rm.major,
      degree_level: 'Undergraduate',
      graduation_year: rm.graduation_year,
      bio: rm.bio,
      interests: rm.interests,
      budget_max: rm.budget_max,
      sleep_schedule: rm.sleep_schedule,
      cleanliness: rm.cleanliness,
      pets_ok: rm.pets_ok,
      smoking_ok: rm.smoking_ok,
      pet_policy: rm.pets_ok ? 'Pet friendly' : 'No pets',
      smoking_policy: rm.smoking_ok ? 'Yes' : 'No',
      study_habit: null,
      social_habit: null,
      overnight_guests: null,
      move_in_term: rm.preferred_move_in,
      housing_preference: rm.housing_preference,
      preferred_areas: [],
      amenities: [],
      created_at: rm.updated_at,
      updated_at: rm.updated_at,
    },
  ])
);
let inMemoryPrefIdSeq = 100;
const inMemorySaved = new Map<number, Set<number>>(); // userId -> Set<targetUserId>
const inMemoryRequests: MemoryRequest[] = [];
let inMemoryRequestIdSeq = 1;

// ---------------------------------------------------------------------------
// Router Factory
// ---------------------------------------------------------------------------

export interface RoommatesRouterDeps {
  roommateDb: Kysely<RoommateDatabase> | null;
  userDb: Kysely<UserDatabase> | null;
  authenticateToken: RequestHandler;
}

export function createRoommatesRouter({ roommateDb, userDb, authenticateToken }: RoommatesRouterDeps) {
  const router = Router();

  async function loadUserSummaryMap(userIds: number[]): Promise<Map<number, PublicProfileSummary>> {
    if (!userDb || userIds.length === 0) return new Map();
    try {
      return await getPublicProfilesByIds(userDb, userIds);
    } catch (err) {
      console.warn('[roommates] getPublicProfilesByIds failed:', errorMessage(err));
      return new Map();
    }
  }

  // -------------------------------------------------------------------------
  // GET /api/roommates
  // Auth required. Returns active seeking candidates without emails.
  // Query params: q, maxBudget, minBudget, sleepSchedule, cleanliness,
  //               petsOk, smokingOk, includeSelf, limit, offset
  // -------------------------------------------------------------------------
  router.get('/', authenticateToken, async (req, res) => {
    const callerId = getCurrentUserId(req);
    if (callerId === null) return res.status(401).json({ error: 'Authentication required.' });
    const {
      q,
      searchQuery,
      maxBudget,
      minBudget,
      sleepSchedule,
      cleanliness,
      petsOk,
      smokingOk,
      includeSelf,
      limit = '50',
      offset = '0',
    } = req.query;

    const lim = Math.max(1, Math.min(100, Number(limit) || 50));
    const off = Math.max(0, Number(offset) || 0);
    const searchText = q ?? searchQuery;
    const search = typeof searchText === 'string' ? searchText.trim() : '';

    const filters = {
      onlySeeking: true,
      ...(callerId !== null && includeSelf !== 'true' && { excludeUserId: callerId }),
      ...(maxBudget !== undefined && maxBudget !== '' && Number.isFinite(Number(maxBudget))
        ? { maxBudget: Number(maxBudget) }
        : {}),
      ...(minBudget !== undefined && minBudget !== '' && Number.isFinite(Number(minBudget))
        ? { minBudget: Number(minBudget) }
        : {}),
      ...(sleepSchedule && sleepSchedule !== 'all'
        ? { sleepSchedule: normalizeSleepSchedule(String(sleepSchedule)) }
        : {}),
      ...(cleanliness && cleanliness !== 'all'
        ? { cleanliness: normalizeCleanliness(String(cleanliness)) }
        : {}),
      ...(petsOk === 'true' ? { petsOk: true } : petsOk === 'false' ? { petsOk: false } : {}),
      ...(smokingOk === 'true'
        ? { smokingOk: true }
        : smokingOk === 'false'
          ? { smokingOk: false }
          : {}),
      ...(search ? { searchQuery: search } : {}),
      limit: lim,
      offset: off,
    };

    if (roommateDb) {
      const [{ candidates, total }, savedIds] = await Promise.all([
        queryRoommateMatches(roommateDb, filters),
        callerId !== null ? getSavedRoommateIds(roommateDb, callerId) : Promise.resolve([]),
      ]);

      const userIds = [...new Set(candidates.map((c) => c.user_id))];
      const profileMap = await loadUserSummaryMap(userIds);
      const savedSet = new Set(savedIds);

      const formatted = await Promise.all(
        candidates.map((pref) => formatCandidate(pref, profileMap, savedSet))
      );
      return res.json({ candidates: formatted, total });
    }

    // In-memory development mode
    let list = Array.from(inMemoryPrefs.values()).filter((c) => c.is_seeking);
    if (filters.excludeUserId !== undefined) {
      list = list.filter((c) => c.user_id !== filters.excludeUserId);
    }
    const { maxBudget: maxBudgetFilter, minBudget: minBudgetFilter } = filters;
    if (maxBudgetFilter !== undefined) {
      list = list.filter((c) => c.budget_max == null || c.budget_max <= maxBudgetFilter);
    }
    if (minBudgetFilter !== undefined) {
      list = list.filter((c) => c.budget_max == null || c.budget_max >= minBudgetFilter);
    }
    if (filters.sleepSchedule) {
      list = list.filter((c) => normalizeSleepSchedule(c.sleep_schedule) === filters.sleepSchedule);
    }
    if (filters.cleanliness) {
      list = list.filter((c) => normalizeCleanliness(c.cleanliness) === filters.cleanliness);
    }
    if (filters.petsOk !== undefined) {
      list = list.filter((c) => c.pets_ok === filters.petsOk);
    }
    if (filters.smokingOk !== undefined) {
      list = list.filter((c) => c.smoking_ok === filters.smokingOk);
    }
    if (search) {
      const term = search.toLowerCase();
      list = list.filter(
        (c) =>
          c.display_name?.toLowerCase().includes(term) ||
          c.major?.toLowerCase().includes(term) ||
          c.bio?.toLowerCase().includes(term) ||
          c.interests?.toLowerCase().includes(term) ||
          c.housing_preference?.toLowerCase().includes(term)
      );
    }

    list.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
    const page = list.slice(off, off + lim);
    const savedSet = callerId !== null ? inMemorySaved.get(callerId) ?? new Set<number>() : new Set<number>();
    const profileMap = await loadUserSummaryMap(page.map((c) => c.user_id));
    const formatted = await Promise.all(
      page.map((pref) => formatCandidate(pref, profileMap, savedSet))
    );
    return res.json({ candidates: formatted, total: list.length });
  });

  // -------------------------------------------------------------------------
  // GET /api/roommates/me
  // Auth required. Returns the caller's own roommate preference record.
  // -------------------------------------------------------------------------
  router.get('/me', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) return res.status(401).json({ error: 'Authentication required.' });

    if (roommateDb) {
      const pref = await getRoommatePreferenceByUserId(roommateDb, userId);
      if (!pref) return res.json({ preference: null });
      const profileMap = await loadUserSummaryMap([userId]);
      return res.json({ preference: await formatCandidate(pref, profileMap) });
    }

    const pref = inMemoryPrefs.get(userId) ?? null;
    if (!pref) return res.json({ preference: null });
    const profileMap = await loadUserSummaryMap([userId]);
    return res.json({ preference: await formatCandidate(pref, profileMap) });
  });

  // -------------------------------------------------------------------------
  // PUT /api/roommates/me
  // Auth required. Creates or updates the caller's roommate preferences.
  // -------------------------------------------------------------------------
  router.put('/me', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) return res.status(401).json({ error: 'Authentication required.' });

    const validation = validatePreferenceBody(req.body);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.message });
    }

    const data = validation.data;

    let savedPreference;
    if (roommateDb) {
      savedPreference = await upsertRoommatePreference(roommateDb, {
        user_id: userId,
        ...data,
      });
    } else {
      // In-memory development mode
      const now = new Date().toISOString();
      const existing = inMemoryPrefs.get(userId);
      savedPreference = {
        preference_id: existing?.preference_id ?? inMemoryPrefIdSeq++,
        user_id: userId,
        display_name: req.user?.displayName || existing?.display_name || 'UNCC Student',
        is_seeking: false,
        budget_max: 850,
        sleep_schedule: 'flexible',
        cleanliness: 'moderate',
        pets_ok: false,
        smoking_ok: false,
        preferred_areas: [],
        amenities: [],
        created_at: existing?.created_at ?? now,
        ...existing,
        ...data,
        updated_at: now,
      };
      inMemoryPrefs.set(userId, savedPreference);
    }

    // Best-effort sync of shared profile fields (bio, interests, graduation_year) to user_db
    // after roommateDb write succeeds. Failure does not roll back roommateDb or return 500.
    let profileSynced = true;
    if (
      userDb &&
      (data.bio !== undefined || data.interests !== undefined || data.graduation_year !== undefined)
    ) {
      try {
        await upsertUserProfileFields(userDb, userId, {
          ...(data.bio !== undefined && { bio: data.bio }),
          ...(data.interests !== undefined && { interests: data.interests }),
          ...(data.graduation_year !== undefined && { graduation_year: data.graduation_year }),
        });
      } catch (syncErr) {
        profileSynced = false;
        console.warn('[roommates] user_db profile sync failed:', errorMessage(syncErr));
      }
    }

    const profileMap = await loadUserSummaryMap([userId]);
    return res.json({
      success: true,
      profileSynced,
      preference: await formatCandidate(savedPreference, profileMap),
    });
  });

  // -------------------------------------------------------------------------
  // DELETE /api/roommates/me
  // Auth required. Deletes the caller's roommate preference profile.
  // -------------------------------------------------------------------------
  router.delete('/me', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) return res.status(401).json({ error: 'Authentication required.' });

    if (roommateDb) {
      const deleted = await deleteRoommatePreference(roommateDb, userId);
      return res.json({ success: true, deleted });
    }

    const deleted = inMemoryPrefs.delete(userId);
    return res.json({ success: true, deleted });
  });

  // -------------------------------------------------------------------------
  // GET /api/roommates/saved
  // Auth required. Lists the caller's saved/bookmarked candidate profiles.
  // -------------------------------------------------------------------------
  router.get('/saved', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) return res.status(401).json({ error: 'Authentication required.' });

    if (roommateDb) {
      const savedIds = await getSavedRoommateIds(roommateDb, userId);
      const prefs = await getRoommatePreferencesByUserIds(roommateDb, savedIds);
      const profileMap = await loadUserSummaryMap(savedIds);
      const savedSet = new Set(savedIds);
      const candidates = await Promise.all(
        prefs.map((p) => formatCandidate(p, profileMap, savedSet))
      );
      return res.json({ savedUserIds: savedIds, candidates });
    }

    const savedSet = inMemorySaved.get(userId) ?? new Set<number>();
    const savedIds = Array.from(savedSet);
    const prefs = savedIds.map((id) => inMemoryPrefs.get(id)).filter((p): p is MemoryPreference => p !== undefined);
    const profileMap = await loadUserSummaryMap(savedIds);
    const candidates = await Promise.all(
      prefs.map((p) => formatCandidate(p, profileMap, savedSet))
    );
    return res.json({ savedUserIds: savedIds, candidates });
  });

  // -------------------------------------------------------------------------
  // POST /api/roommates/saved/:targetUserId
  // Auth required. Bookmarks a candidate profile.
  // -------------------------------------------------------------------------
  router.post('/saved/:targetUserId', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) return res.status(401).json({ error: 'Authentication required.' });

    const targetUserId = parsePositiveInt(req.params.targetUserId);
    if (!targetUserId) return res.status(400).json({ error: 'Invalid targetUserId.' });
    if (targetUserId === userId) {
      return res.status(400).json({ error: 'You cannot save your own profile.' });
    }

    if (roommateDb) {
      await saveRoommate(roommateDb, userId, targetUserId);
      return res.status(201).json({ success: true, targetUserId });
    }

    const set = inMemorySaved.get(userId) ?? new Set<number>();
    set.add(targetUserId);
    inMemorySaved.set(userId, set);
    return res.status(201).json({ success: true, targetUserId });
  });

  // -------------------------------------------------------------------------
  // DELETE /api/roommates/saved/:targetUserId
  // Auth required. Removes a candidate from saved profiles.
  // -------------------------------------------------------------------------
  router.delete('/saved/:targetUserId', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) return res.status(401).json({ error: 'Authentication required.' });

    const targetUserId = parsePositiveInt(req.params.targetUserId);
    if (!targetUserId) return res.status(400).json({ error: 'Invalid targetUserId.' });

    if (roommateDb) {
      const deleted = await unsaveRoommate(roommateDb, userId, targetUserId);
      return res.json({ success: true, deleted, targetUserId });
    }

    const set = inMemorySaved.get(userId);
    const deleted = set ? set.delete(targetUserId) : false;
    return res.json({ success: true, deleted, targetUserId });
  });

  // -------------------------------------------------------------------------
  // GET /api/roommates/requests
  // Auth required. Returns incoming and outgoing connection outreach requests.
  // -------------------------------------------------------------------------
  router.get('/requests', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) return res.status(401).json({ error: 'Authentication required.' });

    const { incoming, outgoing } = roommateDb
      ? await getRoommateRequestsForUser(roommateDb, userId)
      : {
          incoming: inMemoryRequests.filter((r) => r.receiver_id === userId),
          outgoing: inMemoryRequests.filter((r) => r.sender_id === userId),
        };

    const relatedIds = [
      ...new Set([
        ...incoming.map((r) => r.sender_id),
        ...outgoing.map((r) => r.receiver_id),
      ]),
    ];
    const profileMap = await loadUserSummaryMap(relatedIds);

    const enrichRequest = async <R extends object>(r: R, otherUserId: number) => {
      const user = profileMap.get(otherUserId);
      const fallbackPref = roommateDb ? undefined : inMemoryPrefs.get(otherUserId);
      return {
        ...r,
        other_user_name: user?.display_name ?? fallbackPref?.display_name ?? 'UNCC Student',
        other_user_avatar: await resolveAvatarUrl(user?.avatar_url ?? null),
      };
    };

    const [enrichedIncoming, enrichedOutgoing] = await Promise.all([
      Promise.all(incoming.map((r) => enrichRequest(r, r.sender_id))),
      Promise.all(outgoing.map((r) => enrichRequest(r, r.receiver_id))),
    ]);

    return res.json({ incoming: enrichedIncoming, outgoing: enrichedOutgoing });
  });

  // -------------------------------------------------------------------------
  // PATCH /api/roommates/requests/:requestId
  // Auth required. Receiver accepts or declines an incoming request.
  // -------------------------------------------------------------------------
  router.patch('/requests/:requestId', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) return res.status(401).json({ error: 'Authentication required.' });

    const requestId = parsePositiveInt(req.params.requestId);
    if (!requestId) return res.status(400).json({ error: 'Invalid requestId.' });

    const { status } = req.body || {};
    if (!VALID_REQUEST_STATUS.has(status)) {
      return res.status(400).json({ error: "status must be 'accepted' or 'declined'." });
    }

    if (roommateDb) {
      try {
        const existing = await getRoommateRequestById(roommateDb, requestId);
        if (!existing) return res.status(404).json({ error: 'Request not found.' });
        if (existing.receiver_id !== userId) {
          return res.status(403).json({ error: 'Only the recipient can respond to this request.' });
        }
        if (existing.status !== 'pending') {
          return res.status(409).json({ error: 'This request has already been responded to.' });
        }
        const updated = await updateRoommateRequestStatus(roommateDb, requestId, status);
        if (!updated) {
          return res.status(409).json({ error: 'This request has already been responded to.' });
        }
        return res.json({ success: true, request: updated });
      } catch (err) {
        console.warn('[roommates] PATCH /requests DB error:', errorMessage(err));
        return res.status(500).json({ error: 'Failed to update connection request.' });
      }
    }

    const existing = inMemoryRequests.find((r) => r.request_id === requestId);
    if (!existing) return res.status(404).json({ error: 'Request not found.' });
    if (existing.receiver_id !== userId) {
      return res.status(403).json({ error: 'Only the recipient can respond to this request.' });
    }
    if (existing.status !== 'pending') {
      return res.status(409).json({ error: 'This request has already been responded to.' });
    }
    existing.status = status;
    existing.updated_at = new Date().toISOString();
    return res.json({ success: true, request: existing });
  });

  // -------------------------------------------------------------------------
  // POST /api/roommates/:targetUserId/connect
  // Auth required. Sends an introduction outreach message to a candidate.
  // -------------------------------------------------------------------------
  router.post('/:targetUserId/connect', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) return res.status(401).json({ error: 'Authentication required.' });

    const targetUserId = parsePositiveInt(req.params.targetUserId);
    if (!targetUserId) return res.status(400).json({ error: 'Invalid targetUserId.' });
    if (targetUserId === userId) {
      return res.status(400).json({ error: 'You cannot send a roommate request to yourself.' });
    }

    const { message } = req.body || {};
    if (typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({ error: 'message is required.' });
    }
    if (message.trim().length > MAX_MESSAGE_LEN) {
      return res.status(400).json({ error: `message must be at most ${MAX_MESSAGE_LEN} characters.` });
    }

    const cleanMessage = message.trim();

    if (roommateDb) {
      try {
        const [targetPref] = await getRoommatePreferencesByUserIds(roommateDb, [targetUserId]);
        if (!targetPref || targetPref.is_seeking !== true) {
          return res.status(404).json({ error: 'Roommate candidate not found or not currently seeking.' });
        }
        const existingPending = await getPendingRoommateRequest(roommateDb, userId, targetUserId);
        if (existingPending) {
          return res.status(409).json({ error: 'You already have a pending connection request to this student.' });
        }
        const request = await createRoommateRequest(roommateDb, userId, targetUserId, cleanMessage);
        return res.status(201).json({ success: true, request });
      } catch (err) {
        const { code, message } = err as { code?: string; message?: string };
        if (code === '23505' || message?.includes('uq_roommate_pending_request')) {
          return res.status(409).json({ error: 'You already have a pending connection request to this student.' });
        }
        console.warn('[roommates] POST /connect DB error:', errorMessage(err));
        return res.status(500).json({ error: 'Failed to send connection request.' });
      }
    }

    const targetPref = inMemoryPrefs.get(targetUserId);
    if (!targetPref || targetPref.is_seeking !== true) {
      return res.status(404).json({ error: 'Roommate candidate not found or not currently seeking.' });
    }
    const dupPending = inMemoryRequests.find(
      (r) => r.sender_id === userId && r.receiver_id === targetUserId && r.status === 'pending'
    );
    if (dupPending) {
      return res.status(409).json({ error: 'You already have a pending connection request to this student.' });
    }

    const now = new Date().toISOString();
    const request = {
      request_id: inMemoryRequestIdSeq++,
      sender_id: userId,
      receiver_id: targetUserId,
      message: cleanMessage,
      status: 'pending',
      created_at: now,
      updated_at: now,
    };
    inMemoryRequests.unshift(request);
    return res.status(201).json({ success: true, request });
  });

  return router;
}
