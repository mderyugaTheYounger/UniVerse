import { useEffect, useRef, useState } from 'react';
import {
  ALLOWED_PICTURE_TYPES,
  getProfilePictureUrl,
  uploadProfilePicture,
  validatePicture,
} from '../api/profilePicture';

function initialsOf(name) {
  return (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

/**
 * Shows the user's profile picture and lets them change it.
 * Order of preference: uploaded picture (S3) > Google avatar > initials.
 * While the uploaded picture is still being looked up, initials are shown so
 * the Google avatar doesn't flash up first.
 * Uploads go straight from the browser to S3 (see src/api/profilePicture.js).
 */
export default function ProfilePictureEditor({ displayName, googleAvatarUrl, canEdit }) {
  const fileInput = useRef(null);
  const [uploadedUrl, setUploadedUrl] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | uploading | error | success
  const [message, setMessage] = useState('');
  const [available, setAvailable] = useState(true); // false when the server has S3 turned off
  const [loaded, setLoaded] = useState(false); // true once the server has answered

  // Load the uploaded picture, if there is one. Presigned URLs expire after a
  // few minutes, so this is fetched fresh each time the page opens.
  useEffect(() => {
    if (!canEdit) return undefined;
    let cancelled = false;
    getProfilePictureUrl()
      .then((url) => {
        if (!cancelled) setUploadedUrl(url);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 503) {
          setAvailable(false); // S3 isn't configured on this server: just show the avatar
        } else if (err.status === 401 || err.status === 403 || err.status === 404) {
          setStatus('error');
          setMessage('Sign out and sign in again to add a photo.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [canEdit]);

  const handleFileChosen = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow choosing the same file again later
    if (!file) return;

    try {
      validatePicture(file);
    } catch (err) {
      setStatus('error');
      setMessage(err.message);
      return;
    }

    setStatus('uploading');
    setMessage('Uploading…');
    try {
      const result = await uploadProfilePicture(file);
      if (result !== 'UPLOADED') {
        throw new Error('The upload did not finish. Please try again.');
      }
      setUploadedUrl(await getProfilePictureUrl());
      setStatus('success');
      setMessage('Profile picture updated.');
    } catch (err) {
      setStatus('error');
      setMessage(
        err.status === 503
          ? 'Profile pictures are not set up on this server yet.'
          : err.message || 'Upload failed. Please try again.'
      );
    }
  };

  // A signed-in user's picture is unknown until the lookup finishes
  const loading = canEdit && !loaded && !uploadedUrl;
  const src = loading ? null : uploadedUrl || googleAvatarUrl;
  const busy = status === 'uploading';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
      {/* Uses the profile page's avatar styles (.profile-avatar / .profile-avatar-fallback) */}
      {src ? (
        <img
          src={src}
          alt={`${displayName}'s profile picture`}
          referrerPolicy="no-referrer"
          className="profile-avatar"
          style={{ opacity: busy ? 0.5 : 1 }}
        />
      ) : (
        <div className="profile-avatar-fallback" style={{ opacity: busy ? 0.5 : 1 }} aria-hidden="true">
          {initialsOf(displayName)}
        </div>
      )}

      {canEdit && available && (
        <>
          <input
            ref={fileInput}
            type="file"
            accept={ALLOWED_PICTURE_TYPES.join(',')}
            onChange={handleFileChosen}
            style={{ display: 'none' }}
            aria-label="Choose a new profile picture"
          />
          <button type="button" onClick={() => fileInput.current?.click()} disabled={busy}>
            {busy ? 'Uploading…' : src || loading ? 'Change photo' : 'Add photo'}
          </button>
          <span style={{ fontSize: '0.75rem', color: '#555' }}>JPEG, PNG or WebP, up to 5 MB</span>
        </>
      )}

      {message && (
        <span
          role={status === 'error' ? 'alert' : 'status'}
          style={{ fontSize: '0.8rem', color: status === 'error' ? '#b00020' : '#1b5e20', maxWidth: 200, textAlign: 'center' }}
        >
          {message}
        </span>
      )}
    </div>
  );
}
