/**
 * server/reviews.test.js
 *
 * STORY-20: the consolidated reviews router serves every target type, accepts
 * camelCase and snake_case target fields, returns reviewerName on GET/POST/PUT,
 * and the /api/map-reviews alias is restricted to target_type 'map_tack'.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createReviewsRouter } from './routes/reviews.js';

function createAuthMiddleware() {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Authentication required.' });
    const match = token.match(/^user-(\d+)$/);
    if (!match) return res.status(403).json({ error: 'Invalid or expired token.' });
    req.user = { userId: Number(match[1]) };
    next();
  };
}

// Fake userDb whose getDisplayNamesByIds returns a name for user 1.
const fakeUserDb = {
  selectFrom() {
    return {
      select() {
        return this;
      },
      where() {
        return this;
      },
      async execute() {
        return [{ user_id: 1, display_name: 'Ada Lovelace' }];
      },
    };
  },
};

async function startTestServer() {
  const app = express();
  app.use(express.json());
  const deps = { forumDb: null, userDb: fakeUserDb, authenticateToken: createAuthMiddleware() };
  app.use('/api/reviews', createReviewsRouter(deps));
  app.use('/api/map-reviews', createReviewsRouter({ ...deps, mapTackOnly: true }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

const auth = (userId) => ({ Authorization: `Bearer user-${userId}`, 'Content-Type': 'application/json' });

test('POST /api/reviews accepts snake_case and returns reviewerName', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'course', target_id: 'c-101', rating: 5, comment: 'Great course' }),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.review.target_type, 'course');
    assert.equal(body.review.reviewerName, 'Ada Lovelace');
  } finally {
    await close();
  }
});

test('POST /api/reviews accepts camelCase target fields for any target type', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ targetType: 'major', targetId: 'm-cs-bs', rating: 4, comment: 'Solid' }),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.review.target_type, 'major');
    assert.equal(body.review.target_id, 'm-cs-bs');
  } finally {
    await close();
  }
});

test('GET /api/reviews returns reviews with reviewerName and a summary', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'minor', target_id: 'min-se', rating: 3, comment: 'ok' }),
    });
    const res = await fetch(`${baseUrl}/api/reviews?target_type=minor&target_id=min-se`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.total, 1);
    assert.equal(body.reviews[0].reviewerName, 'Ada Lovelace');
    assert.equal(body.summary.count, 1);
    assert.equal(body.summary.avg_rating, 3);
  } finally {
    await close();
  }
});

test('PUT /api/reviews/:id returns the updated review with reviewerName', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const created = await (
      await fetch(`${baseUrl}/api/reviews`, {
        method: 'POST',
        headers: auth(1),
        body: JSON.stringify({ target_type: 'course_plan', target_id: '7', rating: 2, comment: 'meh' }),
      })
    ).json();
    const id = created.review.review_id;
    const res = await fetch(`${baseUrl}/api/reviews/${id}`, {
      method: 'PUT',
      headers: auth(1),
      body: JSON.stringify({ rating: 5, comment: 'changed my mind' }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.review.rating, 5);
    assert.equal(body.review.reviewerName, 'Ada Lovelace');
  } finally {
    await close();
  }
});

test('PUT /api/reviews/:id clears the headline when title is null', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const created = await (
      await fetch(`${baseUrl}/api/reviews`, {
        method: 'POST',
        headers: auth(1),
        body: JSON.stringify({
          target_type: 'course',
          target_id: 'c-777',
          rating: 4,
          title: 'Old headline',
          comment: 'ok',
        }),
      })
    ).json();
    assert.equal(created.review.title, 'Old headline');

    const res = await fetch(`${baseUrl}/api/reviews/${created.review.review_id}`, {
      method: 'PUT',
      headers: auth(1),
      body: JSON.stringify({ title: null }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.review.title, null, 'null title should clear the headline');
  } finally {
    await close();
  }
});

test('/api/map-reviews accepts map_tack but rejects other target types', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const ok = await fetch(`${baseUrl}/api/map-reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'map_tack', target_id: 'spot-1', rating: 5, comment: 'nice view' }),
    });
    assert.equal(ok.status, 201);

    const rejected = await fetch(`${baseUrl}/api/map-reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'course', target_id: 'c-101', rating: 5, comment: 'nope' }),
    });
    assert.equal(rejected.status, 400);

    const badRead = await fetch(`${baseUrl}/api/map-reviews?target_type=course&target_id=c-101`);
    assert.equal(badRead.status, 400);
  } finally {
    await close();
  }
});

test('a review written via /api/reviews shares the store with /api/map-reviews', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'map_tack', target_id: 'shared-spot', rating: 4, comment: 'shared' }),
    });
    const res = await fetch(`${baseUrl}/api/map-reviews?target_type=map_tack&target_id=shared-spot`);
    const body = await res.json();
    assert.equal(body.total, 1);
    assert.equal(body.reviews[0].comment, 'shared');
  } finally {
    await close();
  }
});

test('POST /api/reviews requires auth and valid fields', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const noAuth = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_type: 'course', target_id: 'c-101', rating: 5, comment: 'x' }),
    });
    assert.equal(noAuth.status, 401);

    const badType = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'nope', target_id: 'x', rating: 5, comment: 'x' }),
    });
    assert.equal(badType.status, 400);

    const badRating = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'course', target_id: 'x', rating: 9, comment: 'x' }),
    });
    assert.equal(badRating.status, 400);
  } finally {
    await close();
  }
});
