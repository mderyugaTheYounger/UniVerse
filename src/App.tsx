import { useState, useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import LandingPage from './components/LandingPage';
import LoginPage from './components/LoginPage';
import ProfilePage from './components/ProfilePage';
import CourseCatalogPage from './components/CourseCatalogPage';
import RoommateFinderPage from './components/RoommateFinderPage';
import HousingMap from './components/Map';
import ForumPage from './components/ForumPage';
import { LegalPage } from './components/LegalLinks';
import { loadUserProfile } from './types/profile';
import { apiFetch } from './api/http';
import type { AppUser } from './types/user';
import './App.css';

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [userProfile, setUserProfile] = useState(() => loadUserProfile(null));
  const [prevUser, setPrevUser] = useState(currentUser);
  const previousPath = useRef(location.pathname);

  useEffect(() => {
    if (previousPath.current === location.pathname) return;
    previousPath.current = location.pathname;
    document.querySelector<HTMLElement>('[data-page-title]')?.focus();
  }, [location.pathname]);

  // Sync profile when currentUser updates
  if (currentUser !== prevUser) {
    setPrevUser(currentUser);
    setUserProfile(loadUserProfile(currentUser));
  }

  // Subscribe to profile update events for immediate reactive navigation
  useEffect(() => {
    const handleProfileUpdate = () => {
      setUserProfile(loadUserProfile(currentUser));
    };
    window.addEventListener('profileUpdated', handleProfileUpdate);
    window.addEventListener('universe_profile_saved', handleProfileUpdate);
    window.addEventListener('storage', handleProfileUpdate);
    return () => {
      window.removeEventListener('profileUpdated', handleProfileUpdate);
      window.removeEventListener('universe_profile_saved', handleProfileUpdate);
      window.removeEventListener('storage', handleProfileUpdate);
    };
  }, [currentUser]);

  // Restore authenticated session on page refresh from HttpOnly session cookie
  useEffect(() => {
    try {
      localStorage.removeItem('universe_auth_token');
    } catch {
      // Ignore storage access errors
    }

    apiFetch('/api/auth/me')
      .then((res): Promise<{ user?: AppUser }> | { user?: AppUser } => (res.ok ? res.json() : {}))
      .then((data) => {
        if (data.user) {
          setCurrentUser(data.user);
        }
      })
      .catch((err) => {
        console.warn('Could not restore the session:', err instanceof Error ? err.message : err);
      });
  }, []);

  const isSeekingRoommate = userProfile?.preferences?.isSeekingRoommate === true;

  const handleAuthSuccess = (userData: AppUser) => {
    setCurrentUser(userData);
    navigate('/profile');
  };

  const handleLogout = async () => {
    let revocationFailed = false;
    try {
      const response = await apiFetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) {
        const result = await response.json();
        if (result.signedOut !== true) throw new Error('Sign out failed');
        revocationFailed = true;
      }
    } catch {
      window.alert('Unable to sign out. Please try again.');
      return;
    }
    setCurrentUser(null);
    setUserProfile(loadUserProfile(null));
    navigate('/');
    if (revocationFailed) {
      window.alert('Signed out in this browser. The server could not invalidate the session token.');
    }
  };

  const handleAccountDeleted = () => {
    setCurrentUser(null);
    setUserProfile(loadUserProfile(null));
    navigate('/');
  };

  const navigateToRoommates = isSeekingRoommate
    ? () => navigate('/roommates')
    : undefined;

  return (
    <div>
      <Routes>
        <Route
          path="/"
          element={(
            <LandingPage
              currentUser={currentUser}
              isSeekingRoommate={isSeekingRoommate}
              onNavigateToSignIn={() => navigate('/signin')}
              onNavigateToSignUp={() => navigate('/signup')}
              onNavigateToProfile={() => navigate('/profile')}
              onNavigateToCatalog={() => navigate('/catalog')}
              onNavigateToRoommates={navigateToRoommates}
              onNavigateToMap={() => navigate('/map')}
              onNavigateToForum={() => navigate('/forum')}
              onLogout={handleLogout}
            />
          )}
        />
        <Route
          path="/signin"
          element={(
            <LoginPage
              key="signin"
              initialMode="login"
              onNavigateToLanding={() => navigate('/')}
              onSwitchMode={(mode: 'login' | 'register') => navigate(mode === 'register' ? '/signup' : '/signin')}
              onAuthSuccess={handleAuthSuccess}
            />
          )}
        />
        <Route
          path="/signup"
          element={(
            <LoginPage
              key="signup"
              initialMode="register"
              onNavigateToLanding={() => navigate('/')}
              onSwitchMode={(mode: 'login' | 'register') => navigate(mode === 'register' ? '/signup' : '/signin')}
              onAuthSuccess={handleAuthSuccess}
            />
          )}
        />
        <Route
          path="/profile"
          element={(
            <ProfilePage
              currentUser={currentUser}
              isSeekingRoommate={isSeekingRoommate}
              onLogout={handleLogout}
              onAccountDeleted={handleAccountDeleted}
              onNavigateToLanding={() => navigate('/')}
              onNavigateToCatalog={() => navigate('/catalog')}
              onNavigateToRoommates={navigateToRoommates}
              onNavigateToMap={() => navigate('/map')}
              onNavigateToForum={() => navigate('/forum')}
              onNavigateToSignIn={() => navigate('/signin')}
            />
          )}
        />
        <Route
          path="/catalog"
          element={(
            <CourseCatalogPage
              currentUser={currentUser}
              isSeekingRoommate={isSeekingRoommate}
              onNavigateToLanding={() => navigate('/')}
              onNavigateToMap={() => navigate('/map')}
              onNavigateToRoommates={navigateToRoommates}
              onNavigateToProfile={() => navigate('/profile')}
              onNavigateToSignIn={() => navigate('/signin')}
              onNavigateToForum={() => navigate('/forum')}
              onLogout={handleLogout}
            />
          )}
        />
        <Route
          path="/roommates"
          element={(
            <RoommateFinderPage
              key={currentUser?.user_id ?? currentUser?.id ?? 'guest'}
              currentUser={currentUser}
              isSeekingRoommate={isSeekingRoommate}
              onNavigateToLanding={() => navigate('/')}
              onNavigateToCatalog={() => navigate('/catalog')}
              onNavigateToMap={() => navigate('/map')}
              onNavigateToProfile={() => navigate('/profile')}
              onNavigateToSignIn={() => navigate('/signin')}
              onNavigateToForum={() => navigate('/forum')}
              onLogout={handleLogout}
            />
          )}
        />
        <Route
          path="/map"
          element={(
            <HousingMap
              onNavigateBack={() => navigate('/')}
              currentUser={currentUser}
              isSeekingRoommate={isSeekingRoommate}
              onNavigateToCatalog={() => navigate('/catalog')}
              onNavigateToRoommates={navigateToRoommates}
              onNavigateToForum={() => navigate('/forum')}
              onNavigateToProfile={() => navigate('/profile')}
              onNavigateToSignIn={() => navigate('/signin')}
              onLogout={handleLogout}
            />
          )}
        />
        <Route
          path="/forum"
          element={(
            <ForumPage
              currentUser={currentUser}
              isSeekingRoommate={isSeekingRoommate}
              onNavigateToLanding={() => navigate('/')}
              onNavigateToCatalog={() => navigate('/catalog')}
              onNavigateToRoommates={navigateToRoommates}
              onNavigateToMap={() => navigate('/map')}
              onNavigateToProfile={() => navigate('/profile')}
              onNavigateToSignIn={() => navigate('/signin')}
              onLogout={handleLogout}
            />
          )}
        />
        <Route path="/privacy" element={<LegalPage policy="privacy" />} />
        <Route path="/terms" element={<LegalPage policy="terms" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}
