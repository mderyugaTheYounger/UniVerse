import { useState, useEffect, useRef } from 'react';
import LandingPage from './components/LandingPage';
import LoginPage from './components/LoginPage';
import ProfilePage from './components/ProfilePage';
import CourseCatalogPage from './components/CourseCatalogPage';
import RoommateFinderPage from './components/RoommateFinderPage';
import HousingMap from './components/Map';
import { loadUserProfile } from './types/profile';
import { apiFetch } from './api/http';
import './App.css';

export default function App() {
  const [currentView, setCurrentView] = useState('landing');
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(() => loadUserProfile(null));
  const [prevUser, setPrevUser] = useState(currentUser);
  const previousView = useRef(currentView);

  useEffect(() => {
    if (previousView.current === currentView) return;
    previousView.current = currentView;
    document.querySelector('[data-page-title]')?.focus();
  }, [currentView]);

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

  const isSeekingRoommate = userProfile?.preferences?.isSeekingRoommate === true;

  // Restore authenticated session on page refresh from HttpOnly session cookie
  useEffect(() => {
    try {
      localStorage.removeItem('universe_auth_token');
    } catch {
      // Ignore storage access errors
    }

    apiFetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : {}))
      .then((data) => {
        if (data.user) {
          setCurrentUser(data.user);
        }
      })
      .catch((err) => {
        console.warn('Could not restore the session:', err.message);
      });
  }, []);

  const handleAuthSuccess = (userData) => {
    setCurrentUser(userData);
    setCurrentView('profile'); // Switches view to profile upon sign up/in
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
    setCurrentView('landing');
    if (revocationFailed) {
      window.alert('Signed out in this browser. The server could not invalidate the session token.');
    }
  };

  const handleAccountDeleted = () => {
    setCurrentUser(null);
    setUserProfile(loadUserProfile(null));
    setCurrentView('landing');
  };

  const navigateToRoommates = isSeekingRoommate
    ? () => setCurrentView('roommates')
    : undefined;

  return (
    <div>
      {currentView === 'landing' && (
        <LandingPage
          currentUser={currentUser}
          isSeekingRoommate={isSeekingRoommate}
          onNavigateToSignIn={() => setCurrentView('signin')}
          onNavigateToSignUp={() => setCurrentView('signup')}
          onNavigateToProfile={() => setCurrentView('profile')}
          onNavigateToCatalog={() => setCurrentView('catalog')}
          onNavigateToRoommates={navigateToRoommates}
          onNavigateToMap={() => setCurrentView('map')}
          onLogout={handleLogout}
        />
      )}

      {(currentView === 'signin' || currentView === 'signup') && (
        <LoginPage
          initialMode={currentView === 'signup' ? 'register' : 'login'}
          onNavigateToLanding={() => setCurrentView('landing')}
          onSwitchMode={(mode) => setCurrentView(mode === 'register' ? 'signup' : 'signin')}
          onAuthSuccess={handleAuthSuccess}
        />
      )}

      {currentView === 'profile' && (
        <ProfilePage
          currentUser={currentUser}
          isSeekingRoommate={isSeekingRoommate}
          onLogout={handleLogout}
          onAccountDeleted={handleAccountDeleted}
          onNavigateToLanding={() => setCurrentView('landing')}
          onNavigateToCatalog={() => setCurrentView('catalog')}
          onNavigateToRoommates={navigateToRoommates}
          onNavigateToMap={() => setCurrentView('map')}
        />
      )}

      {currentView === 'catalog' && (
        <CourseCatalogPage
          currentUser={currentUser}
          isSeekingRoommate={isSeekingRoommate}
          onNavigateToLanding={() => setCurrentView('landing')}
          onNavigateToRoommates={navigateToRoommates}
          onNavigateToProfile={() => setCurrentView('profile')}
          onNavigateToSignIn={() => setCurrentView('signin')}
          onLogout={handleLogout}
        />
      )}

      {currentView === 'roommates' && (
        <RoommateFinderPage
          currentUser={currentUser}
          isSeekingRoommate={isSeekingRoommate}
          onNavigateToLanding={() => setCurrentView('landing')}
          onNavigateToCatalog={() => setCurrentView('catalog')}
          onNavigateToProfile={() => setCurrentView('profile')}
          onNavigateToSignIn={() => setCurrentView('signin')}
          onLogout={handleLogout}
        />
      )}

      {currentView === 'map' && (
        <HousingMap onNavigateBack={() => setCurrentView('landing')} currentUser={currentUser} onNavigateToSignIn={() => setCurrentView('signin')} />
      )}
    </div>
  );
}
