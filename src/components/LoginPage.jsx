import { useState } from 'react';
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { CAMPUS_EMAIL_REQUIRED, isCampusEmail } from '../auth/campusEmail.js';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();

function readCredentialEmail(credential) {
  try {
    // Read the unverified claim for UI feedback. The server verifies the token.
    const payload = credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(payload), (character) => character.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)).email;
  } catch {
    return undefined;
  }
}

export default function LoginPage({ initialMode = 'login', onNavigateToLanding, onSwitchMode, onAuthSuccess }) {
  // 'login' (Sign In) or 'register' (Sign Up)
  const [internalMode, setInternalMode] = useState(null);
  const isRegistering = internalMode !== null ? internalMode === 'register' : initialMode === 'register';

  const [oauthError, setOauthError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleToggleMode = (registering) => {
    setInternalMode(registering ? 'register' : 'login');
    setOauthError('');
    if (onSwitchMode) {
      onSwitchMode(registering ? 'register' : 'login');
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    try {
      setIsLoading(true);
      setOauthError('');

      const { credential } = credentialResponse;
      const email = readCredentialEmail(credential);
      if (typeof email === 'string' && !isCampusEmail(email)) {
        setOauthError(CAMPUS_EMAIL_REQUIRED);
        return;
      }

      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ credential }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setOauthError(data?.error || 'Unable to sign in with Google. Please try again.');
        return;
      }

      if (!data?.token || !data.user) {
        throw new Error('Google authentication failed.');
      }

      localStorage.setItem('universe_auth_token', data.token);

      if (onAuthSuccess) {
        onAuthSuccess(data.user);
      }
    } catch (err) {
      console.error('OAuth sign in error:', err);
      setOauthError('Unable to sign in with Google. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleError = () => {
    setOauthError(`Google sign-in did not complete. ${CAMPUS_EMAIL_REQUIRED}`);
  };

  return (
    <main>
      <header>
        <button type="button" onClick={onNavigateToLanding}>
          &larr; Back to UniVerse Home
        </button>
        <h1>{isRegistering ? 'Sign Up' : 'Sign In'}</h1>
        <p>
          {isRegistering
            ? 'Create a UniVerse profile with your UNC Charlotte student email.'
            : 'Access your saved housing bookmarks, roommate chats, and academic plans.'}
        </p>
      </header>

      {/* Google OAuth Section */}
      <section style={{ margin: '1.5rem auto', maxWidth: '400px', textAlign: 'center' }}>
        <p style={{ fontWeight: 600, marginBottom: '0.75rem', color: '#005035' }}>
          Continue with your UNC Charlotte Google account
        </p>
        {GOOGLE_CLIENT_ID ? (
          <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={handleGoogleError}
                useOneTap
                theme="filled_blue"
                size="large"
                text={isRegistering ? 'signup_with' : 'signin_with'}
                shape="rectangular"
              />
            </div>
          </GoogleOAuthProvider>
        ) : (
          <p role="alert">Google sign-in is unavailable. An administrator needs to configure it.</p>
        )}
        {isLoading && (
          <p role="status" style={{ color: '#005035', marginTop: '0.75rem', fontSize: '0.9rem' }}>
            Verifying campus student credentials...
          </p>
        )}
        {oauthError && (
          <p role="alert" style={{ color: '#d32f2f', marginTop: '0.75rem', fontSize: '0.9rem', fontWeight: 600 }}>
            {oauthError}
          </p>
        )}
      </section>

      {/* Switcher matching Sign In <-> Sign Up in flowchart */}
      <section>
        {isRegistering ? (
          <p>
            Already have an account?{' '}
            <button type="button" onClick={() => handleToggleMode(false)}>
              Go to Sign In
            </button>
          </p>
        ) : (
          <div>
            <p>
              Don&apos;t have an account yet?{' '}
              <button type="button" onClick={() => handleToggleMode(true)}>
                Go to Sign Up
              </button>
            </p>
          </div>
        )}
      </section>

      <footer>
        <p>UniVerse &copy; 2026. WCAG 2.1 AA compliant semantic structure.</p>
      </footer>
    </main>
  );
}
