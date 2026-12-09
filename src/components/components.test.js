import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('landing, login, and course catalog render their primary accessible structure', async (t) => {
  const vite = await createServer({ configFile: './vite.config.js', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  t.after(() => vite.close());
  const [landingModule, loginModule, catalogModule, forumModule] = await Promise.all([
    vite.ssrLoadModule('/src/components/LandingPage.jsx'),
    vite.ssrLoadModule('/src/components/LoginPage.jsx'),
    vite.ssrLoadModule('/src/components/CourseCatalogPage.jsx'),
    vite.ssrLoadModule('/src/components/ForumPage.jsx'),
  ]);
  const LandingPage = landingModule.default;
  const LoginPage = loginModule.default;
  const CourseCatalogPage = catalogModule.default;
  const ForumPage = forumModule.default;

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

  const forum = renderToStaticMarkup(React.createElement(ForumPage, {}));
  assert.match(forum, /Course Plans/);
});
