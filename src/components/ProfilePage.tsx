import { useState, useEffect, useRef } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import './ProfilePage.css';
import ProfilePictureEditor from './ProfilePictureEditor';
import { apiFetch } from '../api/http';
import {
  buildRoommateSyncPayload,
  fetchMyRoommatePreference,
  saveMyRoommatePreference,
} from '../api/roommates';
import {
  buildUserProfileUpdatePayload,
  hasLocalProfileToMigrate,
  hasServerProfileData,
  mergeServerProfile,
  syncProfileAndRoommate,
} from '../utils/profileSync';
import {
  clearUserProfile,
  loadUserProfile,
  saveUserProfile,
  DEGREE_LEVEL_OPTIONS,
  CONTACT_PREFERENCE_OPTIONS,
  CLEANLINESS_OPTIONS,
  SLEEP_SCHEDULE_OPTIONS,
  STUDY_HABIT_OPTIONS,
  SOCIAL_HABIT_OPTIONS,
  SMOKING_OPTIONS,
  OVERNIGHT_GUEST_OPTIONS,
  PET_POLICY_OPTIONS,
  AVAILABLE_CAMPUS_AREAS,
  AVAILABLE_AMENITIES,
} from '../types/profile';
import type { BaseUserProfile, RoommatePreferences, UserContact, UserProfile } from '../types/profile';
import type { ServerRoommatePreference } from '../utils/profileSync';
import type { AppUser } from '../types/user';

/** Thrown values carrying an HTTP status (ApiError, or the Error built in persistUserProfileToServer). */
type StatusError = { status?: number; message?: string } | null | undefined;

interface ProfilePageProps {
  currentUser?: AppUser | null;
  isSeekingRoommate?: boolean;
  onLogout?: () => void;
  onAccountDeleted?: () => void;
  onNavigateToLanding?: () => void;
  onNavigateToCatalog?: () => void;
  onNavigateToRoommates?: () => void;
  onNavigateToMap?: () => void;
  onNavigateToForum?: () => void;
  onNavigateToSignIn?: () => void;
}

/**
 * ProfilePage Component
 *
 * Provides student profile management with strict separation between universal
 * academic attributes (BaseUserProfile) and dynamic roommate preferences (RoommatePreferences).
 */
function withAuthoritativeEmail(loaded: UserProfile, user: AppUser | null | undefined): UserProfile {
  if (!user?.email) return loaded;
  return {
    ...loaded,
    base: {
      ...loaded.base,
      campusEmail: user.email,
    },
  };
}

export default function ProfilePage({
  currentUser,
  onLogout,
  onAccountDeleted,
  onNavigateToLanding,
  onNavigateToCatalog,
  onNavigateToRoommates,
  onNavigateToMap,
  onNavigateToForum,
  onNavigateToSignIn,
}: ProfilePageProps) {
  // Initialize state cleanly from user-scoped localStorage cache as initial/fallback state
  const [profile, setProfile] = useState(() =>
    withAuthoritativeEmail(loadUserProfile(currentUser), currentUser)
  );
  const [showSaveSuccess, setShowSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [roommateSyncError, setRoommateSyncError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [privacyError, setPrivacyError] = useState('');
  const [prevUser, setPrevUser] = useState(currentUser);
  const dirtyFieldsRef = useRef(new Set<string>());
  const requestSeqRef = useRef(0);

  // Sync if currentUser context updates from auth session without effect cascade
  if (currentUser !== prevUser) {
    setPrevUser(currentUser);
    setProfile(withAuthoritativeEmail(loadUserProfile(currentUser), currentUser));
    setSaveError('');
    setRoommateSyncError('');
    setShowSaveSuccess(false);
  }

  // Hydrate from server (/api/users/me/profile + /api/roommates/me); fall back to user-scoped localStorage on failure
  useEffect(() => {
    dirtyFieldsRef.current.clear();
    const reqId = ++requestSeqRef.current;
    if (!currentUser) return;
    let cancelled = false;
    const userId = currentUser?.user_id ?? currentUser?.id;

    async function loadFromServer() {
      try {
        const [userRes, prefData] = await Promise.all([
          apiFetch('/api/users/me/profile'),
          fetchMyRoommatePreference().catch((e: unknown) => {
            const err = e as StatusError;
            if (err?.status === 401 || err?.status === 403) throw e;
            return null;
          }) as Promise<{ preference?: ServerRoommatePreference } | null>,
        ]);

        if (cancelled || reqId !== requestSeqRef.current) return;
        if (userRes.status === 401 || userRes.status === 403) {
          setSaveError('Your session has expired. Please sign in again.');
          return;
        }
        if (!userRes.ok) {
          return; // Keep user-scoped localStorage fallback
        }

        const userData = await userRes.json();
        const serverUser = userData?.profile;
        const serverPref = prefData?.preference;
        if (!serverUser || cancelled || reqId !== requestSeqRef.current) return;

        let profileToMigrate: UserProfile | null = null;
        setProfile((prev) => {
          const merged = mergeServerProfile({
            localProfile: prev,
            serverUser,
            serverPref,
            currentUser,
            dirtyFields: dirtyFieldsRef.current,
          });
          saveUserProfile(merged, userId);

          if (!hasServerProfileData(serverUser) && hasLocalProfileToMigrate(merged, currentUser)) {
            profileToMigrate = merged;
          }
          return merged;
        });

        // One-time migration: if the server profile was empty and local data existed, upload it once
        if (profileToMigrate && !cancelled && reqId === requestSeqRef.current) {
          await apiFetch('/api/users/me/profile', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(buildUserProfileUpdatePayload(profileToMigrate)),
          }).catch(() => {
            // Non-fatal: local data remains preserved in state and user-scoped localStorage
          });
        }
      } catch (e) {
        const err = e as StatusError;
        if (cancelled || reqId !== requestSeqRef.current) return;
        if (err?.status === 401 || err?.status === 403) {
          setSaveError('Your session has expired. Please sign in again.');
        }
        // Otherwise keep user-scoped localStorage fallback
      }
    }

    loadFromServer();
    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  // Handlers for Universal Base Attributes
  const handleBaseChange = <K extends keyof BaseUserProfile>(field: K, value: BaseUserProfile[K]) => {
    dirtyFieldsRef.current.add(`base.${field}`);
    setProfile((prev) => ({
      ...prev,
      base: {
        ...prev.base,
        [field]: value,
      },
    }));
  };

  const handleContactChange = <K extends keyof UserContact>(field: K, value: UserContact[K]) => {
    dirtyFieldsRef.current.add(`base.contact.${field}`);
    setProfile((prev) => ({
      ...prev,
      base: {
        ...prev.base,
        contact: {
          ...prev.base.contact,
          [field]: value,
        },
      },
    }));
  };

  // Handlers for Roommate Preferences
  const handleRoommateToggle = (e: ChangeEvent<HTMLInputElement>) => {
    const isSeeking = e.target.checked;
    dirtyFieldsRef.current.add('preferences.isSeekingRoommate');
    const updated = withAuthoritativeEmail(
      {
        ...profile,
        preferences: {
          ...profile.preferences,
          isSeekingRoommate: isSeeking,
        },
      },
      currentUser
    );
    setProfile(updated);
    // Persist immediately to user-scoped localStorage and dispatch profileUpdated event for instant navbar sync
    saveUserProfile(updated, currentUser?.user_id ?? currentUser?.id);
    if (currentUser) {
      saveMyRoommatePreference(buildRoommateSyncPayload(updated)).catch((e: unknown) => {
        const err = e as StatusError;
        setRoommateSyncError(
          `Roommate sync failed: ${err?.message || 'Unable to sync roommate status.'}`
        );
      });
    }
  };

  const handlePreferenceChange = <K extends keyof RoommatePreferences>(field: K, value: RoommatePreferences[K]) => {
    dirtyFieldsRef.current.add(`preferences.${field}`);
    setProfile((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        [field]: value,
      },
    }));
  };

  const handleAreaToggle = (area: string) => {
    dirtyFieldsRef.current.add('preferences.preferredAreas');
    setProfile((prev) => {
      const currentAreas = prev.preferences.preferredAreas || [];
      const nextAreas = currentAreas.includes(area)
        ? currentAreas.filter((a) => a !== area)
        : [...currentAreas, area];
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          preferredAreas: nextAreas,
        },
      };
    });
  };

  const handleAmenityToggle = (amenity: string) => {
    dirtyFieldsRef.current.add('preferences.amenities');
    setProfile((prev) => {
      const currentAmenities = prev.preferences.amenities || [];
      const nextAmenities = currentAmenities.includes(amenity)
        ? currentAmenities.filter((a) => a !== amenity)
        : [...currentAmenities, amenity];
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          amenities: nextAmenities,
        },
      };
    });
  };

  const authoritativeCampusEmail = currentUser?.email || profile.base.campusEmail || '';
  const profileWithAuthEmail = withAuthoritativeEmail(profile, currentUser);

  const persistUserProfileToServer = async () => {
    const userRes = await apiFetch('/api/users/me/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildUserProfileUpdatePayload(profileWithAuthEmail)),
    });
    if (!userRes.ok) {
      const body = await userRes.json().catch(() => ({}));
      throw Object.assign(new Error(body?.error || `Failed to save profile (${userRes.status}).`), {
        status: userRes.status,
      });
    }
    return userRes.json();
  };

  const handleRetryRoommateSync = async () => {
    if (!currentUser) return;
    setRoommateSyncError('');
    setIsSaving(true);
    try {
      await saveMyRoommatePreference(buildRoommateSyncPayload(profile));
      setShowSaveSuccess(true);
    } catch (e) {
      const err = e as StatusError;
      if (err?.status === 401 || err?.status === 403) {
        setSaveError('Your session has expired. Please sign in again.');
      } else {
        setRoommateSyncError(
          `Profile saved, but roommate preferences failed to sync: ${err?.message || 'Try again.'}`
        );
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Save profile to both backend endpoints separately and preserve unsynced roommate changes on failure
  const handleSaveProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaveError('');
    setRoommateSyncError('');
    setShowSaveSuccess(false);

    const userId = currentUser?.user_id ?? currentUser?.id;
    const syncedProfile = withAuthoritativeEmail(profile, currentUser);
    if (syncedProfile !== profile) setProfile(syncedProfile);
    saveUserProfile(syncedProfile, userId);

    if (!currentUser) {
      setSaveError('Please sign in to save your profile to the server.');
      return;
    }

    setIsSaving(true);
    try {
      const result = await syncProfileAndRoommate({
        saveUserProfileFn: persistUserProfileToServer,
        saveRoommatePrefFn: () => saveMyRoommatePreference(buildRoommateSyncPayload(profile)),
      });

      if (result.authExpired) {
        setSaveError('Your session has expired. Please sign in again.');
        return;
      }

      if (!result.profileSaved) {
        setSaveError(result.profileError);
        return;
      }

      dirtyFieldsRef.current.clear();

      if (!result.roommateSynced) {
        setRoommateSyncError(
          `Your profile was saved, but roommate preferences failed to sync: ${result.roommateError}. Your roommate changes are preserved—click Retry Roommate Sync to try again.`
        );
        return;
      }

      setShowSaveSuccess(true);
      setTimeout(() => {
        setShowSaveSuccess(false);
      }, 4500);
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportData = async () => {
    setPrivacyError('');
    if (!currentUser) {
      setPrivacyError('Please sign in to export your data.');
      return;
    }
    setIsExporting(true);
    try {
      const res = await apiFetch('/api/users/me/export');
      if (res.status === 401 || res.status === 403) {
        setPrivacyError('Your session has expired. Please sign in again.');
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setPrivacyError(body?.error || `Failed to export data (${res.status}).`);
        return;
      }
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'universe-data-export.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setPrivacyError('Network error while exporting your data.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    setPrivacyError('');
    if (!currentUser) {
      setPrivacyError('Please sign in to delete your account.');
      return;
    }
    if (deleteConfirmText.trim() !== 'DELETE') {
      setPrivacyError('Type DELETE in the confirmation box to permanently delete your account.');
      return;
    }
    setIsDeletingAccount(true);
    try {
      const res = await apiFetch('/api/users/me', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation: 'DELETE' }),
      });
      if (res.status === 401 || res.status === 403) {
        setPrivacyError('Your session has expired. Please sign in again.');
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setPrivacyError(body?.error || `Failed to delete account (${res.status}).`);
        return;
      }
      const userId = currentUser?.user_id ?? currentUser?.id;
      clearUserProfile(userId);
      if (onAccountDeleted) {
        onAccountDeleted();
      } else if (onLogout) {
        onLogout();
      }
    } catch {
      setPrivacyError('Network error while deleting your account.');
    } finally {
      setIsDeletingAccount(false);
    }
  };

  // Reset to last saved state
  const handleResetForm = () => {
    setProfile(loadUserProfile(currentUser));
  };

  return (
    <div className="profile-page">
      {/* Top Header matching Charlotte standards */}
      <header className="profile-header">
        <div className="profile-header-left">
          <button
            type="button"
            className="profile-header-brand"
            onClick={onNavigateToLanding}
            title="Go to UniVerse Home"
          >
            UniVerse
          </button>
        </div>

        <nav className="profile-nav" aria-label="Student Profile Navigation">
          <button type="button" className="profile-nav-btn" onClick={onNavigateToLanding}>
            &larr; Back to Home
          </button>
          {onNavigateToCatalog && (
            <button type="button" className="profile-nav-btn" onClick={onNavigateToCatalog}>
              Course Catalog
            </button>
          )}
          {onNavigateToMap && (
            <button type="button" className="profile-nav-btn" onClick={onNavigateToMap}>
              Housing Map
            </button>
          )}
          {profile.preferences.isSeekingRoommate && onNavigateToRoommates && (
            <button type="button" className="profile-nav-btn" onClick={onNavigateToRoommates}>
              Roommate Finder
            </button>
          )}
          {onNavigateToForum && (
            <button type="button" className="profile-nav-btn" onClick={onNavigateToForum}>
              Forum
            </button>
          )}
          {currentUser ? (
            <button type="button" className="profile-nav-btn signout" onClick={onLogout}>
              Sign Out
            </button>
          ) : (
            onNavigateToSignIn && (
              <button type="button" className="profile-nav-btn" onClick={onNavigateToSignIn}>
                Sign In
              </button>
            )
          )}
        </nav>
      </header>

      {/* Identity Banner */}
      <section className="profile-banner">
        <div className="profile-banner-inner">
          <div className="profile-identity">
            <ProfilePictureEditor
              displayName={currentUser ? (profile.base.displayName || 'Charlotte Student') : 'Guest'}
              googleAvatarUrl={currentUser?.avatar_url}
              canEdit={Boolean(currentUser)}
            />
            <div className="profile-titles">
              <h1 data-page-title tabIndex={-1}>
                {currentUser ? (profile.base.displayName || 'Charlotte Student') : 'Student Profile'}
              </h1>
              <p className="profile-subline">
                {currentUser
                  ? `${authoritativeCampusEmail || 'Campus email not set'} \u2022 ${profile.base.degreeLevel || 'Student'} \u2022 Class of ${profile.base.gradYear || '2027'}`
                  : 'Sign in with your UNC Charlotte Google account to view and manage your profile.'}
              </p>
              {currentUser?.auth_provider === 'google' && (
                <span className="verified-badge">
                  Verified UNC Charlotte Google Account
                </span>
              )}
            </div>
          </div>

          {currentUser && (
            <div>
              {profile.preferences.isSeekingRoommate ? (
                <span className="status-pill status-pill-active">
                  &bull; Status: Actively searching for roommates
                </span>
              ) : (
                <span className="status-pill status-pill-inactive">
                  &bull; Status: Not looking for roommates
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Main Profile Form */}
      <main className="profile-container">
        {!currentUser ? (
          <section className="profile-card profile-auth-gate" aria-labelledby="profile-signin-heading">
            <div className="profile-card-header">
              <h2 id="profile-signin-heading" className="profile-card-title">
                Sign in to access your profile
              </h2>
              <p className="profile-card-desc">
                Your student profile, roommate preferences, and account data tools require an
                authenticated UNC Charlotte session.
              </p>
            </div>
            {onNavigateToSignIn && (
              <button type="button" className="save-profile-btn" onClick={onNavigateToSignIn}>
                Sign In / Create Account
              </button>
            )}
          </section>
        ) : (
          <>
        {saveError && (
          <div
            className="profile-error-alert"
            role="alert"
            style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fca5a5',
              color: '#991b1b',
              padding: '12px 16px',
              borderRadius: '6px',
              marginBottom: '16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>{saveError}</span>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setSaveError('')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}
            >
              &times;
            </button>
          </div>
        )}
        {roommateSyncError && (
          <div
            className="profile-error-alert"
            role="alert"
            style={{
              backgroundColor: '#fffbeb',
              border: '1px solid #fcd34d',
              color: '#92400e',
              padding: '12px 16px',
              borderRadius: '6px',
              marginBottom: '16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <span>{roommateSyncError}</span>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleRetryRoommateSync}
                disabled={isSaving}
                style={{ fontSize: '12px', padding: '4px 10px' }}
              >
                Retry Roommate Sync
              </button>
              <button
                type="button"
                aria-label="Dismiss roommate sync error"
                onClick={() => setRoommateSyncError('')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}
              >
                &times;
              </button>
            </div>
          </div>
        )}
        {showSaveSuccess && (
          <div className="profile-success-alert" role="status">
            <span>
              <strong>Success:</strong> Your universal student profile and living preferences have
              been saved to storage!
            </span>
            <button
              type="button"
              aria-label="Dismiss success message"
              onClick={() => setShowSaveSuccess(false)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}
            >
              &times;
            </button>
          </div>
        )}

        <form onSubmit={handleSaveProfile}>
          {/* SECTION 1: TOP SECTION (UNIVERSAL STUDENT INFO) */}
          <section className="profile-card" aria-labelledby="universal-student-info-heading">
            <div className="profile-card-header">
              <h2 id="universal-student-info-heading" className="profile-card-title">
                Universal Student Information
              </h2>
              <p className="profile-card-desc">
                Your standard UNC Charlotte student details. These are shared across all campus
                services and are visible even if you never look for a roommate.
              </p>
            </div>

            <div className="form-grid">
              <div className="form-field">
                <label htmlFor="displayName">Display Name</label>
                <input
                  id="displayName"
                  type="text"
                  placeholder="e.g. Maya Patel"
                  value={profile.base.displayName}
                  onChange={(e) => handleBaseChange('displayName', e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="campusEmail">Campus Email</label>
                <input
                  id="campusEmail"
                  type="email"
                  placeholder="Enter your UNC Charlotte email"
                  value={authoritativeCampusEmail}
                  onChange={(e) => handleBaseChange('campusEmail', e.target.value)}
                  readOnly={Boolean(currentUser?.email)}
                  aria-describedby="campusEmailHint"
                  required
                />
                <span id="campusEmailHint" className="field-hint">
                  Managed by your UNC Charlotte Google sign-in
                </span>
              </div>

              <div className="form-field">
                <label htmlFor="major">Major / Academic Program</label>
                <input
                  id="major"
                  type="text"
                  placeholder="e.g. Computer Science, Mechanical Engineering"
                  value={profile.base.major}
                  onChange={(e) => handleBaseChange('major', e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="gradYear">Graduation Year</label>
                <input
                  id="gradYear"
                  type="text"
                  placeholder="e.g. 2027"
                  value={profile.base.gradYear}
                  onChange={(e) => handleBaseChange('gradYear', e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="degreeLevel">Degree Level</label>
                <select
                  id="degreeLevel"
                  value={profile.base.degreeLevel}
                  onChange={(e) => handleBaseChange('degreeLevel', e.target.value as BaseUserProfile['degreeLevel'])}
                >
                  {DEGREE_LEVEL_OPTIONS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="genderIdentity">Gender Identity (Optional)</label>
                <input
                  id="genderIdentity"
                  type="text"
                  placeholder="e.g. Female, Male, Non-binary, Prefer not to say"
                  value={profile.base.genderIdentity}
                  onChange={(e) => handleBaseChange('genderIdentity', e.target.value)}
                />
              </div>

              <div className="form-field full-width">
                <label htmlFor="bio">Student Bio &amp; Campus Summary</label>
                <textarea
                  id="bio"
                  rows={3}
                  placeholder="Share a short bio, study interests, campus clubs, or academic goals..."
                  value={profile.base.bio}
                  onChange={(e) => handleBaseChange('bio', e.target.value)}
                />
              </div>

              <div className="form-field full-width">
                <label htmlFor="interests">Interests &amp; Hobbies</label>
                <input
                  id="interests"
                  type="text"
                  placeholder="e.g. Hiking, Intramural soccer, Board games (comma-separated)"
                  value={profile.base.interests || ''}
                  onChange={(e) => handleBaseChange('interests', e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="contactPreferred">Preferred Contact Channel</label>
                <select
                  id="contactPreferred"
                  value={profile.base.contact.preferred}
                  onChange={(e) => handleContactChange('preferred', e.target.value as UserContact['preferred'])}
                >
                  {CONTACT_PREFERENCE_OPTIONS.map((pref) => (
                    <option key={pref} value={pref}>
                      {pref.charAt(0).toUpperCase() + pref.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="contactPhone">Phone Number (Optional)</label>
                <input
                  id="contactPhone"
                  type="text"
                  placeholder="e.g. (704) 555-0199"
                  value={profile.base.contact.phone || ''}
                  onChange={(e) => handleContactChange('phone', e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="socialHandle">Social Handle / LinkedIn (Optional)</label>
                <input
                  id="socialHandle"
                  type="text"
                  placeholder="e.g. @maya_uncc or linkedin.com/in/maya"
                  value={profile.base.contact.socialHandle || ''}
                  onChange={(e) => handleContactChange('socialHandle', e.target.value)}
                />
              </div>
            </div>
          </section>

          {/* SECTION 2: ROOMMATE OPT-IN TOGGLE BANNER */}
          <section className="roommate-toggle-banner" aria-labelledby="roommate-toggle-heading">
            <div className="roommate-toggle-inner">
              <div className="roommate-toggle-info">
                <h2 id="roommate-toggle-heading">Are you looking for off-campus roommates?</h2>
                <p>
                  Enable this toggle to publish your living preferences to the Charlotte Student
                  Roommate Directory. When turned off, your preferences are saved privately and
                  your profile is excluded from public search results.
                </p>
                <div>
                  {profile.preferences.isSeekingRoommate ? (
                    <span className="status-pill status-pill-active">
                      Status: Actively searching for roommates
                    </span>
                  ) : (
                    <span className="status-pill status-pill-inactive">
                      Status: Not looking for roommates
                    </span>
                  )}
                </div>
              </div>

              <div className="toggle-switch-wrapper">
                <label className="switch" htmlFor="roommateSeekingToggle" aria-label="Toggle roommate search">
                  <input
                    id="roommateSeekingToggle"
                    type="checkbox"
                    checked={profile.preferences.isSeekingRoommate}
                    onChange={handleRoommateToggle}
                  />
                  <span className="slider"></span>
                </label>
              </div>
            </div>
          </section>

          {/* SECTION 3: CONDITIONAL ROOMMATE PREFERENCE CARDS */}
          {profile.preferences.isSeekingRoommate && (
            <div className="roommate-collapsible-section">
              {/* CARD 1: LIVING HABITS */}
              <section className="profile-card" aria-labelledby="living-habits-heading">
                <div className="profile-card-header">
                  <h2 id="living-habits-heading" className="profile-card-title">
                    Living Habits &amp; Daily Routine
                  </h2>
                  <p className="profile-card-desc">
                    Specify your lifestyle compatibility factors to help match with compatible roommates.
                  </p>
                </div>

                <div className="form-grid">
                  {/* Cleanliness */}
                  <fieldset className="form-field full-width choice-field">
                    <legend>Cleanliness Standards</legend>
                    <div className="radio-button-group">
                      {CLEANLINESS_OPTIONS.map((opt) => (
                        <label
                          key={opt}
                          className={`radio-pill ${
                            profile.preferences.cleanliness === opt ? 'selected' : ''
                          }`}
                        >
                          <input
                            type="radio"
                            name="cleanliness"
                            value={opt}
                            checked={profile.preferences.cleanliness === opt}
                            onChange={(e) => handlePreferenceChange('cleanliness', e.target.value as RoommatePreferences['cleanliness'])}
                          />
                          {opt}
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {/* Sleep Schedule */}
                  <fieldset className="form-field full-width choice-field">
                    <legend>Sleep &amp; Wake Schedule</legend>
                    <div className="radio-button-group">
                      {SLEEP_SCHEDULE_OPTIONS.map((opt) => (
                        <label
                          key={opt}
                          className={`radio-pill ${
                            profile.preferences.sleepSchedule === opt ? 'selected' : ''
                          }`}
                        >
                          <input
                            type="radio"
                            name="sleepSchedule"
                            value={opt}
                            checked={profile.preferences.sleepSchedule === opt}
                            onChange={(e) => handlePreferenceChange('sleepSchedule', e.target.value as RoommatePreferences['sleepSchedule'])}
                          />
                          {opt}
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {/* Study Habit */}
                  <fieldset className="form-field full-width choice-field">
                    <legend>Study Habit</legend>
                    <div className="radio-button-group">
                      {STUDY_HABIT_OPTIONS.map((opt) => (
                        <label
                          key={opt}
                          className={`radio-pill ${
                            profile.preferences.studyHabit === opt ? 'selected' : ''
                          }`}
                        >
                          <input
                            type="radio"
                            name="studyHabit"
                            value={opt}
                            checked={profile.preferences.studyHabit === opt}
                            onChange={(e) => handlePreferenceChange('studyHabit', e.target.value as RoommatePreferences['studyHabit'])}
                          />
                          {opt}
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {/* Social Habit */}
                  <fieldset className="form-field full-width choice-field">
                    <legend>Social Habits at Home</legend>
                    <div className="radio-button-group">
                      {SOCIAL_HABIT_OPTIONS.map((opt) => (
                        <label
                          key={opt}
                          className={`radio-pill ${
                            profile.preferences.socialHabit === opt ? 'selected' : ''
                          }`}
                        >
                          <input
                            type="radio"
                            name="socialHabit"
                            value={opt}
                            checked={profile.preferences.socialHabit === opt}
                            onChange={(e) => handlePreferenceChange('socialHabit', e.target.value as RoommatePreferences['socialHabit'])}
                          />
                          {opt}
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {/* Smoking */}
                  <fieldset className="form-field full-width choice-field">
                    <legend>Smoking / Vaping Tolerance</legend>
                    <div className="radio-button-group">
                      {SMOKING_OPTIONS.map((opt) => (
                        <label
                          key={opt}
                          className={`radio-pill ${
                            profile.preferences.smoking === opt ? 'selected' : ''
                          }`}
                        >
                          <input
                            type="radio"
                            name="smoking"
                            value={opt}
                            checked={profile.preferences.smoking === opt}
                            onChange={(e) => handlePreferenceChange('smoking', e.target.value as RoommatePreferences['smoking'])}
                          />
                          {opt}
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {/* Overnight Guests */}
                  <fieldset className="form-field full-width choice-field">
                    <legend>Overnight Guests Policy</legend>
                    <div className="radio-button-group">
                      {OVERNIGHT_GUEST_OPTIONS.map((opt) => (
                        <label
                          key={opt}
                          className={`radio-pill ${
                            profile.preferences.overnightGuests === opt ? 'selected' : ''
                          }`}
                        >
                          <input
                            type="radio"
                            name="overnightGuests"
                            value={opt}
                            checked={profile.preferences.overnightGuests === opt}
                            onChange={(e) => handlePreferenceChange('overnightGuests', e.target.value as RoommatePreferences['overnightGuests'])}
                          />
                          {opt}
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {/* Pet Policy */}
                  <fieldset className="form-field full-width choice-field">
                    <legend>Pet Policy &amp; Ownership</legend>
                    <div className="radio-button-group">
                      {PET_POLICY_OPTIONS.map((opt) => (
                        <label
                          key={opt}
                          className={`radio-pill ${
                            profile.preferences.petPolicy === opt ? 'selected' : ''
                          }`}
                        >
                          <input
                            type="radio"
                            name="petPolicy"
                            value={opt}
                            checked={profile.preferences.petPolicy === opt}
                            onChange={(e) => handlePreferenceChange('petPolicy', e.target.value as RoommatePreferences['petPolicy'])}
                          />
                          {opt}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>
              </section>

              {/* CARD 2: HOUSING & BUDGET NEEDS */}
              <section className="profile-card" aria-labelledby="housing-budget-heading">
                <div className="profile-card-header">
                  <h2 id="housing-budget-heading" className="profile-card-title">
                    Housing &amp; Budget Needs
                  </h2>
                  <p className="profile-card-desc">
                    Set your target budget, lease move-in term, preferred areas around Charlotte, and amenities.
                  </p>
                </div>

                <div className="form-grid">
                  <div className="form-field">
                    <label htmlFor="budgetMax">Max Monthly Rent Budget ($ USD)</label>
                    <input
                      id="budgetMax"
                      type="number"
                      min="300"
                      max="3000"
                      step="25"
                      placeholder="e.g. 850"
                      value={profile.preferences.budgetMax || ''}
                      onChange={(e) =>
                        handlePreferenceChange('budgetMax', Number(e.target.value) || 0)
                      }
                      required
                    />
                    <span className="field-hint">Target individual rent share per month</span>
                  </div>

                  <div className="form-field">
                    <label htmlFor="moveInTerm">Move-In Term</label>
                    <input
                      id="moveInTerm"
                      type="text"
                      placeholder="e.g. Fall 2027, Spring 2027"
                      value={profile.preferences.moveInTerm}
                      onChange={(e) => handlePreferenceChange('moveInTerm', e.target.value)}
                      required
                    />
                    <span className="field-hint">Anticipated lease commencement</span>
                  </div>

                  {/* Preferred Areas */}
                  <fieldset className="form-field full-width choice-field">
                    <legend>Preferred Areas near Campus</legend>
                    <div className="tags-group">
                      {AVAILABLE_CAMPUS_AREAS.map((area) => {
                        const isChecked = (profile.preferences.preferredAreas || []).includes(area);
                        return (
                          <label key={area} className={`tag-checkbox ${isChecked ? 'checked' : ''}`}>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleAreaToggle(area)}
                            />
                            {area}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  {/* Amenities */}
                  <fieldset className="form-field full-width choice-field">
                    <legend>Desired Amenities</legend>
                    <div className="tags-group">
                      {AVAILABLE_AMENITIES.map((amenity) => {
                        const isChecked = (profile.preferences.amenities || []).includes(amenity);
                        return (
                          <label
                            key={amenity}
                            className={`tag-checkbox ${isChecked ? 'checked' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleAmenityToggle(amenity)}
                            />
                            {amenity}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                </div>
              </section>
            </div>
          )}

          {/* Form Actions Footer */}
          <div className="profile-actions">
            <div>
              <button type="submit" className="save-profile-btn" disabled={isSaving}>
                {isSaving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
            <div>
              <button
                type="button"
                className="reset-profile-btn"
                onClick={handleResetForm}
                title="Discard unsaved changes"
              >
                Reset to Saved
              </button>
            </div>
          </div>
        </form>

        {/* Account Data Export & Deletion */}
        <section
          className="profile-card"
          aria-labelledby="account-privacy-heading"
          style={{ marginTop: '24px' }}
        >
          <div className="profile-card-header">
            <h2 id="account-privacy-heading" className="profile-card-title">
              Account Data &amp; Privacy
            </h2>
            <p className="profile-card-desc">
              Download a copy of your UniVerse data or permanently delete your account.
            </p>
          </div>

          {privacyError && (
            <div
              role="alert"
              style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fca5a5',
                color: '#991b1b',
                padding: '10px 14px',
                borderRadius: '6px',
                marginBottom: '14px',
              }}
            >
              {privacyError}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleExportData}
                disabled={isExporting || !currentUser}
              >
                {isExporting ? 'Exporting...' : 'Export My Data (JSON)'}
              </button>
            </div>

            <div
              style={{
                borderTop: '1px solid var(--border-color, #e5e7eb)',
                paddingTop: '16px',
              }}
            >
              <p style={{ color: '#991b1b', fontWeight: 600, marginBottom: '8px' }}>
                Delete Account
              </p>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '10px' }}>
                This permanently removes your profile, roommate preferences, connection requests,
                reviews, and uploaded profile picture. This cannot be undone.
              </p>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <label htmlFor="delete-confirm-input" style={{ fontSize: '13px' }}>
                  Type <strong>DELETE</strong> to confirm:
                </label>
                <input
                  id="delete-confirm-input"
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="DELETE"
                  disabled={isDeletingAccount || !currentUser}
                  style={{ maxWidth: '160px' }}
                />
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  disabled={
                    isDeletingAccount || !currentUser || deleteConfirmText.trim() !== 'DELETE'
                  }
                  style={{
                    backgroundColor: '#b91c1c',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '8px 14px',
                    cursor:
                      isDeletingAccount || !currentUser || deleteConfirmText.trim() !== 'DELETE'
                        ? 'not-allowed'
                        : 'pointer',
                    opacity:
                      isDeletingAccount || !currentUser || deleteConfirmText.trim() !== 'DELETE'
                        ? 0.55
                        : 1,
                  }}
                >
                  {isDeletingAccount ? 'Deleting...' : 'Permanently Delete Account'}
                </button>
              </div>
            </div>
          </div>
        </section>
          </>
        )}
      </main>
    </div>
  );
}
