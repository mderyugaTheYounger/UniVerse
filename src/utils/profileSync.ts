/**
 * Pure helpers for ProfilePage hydration, legacy local-profile migration,
 * dirty-field preservation, and separate profile/roommate save coordination.
 */

import type { BaseUserProfile, RoommatePreferences, UserProfile } from '../types/profile';

/** Profile columns as returned by GET /api/users/me (all nullable, snake_case). */
export interface ServerUserProfile {
  display_name?: string | null;
  email?: string | null;
  major?: string | null;
  graduation_year?: number | string | null;
  degree_level?: string | null;
  gender_identity?: string | null;
  bio?: string | null;
  interests?: string | null;
  contact_preferred?: string | null;
  contact_phone?: string | null;
  contact_social_handle?: string | null;
  [column: string]: unknown;
}

/** Roommate preference row as returned by GET /api/roommates/me. */
export interface ServerRoommatePreference {
  is_seeking?: boolean | null;
  cleanliness?: string | null;
  sleep_schedule?: string | null;
  study_habit?: string | null;
  social_habit?: string | null;
  smoking_policy?: string | null;
  overnight_guests?: string | null;
  pet_policy?: string | null;
  budget_max?: number | null;
  move_in_term?: string | null;
  preferred_areas?: unknown;
  amenities?: unknown;
}

/** The signed-in user as held by the app (Google profile fields). */
interface CurrentUser {
  email?: string | null;
  display_name?: string | null;
  fullName?: string | null;
}

const SERVER_PROFILE_COLUMNS = [
  'bio',
  'interests',
  'graduation_year',
  'major',
  'degree_level',
  'gender_identity',
  'contact_preferred',
  'contact_phone',
  'contact_social_handle',
];

export function mapCleanlinessFromDb(val: unknown): RoommatePreferences['cleanliness'] {
  if (val === 'neat') return 'Neat & Organized';
  if (val === 'relaxed') return 'Relaxed';
  return 'Moderate';
}

export function mapSleepFromDb(val: unknown): RoommatePreferences['sleepSchedule'] {
  if (val === 'early_bird') return 'Early Bird';
  if (val === 'night_owl') return 'Night Owl';
  return 'Flexible';
}

/**
 * Returns true if the server profile has at least one populated profile column.
 * When false, the user has not saved extended profile data on the server yet.
 */
export function hasServerProfileData(serverUser: ServerUserProfile | null | undefined): boolean {
  if (!serverUser || typeof serverUser !== 'object') return false;
  return SERVER_PROFILE_COLUMNS.some(
    (col) => serverUser[col] !== null && serverUser[col] !== undefined && serverUser[col] !== ''
  );
}

/**
 * Returns true if the local profile holds any user-entered data worth migrating
 * to an empty server profile.
 */
export function hasLocalProfileToMigrate(
  localProfile: Pick<UserProfile, 'base'> | null | undefined,
  currentUser?: CurrentUser | null,
): boolean {
  const base = localProfile?.base;
  if (!base) return false;
  const googleName = currentUser?.display_name || currentUser?.fullName || '';
  const hasCustomName = Boolean(base.displayName && base.displayName !== googleName);
  return Boolean(
    hasCustomName ||
      base.major ||
      base.gradYear ||
      base.genderIdentity ||
      base.bio ||
      base.interests ||
      base.contact?.phone ||
      base.contact?.socialHandle ||
      (base.contact?.preferred && base.contact.preferred !== 'email') ||
      (base.degreeLevel && base.degreeLevel !== 'Undergraduate')
  );
}

export function buildUserProfileUpdatePayload(profile?: Pick<UserProfile, 'base'> | null) {
  const base: Partial<BaseUserProfile> = profile?.base || {};
  return {
    display_name: base.displayName,
    major: base.major || null,
    degree_level: base.degreeLevel || null,
    gender_identity: base.genderIdentity || null,
    bio: base.bio || null,
    interests: base.interests || null,
    graduation_year: base.gradYear ? Number(base.gradYear) || null : null,
    contact_preferred: base.contact?.preferred || null,
    contact_phone: base.contact?.phone || null,
    contact_social_handle: base.contact?.socialHandle || null,
  };
}

/**
 * Merges server profile + roommate preference into the local UserProfile state:
 * - Dirty fields edited during loading are never overwritten.
 * - NULL/undefined server fields preserve existing local values.
 * - A custom local displayName is never replaced by the Google account name.
 */
export function mergeServerProfile({
  localProfile,
  serverUser,
  serverPref,
  currentUser,
  dirtyFields = new Set<string>(),
}: {
  localProfile: UserProfile;
  serverUser?: ServerUserProfile | null;
  serverPref?: ServerRoommatePreference | null;
  currentUser?: CurrentUser | null;
  dirtyFields?: Set<string>;
}): UserProfile {
  const prevBase = localProfile.base;
  const prevPrefs = localProfile.preferences;
  const isDirty = (key: string) => dirtyFields.has(key);

  const googleName = currentUser?.display_name || currentUser?.fullName || '';
  const serverHasData = hasServerProfileData(serverUser);

  let nextDisplayName = prevBase.displayName;
  if (!isDirty('base.displayName') && serverUser?.display_name != null) {
    const hasCustomLocalName = Boolean(
      prevBase.displayName && prevBase.displayName !== googleName
    );
    const serverStillHasGoogleName = serverUser.display_name === googleName;
    if (!serverHasData && hasCustomLocalName) {
      nextDisplayName = prevBase.displayName;
    } else if (hasCustomLocalName && serverStillHasGoogleName) {
      nextDisplayName = prevBase.displayName;
    } else {
      nextDisplayName = serverUser.display_name;
    }
  }

  // Server values arrive as untyped JSON, so they are trusted to match the local field's type.
  const pickBase = <T>(dirtyKey: string, serverVal: unknown, localVal: T): T => {
    if (isDirty(dirtyKey)) return localVal;
    return serverVal !== null && serverVal !== undefined ? (serverVal as T) : localVal;
  };

  const signedInEmail = currentUser?.email || serverUser?.email;

  const nextBase = {
    ...prevBase,
    displayName: nextDisplayName,
    campusEmail: signedInEmail || pickBase('base.campusEmail', serverUser?.email, prevBase.campusEmail),
    major: pickBase('base.major', serverUser?.major, prevBase.major),
    gradYear: isDirty('base.gradYear')
      ? prevBase.gradYear
      : serverUser?.graduation_year !== null && serverUser?.graduation_year !== undefined
        ? String(serverUser.graduation_year)
        : prevBase.gradYear,
    degreeLevel: pickBase('base.degreeLevel', serverUser?.degree_level, prevBase.degreeLevel),
    genderIdentity: pickBase(
      'base.genderIdentity',
      serverUser?.gender_identity,
      prevBase.genderIdentity
    ),
    bio: pickBase('base.bio', serverUser?.bio, prevBase.bio),
    interests: pickBase('base.interests', serverUser?.interests, prevBase.interests ?? ''),
    contact: {
      preferred: pickBase(
        'base.contact.preferred',
        serverUser?.contact_preferred,
        prevBase.contact.preferred
      ),
      phone: pickBase('base.contact.phone', serverUser?.contact_phone, prevBase.contact.phone),
      socialHandle: pickBase(
        'base.contact.socialHandle',
        serverUser?.contact_social_handle,
        prevBase.contact.socialHandle
      ),
    },
  };

  const pickPref = <T>(dirtyKey: string, serverVal: unknown, localVal: T): T => {
    if (isDirty(dirtyKey)) return localVal;
    return serverVal !== null && serverVal !== undefined ? (serverVal as T) : localVal;
  };

  const nextPreferences = serverPref
    ? {
        ...prevPrefs,
        isSeekingRoommate: isDirty('preferences.isSeekingRoommate')
          ? prevPrefs.isSeekingRoommate
          : typeof serverPref.is_seeking === 'boolean'
            ? serverPref.is_seeking
            : prevPrefs.isSeekingRoommate,
        cleanliness: isDirty('preferences.cleanliness')
          ? prevPrefs.cleanliness
          : serverPref.cleanliness != null
            ? mapCleanlinessFromDb(serverPref.cleanliness)
            : prevPrefs.cleanliness,
        sleepSchedule: isDirty('preferences.sleepSchedule')
          ? prevPrefs.sleepSchedule
          : serverPref.sleep_schedule != null
            ? mapSleepFromDb(serverPref.sleep_schedule)
            : prevPrefs.sleepSchedule,
        studyHabit: pickPref('preferences.studyHabit', serverPref.study_habit, prevPrefs.studyHabit),
        socialHabit: pickPref(
          'preferences.socialHabit',
          serverPref.social_habit,
          prevPrefs.socialHabit
        ),
        smoking: pickPref('preferences.smoking', serverPref.smoking_policy, prevPrefs.smoking),
        overnightGuests: pickPref(
          'preferences.overnightGuests',
          serverPref.overnight_guests,
          prevPrefs.overnightGuests
        ),
        petPolicy: pickPref('preferences.petPolicy', serverPref.pet_policy, prevPrefs.petPolicy),
        budgetMax: pickPref('preferences.budgetMax', serverPref.budget_max, prevPrefs.budgetMax),
        moveInTerm: pickPref(
          'preferences.moveInTerm',
          serverPref.move_in_term,
          prevPrefs.moveInTerm
        ),
        preferredAreas: isDirty('preferences.preferredAreas')
          ? prevPrefs.preferredAreas
          : Array.isArray(serverPref.preferred_areas)
            ? serverPref.preferred_areas
            : prevPrefs.preferredAreas,
        amenities: isDirty('preferences.amenities')
          ? prevPrefs.amenities
          : Array.isArray(serverPref.amenities)
            ? serverPref.amenities
            : prevPrefs.amenities,
      }
    : prevPrefs;

  return {
    base: nextBase,
    preferences: nextPreferences,
    get roommatePreferences() {
      return this.preferences;
    },
  };
}

/**
 * Coordinates saving the universal profile and syncing roommate preferences
 * as separate operations so a roommate sync failure does not mask a successful
 * profile save (or falsely claim both succeeded).
 */
type StatusError = { status?: number; message?: string } | null | undefined;

export async function syncProfileAndRoommate({
  saveUserProfileFn,
  saveRoommatePrefFn,
}: {
  saveUserProfileFn: () => Promise<unknown>;
  saveRoommatePrefFn: () => Promise<unknown>;
}) {
  try {
    await saveUserProfileFn();
  } catch (e) {
    const err = e as StatusError;
    return {
      profileSaved: false,
      roommateSynced: false,
      authExpired: err?.status === 401 || err?.status === 403,
      profileError: err?.message || 'Failed to save profile.',
      roommateError: '',
    };
  }

  try {
    await saveRoommatePrefFn();
    return {
      profileSaved: true,
      roommateSynced: true,
      authExpired: false,
      profileError: '',
      roommateError: '',
    };
  } catch (e) {
    const err = e as StatusError;
    return {
      profileSaved: true,
      roommateSynced: false,
      authExpired: err?.status === 401 || err?.status === 403,
      profileError: '',
      roommateError:
        err?.message || 'Profile saved, but roommate preferences failed to sync.',
    };
  }
}
