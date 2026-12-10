import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

test('landing, login, course catalog, profile guest gate, and legal pages render accessible structure', async (t) => {
  const vite = await createServer({ configFile: './vite.config.ts', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  t.after(() => vite.close());
  const [landingModule, loginModule, catalogModule, forumModule, roommateModule, profileModule, legalModule] = await Promise.all([
    vite.ssrLoadModule('/src/components/LandingPage.tsx'),
    vite.ssrLoadModule('/src/components/LoginPage.tsx'),
    vite.ssrLoadModule('/src/components/CourseCatalogPage.tsx'),
    vite.ssrLoadModule('/src/components/ForumPage.tsx'),
    vite.ssrLoadModule('/src/components/RoommateFinderPage.tsx'),
    vite.ssrLoadModule('/src/components/ProfilePage.tsx'),
    vite.ssrLoadModule('/src/components/LegalLinks.tsx'),
  ]);
  const LandingPage = landingModule.default;
  const LoginPage = loginModule.default;
  const CourseCatalogPage = catalogModule.default;
  const ForumPage = forumModule.default;
  const RoommateFinderPage = roommateModule.default;
  const ProfilePage = profileModule.default;
  const { LegalPage } = legalModule;

  const landing = renderToStaticMarkup(React.createElement(LandingPage, {}));
  assert.match(landing, /<main>/);
  assert.match(landing, /<h1[^>]*>UniVerse<\/h1>/);
  assert.match(landing, /aria-label="Main Navigation"/);
  assert.match(landing, />Get Started</);
  assert.doesNotMatch(landing, /View Housing Map/);

  const landingSignedIn = renderToStaticMarkup(
    React.createElement(LandingPage, { currentUser: { user_id: 1, email: 'a@charlotte.edu' } })
  );
  assert.match(landingSignedIn, />Go to Your Profile</);
  assert.doesNotMatch(landingSignedIn, />View Housing Map</);

  const login = renderToStaticMarkup(React.createElement(LoginPage, {}));
  assert.match(login, /<h1[^>]*>Sign In<\/h1>/);
  assert.match(login, /role="alert"/);
  assert.match(login, /Go to Sign Up/);

  const catalog = renderToStaticMarkup(
    React.createElement(CourseCatalogPage, { onNavigateToMap: () => {}, onNavigateToForum: () => {} })
  );
  assert.match(catalog, /<main/);
  assert.match(catalog, /Course Catalog/);
  assert.match(catalog, />Housing Map</);

  const roommates = renderToStaticMarkup(
    React.createElement(RoommateFinderPage, {
      isSeekingRoommate: true,
      onNavigateToMap: () => {},
      onNavigateToForum: () => {},
    })
  );
  assert.match(roommates, /Roommate Finder/);
  assert.match(roommates, />Housing Map</);

  const forum = renderToStaticMarkup(
    React.createElement(ForumPage, { onNavigateToMap: () => {}, onNavigateToCatalog: () => {} })
  );
  assert.match(forum, /Course Plans/);
  assert.match(forum, />Housing Map</);

  const guestProfile = renderToStaticMarkup(
    React.createElement(ProfilePage, { currentUser: null, onNavigateToSignIn: () => {} })
  );
  assert.match(guestProfile, /Sign in to access your profile/);
  assert.match(guestProfile, /Sign In \/ Create Account/);
  assert.doesNotMatch(guestProfile, />Sign Out</);

  const privacy = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(LegalPage, { policy: 'privacy' }))
  );
  assert.match(privacy, /class="legal-page"/);
  assert.match(privacy, /Privacy Policy/);
  assert.match(privacy, /Back to UniVerse Home/);

  const store = new Map<string, string>();
  // Minimal in-memory localStorage: ProfilePage reads the cached profile during render.
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
  } as unknown as Storage;
  store.set(
    'universe_user_profile_42',
    JSON.stringify({ base: { displayName: 'Student', campusEmail: 'stale@uncc.edu' }, preferences: {} })
  );
  const signedInProfile = renderToStaticMarkup(
    React.createElement(ProfilePage, {
      currentUser: { user_id: 42, display_name: 'Student', email: 'fresh@charlotte.edu', auth_provider: 'google' },
      onNavigateToSignIn: () => {},
    })
  );
  delete (globalThis as { localStorage?: Storage }).localStorage;
  assert.match(signedInProfile, /value="fresh@charlotte\.edu"/);
  assert.doesNotMatch(signedInProfile, /stale@uncc\.edu/);
});
