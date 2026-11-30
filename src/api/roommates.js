import { mapCleanlinessToDb, mapSleepScheduleToDb } from '../types/profile';

const API_BASE = '/api/roommates';

export function getAuthToken() {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem('universe_auth_token') || null;
}

function authHeaders(extra = {}) {
  const token = getAuthToken();
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parseJsonOrThrow(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

/**
 * Converts a client UserProfile ({ base, preferences }) into the /api/roommates/me payload.
 */
export function buildRoommateSyncPayload(userProfile) {
  const base = userProfile?.base || {};
  const prefs = userProfile?.preferences || {};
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
    interests: amenities.length > 0 ? amenities.join(', ') : null,
  };
}

export async function fetchRoommates(filters = {}) {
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
  const res = await fetch(`${API_BASE}${qs ? `?${qs}` : ''}`, {
    headers: authHeaders(),
  });
  return parseJsonOrThrow(res);
}

export async function fetchMyRoommatePreference() {
  const res = await fetch(`${API_BASE}/me`, { headers: authHeaders() });
  return parseJsonOrThrow(res);
}

export async function saveMyRoommatePreference(payload) {
  const res = await fetch(`${API_BASE}/me`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function fetchSavedRoommates() {
  const res = await fetch(`${API_BASE}/saved`, { headers: authHeaders() });
  return parseJsonOrThrow(res);
}

export async function saveRoommateProfile(targetUserId) {
  const res = await fetch(`${API_BASE}/saved/${encodeURIComponent(targetUserId)}`, {
    method: 'POST',
    headers: authHeaders(),
  });
  return parseJsonOrThrow(res);
}

export async function removeSavedRoommateProfile(targetUserId) {
  const res = await fetch(`${API_BASE}/saved/${encodeURIComponent(targetUserId)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  return parseJsonOrThrow(res);
}

export async function sendRoommateConnectRequest(targetUserId, message) {
  const res = await fetch(`${API_BASE}/${encodeURIComponent(targetUserId)}/connect`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ message }),
  });
  return parseJsonOrThrow(res);
}

export async function fetchRoommateRequests() {
  const res = await fetch(`${API_BASE}/requests`, { headers: authHeaders() });
  return parseJsonOrThrow(res);
}

export async function respondToRoommateRequest(requestId, status) {
  const res = await fetch(`${API_BASE}/requests/${encodeURIComponent(requestId)}`, {
    method: 'PATCH',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ status }),
  });
  return parseJsonOrThrow(res);
}
