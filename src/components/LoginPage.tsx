import { useState } from 'react';
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { CAMPUS_EMAIL_REQUIRED, isCampusEmail } from '../auth/campusEmail';
import { apiFetch } from '../api/http';
import { TERMS_VERSION } from '../auth/terms.ts';
import LegalLinks from './LegalLinks';
import type { AppUser } from '../types/user';

type AuthMode = 'login' | 'register';

interface LoginPageProps {
  initialMode?: AuthMode;
  onNavigateToLanding?: () => void;
  onSwitchMode?: (mode: AuthMode) => void;
  onAuthSuccess?: (user: AppUser) => void;
}

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();

function readCredentialEmail(credential: string): unknown {
  try {
    // Read the unverified claim for UI feedback. The server verifies the token.
    const payload = credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(payload), (character) => character.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)).email;
  } catch {
    return undefined;
  }
}

export default function LoginPage({ initialMode = 'login', onNavigateToLanding, onSwitchMode, onAuthSuccess }: LoginPageProps) {
  // 'login' (Sign In) or 'register' (Sign Up)
  const [internalMode, setInternalMode] = useState<AuthMode | null>(null);
  const isRegistering = internalMode !== null ? internalMode === 'register' : initialMode === 'register';

  const [oauthError, setOauthError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [pendingCredential, setPendingCredential] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [allowOneTap, setAllowOneTap] = useState(true);

  const resetTerms = () => {
    setPendingCredential(null);
    setAcceptedTerms(false);
    setOauthError('');
  };

  const handleToggleMode = (registering: boolean) => {
    setInternalMode(registering ? 'register' : 'login');
    resetTerms();
    if (onSwitchMode) {
      onSwitchMode(registering ? 'register' : 'login');
    }
  };

  const signInWithGoogle = async (credential: string | undefined, acceptedTermsVersion?: string) => {
    if (!credential) {
      setOauthError('Unable to sign in with Google. Please try again.');
      return;
    }
    try {
      setIsLoading(true);
      setOauthError('');

      const email = readCredentialEmail(credential);
      if (typeof email === 'string' && !isCampusEmail(email)) {
        setOauthError(CAMPUS_EMAIL_REQUIRED);
        return;
      }

      const res = await apiFetch('/api/auth/google', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ credential, acceptedTermsVersion }),
      });

      const data = await res.json().catch(() => null);

      if (res.status === 428 && data?.requiredTermsVersion) {
        if (data.requiredTermsVersion !== TERMS_VERSION) {
          resetTerms();
          setOauthError('The Terms of Service have changed. Refresh this page and try again.');
          return;
        }
        setAllowOneTap(false);
        setPendingCredential(credential);
        setAcceptedTerms(false);
        return;
      }

      if (!res.ok) {
        setOauthError(data?.error || 'Unable to sign in with Google. Please try again.');
        return;
      }

      if (!data?.user) {
        throw new Error('Google authentication failed.');
      }

      if (onAuthSuccess) {
        resetTerms();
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
      <header className="login-header">
        <button type="button" onClick={onNavigateToLanding}>
          &larr; Back to UniVerse Home
        </button>
        <h1 data-page-title tabIndex={-1}>{isRegistering ? 'Sign Up' : 'Sign In'}</h1>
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
        {pendingCredential ? (
          <form
            className="terms-acceptance"
            onSubmit={(event) => {
              event.preventDefault();
              if (acceptedTerms && !isLoading) signInWithGoogle(pendingCredential, TERMS_VERSION);
            }}
          >
            <p>Review the Terms of Service before creating your UniVerse account.</p>
            <LegalLinks />
            <label>
              <input
                type="checkbox"
                required
                checked={acceptedTerms}
                disabled={isLoading}
                autoFocus
                onChange={(event) => setAcceptedTerms(event.target.checked)}
              />
              I agree to the Terms of Service.
            </label>
            <button type="submit" disabled={!acceptedTerms || isLoading}>Create account</button>
            <button type="button" disabled={isLoading} onClick={resetTerms}>Cancel</button>
          </form>
        ) : GOOGLE_CLIENT_ID ? (
          <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <GoogleLogin
                onSuccess={({ credential }) => signInWithGoogle(credential)}
                onError={handleGoogleError}
                useOneTap={allowOneTap}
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
        {!pendingCredential && <LegalLinks />}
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
            <button type="button" disabled={isLoading} onClick={() => handleToggleMode(false)}>
              Go to Sign In
            </button>
          </p>
        ) : (
          <div>
            <p>
              Don&apos;t have an account yet?{' '}
              <button type="button" disabled={isLoading} onClick={() => handleToggleMode(true)}>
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
