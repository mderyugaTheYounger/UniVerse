import { useState } from 'react';
import LegalLinks from './LegalLinks';
import type { AppUser } from '../types/user';

interface LandingPageProps {
  currentUser?: AppUser | null;
  isSeekingRoommate?: boolean;
  onNavigateToSignIn?: () => void;
  onNavigateToSignUp?: () => void;
  onNavigateToProfile?: () => void;
  onNavigateToCatalog?: () => void;
  onNavigateToRoommates?: () => void;
  onNavigateToMap?: () => void;
  onNavigateToForum?: () => void;
  onLogout?: () => void;
}

const PRIVACY_ACKNOWLEDGMENT_KEY = 'universe_privacy_ack';

export default function LandingPage({
  currentUser,
  isSeekingRoommate,
  onNavigateToSignIn,
  onNavigateToSignUp,
  onNavigateToProfile,
  onNavigateToCatalog,
  onNavigateToRoommates,
  onNavigateToMap,
  onNavigateToForum,
  onLogout
}: LandingPageProps) {
  const [showPrivacyNotice, setShowPrivacyNotice] = useState(() => {
    try {
      return localStorage.getItem(PRIVACY_ACKNOWLEDGMENT_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const acknowledgePrivacyNotice = () => {
    setShowPrivacyNotice(false);
    try {
      localStorage.setItem(PRIVACY_ACKNOWLEDGMENT_KEY, '1');
    } catch {
      // Dismiss for this visit when the browser blocks storage.
    }
  };

  return (
    <main>
      {showPrivacyNotice && (
        <aside aria-label="Privacy notice">
          <p>
            UniVerse uses a session cookie to keep you signed in and browser storage to remember
            some preferences. We save your campus account information when you sign in.
          </p>
          <LegalLinks />
          <button type="button" onClick={acknowledgePrivacyNotice}>
            Acknowledge
          </button>
        </aside>
      )}

      {/* Header — logo + profile button only */}
      <header className="landing-header">
        <div>
          <h1 data-page-title tabIndex={-1}>UniVerse</h1>
        </div>

        <nav aria-label="Main Navigation">
          {/* Profile Icon / Account Menu */}
          <div aria-label="User Account Menu">
            <button
              type="button"
              aria-expanded={isMenuOpen}
              aria-haspopup="true"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
            >
              {currentUser ? currentUser.fullName || currentUser.email : 'Profile'}
            </button>

            {/* Dropdown Menu */}
            {isMenuOpen && (
              <div>
                {currentUser ? (
                  <ul>
                    <li>
                      <p>
                        Signed in as:<br />
                        <strong>{currentUser.email}</strong>
                      </p>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onNavigateToMap?.();
                        }}
                      >
                        Housing &amp; Safety Map
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onNavigateToCatalog?.();
                        }}
                      >
                        Course Catalog
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onNavigateToForum?.();
                        }}
                      >
                        Forum
                      </button>
                    </li>
                    {isSeekingRoommate !== false && onNavigateToRoommates && (
                      <li>
                        <button
                          type="button"
                          onClick={() => {
                            setIsMenuOpen(false);
                            onNavigateToRoommates();
                          }}
                        >
                          Roommate Finder
                        </button>
                      </li>
                    )}
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onNavigateToProfile?.();
                        }}
                      >
                        View / Edit Profile
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onLogout?.();
                        }}
                      >
                        Sign Out
                      </button>
                    </li>
                  </ul>
                ) : (
                  <ul>
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onNavigateToMap?.();
                        }}
                      >
                        Housing &amp; Safety Map
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onNavigateToCatalog?.();
                        }}
                      >
                        Course Catalog
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onNavigateToForum?.();
                        }}
                      >
                        Forum
                      </button>
                    </li>
                    {isSeekingRoommate !== false && onNavigateToRoommates && (
                      <li>
                        <button
                          type="button"
                          onClick={() => {
                            setIsMenuOpen(false);
                            onNavigateToRoommates();
                          }}
                        >
                          Roommate Finder
                        </button>
                      </li>
                    )}
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onNavigateToSignIn?.();
                        }}
                      >
                        Sign In
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onNavigateToSignUp?.();
                        }}
                      >
                        Sign Up
                      </button>
                    </li>
                  </ul>
                )}
              </div>
            )}
          </div>
        </nav>
      </header>

      {/* Services Nav Bar — directly below topbar, above hero */}
      <section id="features" aria-label="Services Navigation">
        <h2>Services</h2>
        <button
          type="button"
          className="service-nav-item"
          onClick={onNavigateToMap}
        >
          <span>Campus &amp; Housing Map</span>
        </button>
        <button
          type="button"
          className="service-nav-item"
          onClick={onNavigateToCatalog}
        >
          <span>Course Catalog</span>
        </button>
        {isSeekingRoommate !== false && onNavigateToRoommates && (
          <button
            type="button"
            className="service-nav-item"
            onClick={onNavigateToRoommates}
          >
            <span>Roommate Matching</span>
          </button>
        )}
        <button
          type="button"
          className="service-nav-item"
          onClick={onNavigateToForum}
        >
          <span>Forum</span>
        </button>
      </section>

      {/* Hero Section */}
      <section id="hero">
        <h2>Your University Companion</h2>
        <p>Explore courses, find housing, review apartments, and match with roommates.</p>
        <div>
          {currentUser ? (
            <button type="button" onClick={onNavigateToProfile}>
              Go to Your Profile
            </button>
          ) : (
            <button type="button" onClick={onNavigateToSignUp}>
              Get Started
            </button>
          )}
        </div>
      </section>

      <footer>
        <LegalLinks />
        <p>&copy; 2026 UniVerse. All rights reserved.</p>
      </footer>
    </main>
  );
}
