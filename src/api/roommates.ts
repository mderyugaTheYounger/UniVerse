import { mapCleanlinessToDb, mapSleepScheduleToDb } from '../types/profile';
import type { UserProfile } from '../types/profile';
import type { RoommateCandidateFilters } from '../data/mockRoommateData';
import { apiJson } from './http.ts';

const API_BASE = '/api/roommates';

/**
 * Converts a client UserProfile ({ base, preferences }) into the /api/roommates/me payload.
 */
export function buildRoommateSyncPayload(userProfile?: Partial<UserProfile> | null) {
  const base: Partial<UserProfile['base']> = userProfile?.base || {};
  const prefs: Partial<UserProfile['preferences']> = userProfile?.preferences || {};
  const preferredAreas = Array.isArray(prefs.preferredAreas) ? prefs.preferredAreas : [];
  const amenities = Array.isArray(prefs.amenities) ? prefs.amenities : [];

  return {
    is_seeking: Boolean(prefs.isSeekingRoommate),
    budget_max: Number(prefs.budgetMax) || 850,
    sleep_schedule: mapSleepScheduleToDb(prefs.sleepSchedule || 'Flexible'),
    cleanliness: mapCleanlinessToDb(prefs.cleanliness || 'Moderate'),
    pets_ok: prefs.petPolicy !== 'No pets',
    smoking_ok: prefs.smoking === 'Yes',
    pet_policy: prefs.petPolicy || 'Pet friendly',
    smoking_policy: prefs.smoking || 'No',
    study_habit: prefs.studyHabit || null,
    social_habit: prefs.socialHabit || null,
    overnight_guests: prefs.overnightGuests || null,
    move_in_term: prefs.moveInTerm || null,
    preferred_areas: preferredAreas,
    housing_preference: preferredAreas.join(', ') || null,
    amenities,
    major: base.major || null,
    degree_level: base.degreeLevel || 'Undergraduate',
    graduation_year: base.gradYear ? Number(base.gradYear) || null : null,
    bio: base.bio || null,
    interests: base.interests || null,
  };
}

export async function fetchRoommates(filters: RoommateCandidateFilters = {}) {
  const params = new URLSearchParams();
  if (filters.searchQuery?.trim()) params.set('q', filters.searchQuery.trim());
  if (filters.maxBudget) params.set('maxBudget', String(filters.maxBudget));
  if (filters.sleepSchedule && filters.sleepSchedule !== 'all') {
    params.set('sleepSchedule', filters.sleepSchedule);
  }
  if (filters.cleanliness && filters.cleanliness !== 'all') {
    params.set('cleanliness', filters.cleanliness);
  }
  if (filters.petsOnly) params.set('petsOk', 'true');
  if (filters.nonSmokingOnly) params.set('smokingOk', 'false');

  const qs = params.toString();
  return apiJson(`${API_BASE}${qs ? `?${qs}` : ''}`);
}

export async function fetchMyRoommatePreference() {
  return apiJson(`${API_BASE}/me`);
}

export async function saveMyRoommatePreference(payload: ReturnType<typeof buildRoommateSyncPayload>) {
  return apiJson(`${API_BASE}/me`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function fetchSavedRoommates() {
  return apiJson(`${API_BASE}/saved`);
}

export async function saveRoommateProfile(targetUserId: number | string) {
  return apiJson(`${API_BASE}/saved/${encodeURIComponent(targetUserId)}`, {
    method: 'POST',
  });
}

export async function removeSavedRoommateProfile(targetUserId: number | string) {
  return apiJson(`${API_BASE}/saved/${encodeURIComponent(targetUserId)}`, {
    method: 'DELETE',
  });
}

export async function sendRoommateConnectRequest(targetUserId: number | string, message?: string) {
  return apiJson(`${API_BASE}/${encodeURIComponent(targetUserId)}/connect`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}

export async function fetchRoommateRequests() {
  return apiJson(`${API_BASE}/requests`);
}

export async function respondToRoommateRequest(requestId: number | string, status: string) {
  return apiJson(`${API_BASE}/requests/${encodeURIComponent(requestId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}
