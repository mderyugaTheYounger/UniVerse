import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUserProfileUpdatePayload,
  hasLocalProfileToMigrate,
  hasServerProfileData,
  mergeServerProfile,
  syncProfileAndRoommate,
} from './profileSync.ts';
import { loadUserProfile } from '../types/profile.ts';

test('NULL server profile migration preserves local values, custom displayName, and flags migration', () => {
  const currentUser = { user_id: 42, display_name: 'Google Name', email: 'a@charlotte.edu' };
  const localProfile = loadUserProfile(currentUser);
  localProfile.base.displayName = 'Custom Nickname';
  localProfile.base.major = 'Computer Science';
  localProfile.base.gradYear = '2027';
  localProfile.base.bio = 'Saved locally before deploy';
  localProfile.base.interests = 'Hiking, Chess';
  localProfile.base.contact.phone = '704-555-0123';

  const serverUser = {
    user_id: 42,
    display_name: 'Google Name',
    email: 'a@charlotte.edu',
    bio: null,
    interests: null,
    graduation_year: null,
    major: null,
    degree_level: null,
    gender_identity: null,
    contact_preferred: null,
    contact_phone: null,
    contact_social_handle: null,
  };

  assert.equal(hasServerProfileData(serverUser), false);
  const merged = mergeServerProfile({ localProfile, serverUser, serverPref: null, currentUser });

  assert.equal(merged.base.displayName, 'Custom Nickname');
  assert.equal(merged.base.major, 'Computer Science');
  assert.equal(merged.base.gradYear, '2027');
  assert.equal(merged.base.bio, 'Saved locally before deploy');
  assert.equal(merged.base.interests, 'Hiking, Chess');
  assert.equal(merged.base.contact.phone, '704-555-0123');
  assert.equal(hasLocalProfileToMigrate(merged, currentUser), true);

  const payload = buildUserProfileUpdatePayload(merged);
  assert.equal(payload.display_name, 'Custom Nickname');
  assert.equal(payload.major, 'Computer Science');
  assert.equal(payload.graduation_year, 2027);
});

test('partial server data uses non-null server values and preserves local values for NULL fields', () => {
  const currentUser = { user_id: 7, display_name: 'Google Student', email: 's@charlotte.edu' };
  const localProfile = loadUserProfile(currentUser);
  localProfile.base.major = 'Local Major';
  localProfile.base.bio = 'Local Bio';
  localProfile.base.contact.socialHandle = '@local_handle';

  const serverUser = {
    display_name: 'Saved Server Name',
    email: 's@charlotte.edu',
    major: 'Data Science',
    bio: null,
    interests: 'Robotics',
    graduation_year: 2028,
    degree_level: null,
    gender_identity: null,
    contact_preferred: null,
    contact_phone: null,
    contact_social_handle: null,
  };

  assert.equal(hasServerProfileData(serverUser), true);
  const merged = mergeServerProfile({ localProfile, serverUser, serverPref: null, currentUser });

  assert.equal(merged.base.displayName, 'Saved Server Name');
  assert.equal(merged.base.major, 'Data Science');
  assert.equal(merged.base.interests, 'Robotics');
  assert.equal(merged.base.gradYear, '2028');
  assert.equal(merged.base.bio, 'Local Bio');
  assert.equal(merged.base.contact.socialHandle, '@local_handle');
});

test('empty server and local profile yields clean defaults without migration', () => {
  const currentUser = { user_id: 9, display_name: 'New Student', email: 'new@charlotte.edu' };
  const localProfile = loadUserProfile(currentUser);
  const serverUser = {
    display_name: 'New Student',
    email: 'new@charlotte.edu',
    bio: null,
    interests: null,
    graduation_year: null,
    major: null,
    degree_level: null,
    gender_identity: null,
    contact_preferred: null,
    contact_phone: null,
    contact_social_handle: null,
  };

  const merged = mergeServerProfile({ localProfile, serverUser, serverPref: null, currentUser });
  assert.equal(merged.base.displayName, 'New Student');
  assert.equal(merged.base.major, '');
  assert.equal(merged.base.bio, '');
  assert.equal(hasLocalProfileToMigrate(merged, currentUser), false);
});

test('edits made during slow loading are preserved by dirtyFields', () => {
  const currentUser = { user_id: 5, display_name: 'Student', email: 'st@charlotte.edu' };
  const localProfile = loadUserProfile(currentUser);
  localProfile.base.displayName = 'Edited While Loading';
  localProfile.base.major = 'Edited Major';
  localProfile.preferences.budgetMax = 1100;

  const dirtyFields = new Set(['base.displayName', 'base.major', 'preferences.budgetMax']);
  const serverUser = {
    display_name: 'Stale Server Name',
    email: 'st@charlotte.edu',
    major: 'Old Server Major',
    bio: 'Server Bio',
  };
  const serverPref = {
    is_seeking: true,
    budget_max: 750,
    cleanliness: 'neat',
  };

  const merged = mergeServerProfile({
    localProfile,
    serverUser,
    serverPref,
    currentUser,
    dirtyFields,
  });

  assert.equal(merged.base.displayName, 'Edited While Loading');
  assert.equal(merged.base.major, 'Edited Major');
  assert.equal(merged.base.bio, 'Server Bio');
  assert.equal(merged.preferences.budgetMax, 1100);
  assert.equal(merged.preferences.isSeekingRoommate, true);
});

test('roommate sync failure reports profileSaved=true and roommateSynced=false separately', async () => {
  const result = await syncProfileAndRoommate({
    saveUserProfileFn: async () => ({ success: true }),
    saveRoommatePrefFn: async () => {
      throw Object.assign(new Error('Roommate DB unavailable'), { status: 503 });
    },
  });

  assert.equal(result.profileSaved, true);
  assert.equal(result.roommateSynced, false);
  assert.equal(result.authExpired, false);
  assert.match(result.roommateError, /Roommate DB unavailable/);
});

test('account switching isolates user profiles via user-scoped localStorage keys', () => {
  const store = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: unknown) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
  } as unknown as Storage;

  store.set(
    'universe_user_profile_101',
    JSON.stringify({ base: { displayName: 'User One', major: 'Biology' }, preferences: {} })
  );

  const user1 = loadUserProfile({ user_id: 101, email: 'u1@charlotte.edu' });
  const user2 = loadUserProfile({ user_id: 102, email: 'u2@charlotte.edu', display_name: 'User Two' });

  assert.equal(user1.base.displayName, 'User One');
  assert.equal(user1.base.major, 'Biology');
  assert.equal(user2.base.displayName, 'User Two');
  assert.equal(user2.base.major, '');

  delete (globalThis as { localStorage?: Storage }).localStorage;
});

test('mergeServerProfile overrides stale local campusEmail with signed-in currentUser email', () => {
  const currentUser = { user_id: 7, display_name: 'Student', email: 'auth@charlotte.edu' };
  const localProfile = loadUserProfile(currentUser);
  localProfile.base.campusEmail = 'stale@uncc.edu';

  const merged = mergeServerProfile({
    localProfile,
    serverUser: { display_name: 'Student' },
    serverPref: null,
    currentUser,
    dirtyFields: new Set(['base.campusEmail']),
  });
  assert.equal(merged.base.campusEmail, 'auth@charlotte.edu');
});
