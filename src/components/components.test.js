import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

test('landing, login, course catalog, profile guest gate, and legal pages render accessible structure', async (t) => {
  const vite = await createServer({ configFile: './vite.config.js', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  t.after(() => vite.close());
  const [landingModule, loginModule, catalogModule, profileModule, legalModule] = await Promise.all([
    vite.ssrLoadModule('/src/components/LandingPage.jsx'),
    vite.ssrLoadModule('/src/components/LoginPage.jsx'),
    vite.ssrLoadModule('/src/components/CourseCatalogPage.jsx'),
    vite.ssrLoadModule('/src/components/ProfilePage.jsx'),
    vite.ssrLoadModule('/src/components/LegalLinks.jsx'),
  ]);
  const LandingPage = landingModule.default;
  const LoginPage = loginModule.default;
  const CourseCatalogPage = catalogModule.default;
  const ProfilePage = profileModule.default;
  const { LegalPage } = legalModule;

  const landing = renderToStaticMarkup(React.createElement(LandingPage, {}));
  assert.match(landing, /<main>/);
  assert.match(landing, /<h1[^>]*>UniVerse<\/h1>/);
  assert.match(landing, /aria-label="Main Navigation"/);

  const login = renderToStaticMarkup(React.createElement(LoginPage, {}));
  assert.match(login, /<h1[^>]*>Sign In<\/h1>/);
  assert.match(login, /role="alert"/);
  assert.match(login, /Go to Sign Up/);

  const catalog = renderToStaticMarkup(React.createElement(CourseCatalogPage, {}));
  assert.match(catalog, /<main/);
  assert.match(catalog, /Course Catalog/);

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
});
