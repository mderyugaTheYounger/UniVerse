import express from 'express';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import { CAMPUS_EMAIL_REQUIRED, isCampusEmail } from '../src/auth/campusEmail.js';
import { newAccountTermsAcceptance, TERMS_VERSION, TermsAcceptanceRequiredError } from '../src/auth/terms.ts';
import {
  createUserDB,
  findOrCreateGoogleUser,
  GoogleAccountConflictError,
  getUserWithProfile,
  up as migrateUserDB,
  getDisplayNamesByIds,
} from '../src/database/userDB.ts';
import { createS3Router } from './s3Routes.ts';
import { deleteObject, isS3Configured } from '../src/s3.ts';
import { createCourseRouter } from './courseRoutes.js';
import {
  createRoommateDB,
  getRoommatePreferenceByUserId,
  up as migrateRoommateDB,
} from '../src/database/roommateDB.ts';
import { createCourseDB, up as migrateCourseDB } from '../src/database/courseDB.ts';
import { createCoursePlanDB, up as migrateCoursePlanDB } from '../src/database/coursePlanDB.ts';
import { createMapTackDB, up as migrateMapTackDB } from '../src/database/mapTackDB.ts';
import {
  createForumDB,
  up as migrateForumDB,
  createReview,
  getReviewsByTarget,
  getReviewSummary,
  getReviewById,
  updateReview,
  deleteReview,
  createPostedCoursePlan,
  getPostedCoursePlans,
  getPostedCoursePlanById,
  deletePostedCoursePlan,
  createRoommatePost,
  queryRoommatePosts,
  getRoommatePostById,
  updateRoommatePost,
  deleteRoommatePost,
  addCommentToPost,
  deleteComment,
} from '../src/database/forumDB.ts';
import { createReviewsRouter } from './routes/reviews.js';
import { createMapTacksRouter } from './routes/mapTacks.js';
import { createRoommatesRouter } from './routes/roommates.js';
import { createUsersRouter } from './routes/users.js';
import { applySecurity } from './security.js';
import { SESSION_COOKIE_NAME, readSessionToken } from './lib/session.js';
import { allowMemoryFallback, openDatabase, requireStore } from './storage.js';

dotenv.config();

function validateEnv() {
  const jwtSecret = process.env.JWT_SECRET?.trim();
  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const isProduction = process.env.NODE_ENV === 'production';

  if (!jwtSecret) {
    console.error('[UniVerse Server] JWT_SECRET is required. Set it before starting the server.');
    process.exit(1);
  }

  if (isProduction && jwtSecret.length < 32) {
    console.error('[UniVerse Server] JWT_SECRET must be at least 32 characters in production.');
    process.exit(1);
  }

  if (!googleClientId) {
    if (isProduction) {
      console.error('[UniVerse Server] GOOGLE_CLIENT_ID is required in production.');
      process.exit(1);
    }
    console.warn('[UniVerse Server] GOOGLE_CLIENT_ID is missing. Google sign-in is disabled.');
  }

  return { jwtSecret, googleClientId };
}

const { jwtSecret: JWT_SECRET, googleClientId: GOOGLE_CLIENT_ID } = validateEnv();
const app = express();
const PORT = process.env.PORT || 5001;

const googleClient = GOOGLE_CLIENT_ID ? new OAuth2Client(GOOGLE_CLIENT_ID) : null;

const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

applySecurity(app);
app.use(cookieParser());

// In-memory stores, used only without a database (see ./storage.js)
const inMemoryUsers = new Map();
let nextUserId = 100;

// Connect and migrate each configured database before accepting requests
const db = await openDatabase({
  name: 'user',
  url: process.env.USER_DATABASE_URL,
  create: createUserDB,
  migrate: migrateUserDB,
});
const forumDb = await openDatabase({
  name: 'forum',
  url: process.env.FORUM_DATABASE_URL,
  create: createForumDB,
  migrate: migrateForumDB,
});
const roommateDb = await openDatabase({
  name: 'roommate',
  url: process.env.ROOMMATE_DATABASE_URL,
  create: createRoommateDB,
  migrate: migrateRoommateDB,
});

app.use(['/api/auth/google', '/api/auth/me'], requireStore(db));
app.use('/api/users', requireStore(db));
app.use(['/api/reviews', '/api/map-reviews', '/api/course-plans', '/api/forum'], requireStore(forumDb));
app.use('/api/roommates', requireStore(roommateDb));

// Course DB connection (STORY-17)
const courseDb = await openDatabase({
  name: 'course',
  url: process.env.COURSE_DATABASE_URL,
  create: createCourseDB,
  migrate: migrateCourseDB,
});

// Course plan DB connection (STORY-17)
const coursePlanDb = await openDatabase({
  name: 'course-plan',
  url: process.env.COURSE_PLAN_DATABASE_URL,
  create: createCoursePlanDB,
  migrate: migrateCoursePlanDB,
});

// Plan entries store course ids as UUIDs, which only the seeded catalog provides
if (coursePlanDb && !courseDb) {
  throw new Error('COURSE_PLAN_DATABASE_URL requires COURSE_DATABASE_URL: saved plans can only reference catalog courses.');
}

// Map tack DB connection (STORY-17)
const mapTackDb = await openDatabase({
  name: 'map-tack',
  url: process.env.MAP_TACK_DATABASE_URL,
  create: createMapTackDB,
  migrate: migrateMapTackDB,
});

if (mapTackDb) {
  const row = await mapTackDb
    .selectFrom('map_tacks')
    .select((eb) => eb.fn.countAll().as('count'))
    .executeTakeFirst();
  if (Number(row?.count ?? 0) === 0) {
    console.warn('[UniVerse Server] Map tack database is empty: run npm run db:seed to populate the campus map.');
  }
}

// In-memory forum fallback stores
let inMemoryReviews = [];
let inMemoryReviewIdSeq = 1;
let inMemoryCoursePlans = [];
let inMemoryCoursePlanIdSeq = 1;
let inMemoryRoommatePosts = [];
let inMemoryRoommatePostIdSeq = 1;
let inMemoryComments = [];
let inMemoryCommentIdSeq = 1;

const VALID_TARGET_TYPES = ['map_tack', 'course', 'major', 'minor', 'course_plan'];

/**
 * Health check endpoint
 */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'UniVerse Auth Server',
    // Commit Render deployed (unset locally); the Deploy workflow checks it.
    commit: process.env.RENDER_GIT_COMMIT || null,
    timestamp: new Date().toISOString(),
  });
});

/**
 * POST /api/auth/google
 * Receives the Google OIDC ID token ('credential') from Google Identity Services,
 * verifies its cryptographic signature & claims with Google, validates campus domain,
 * provisions or links the student in the database, and returns a signed session token.
 */
app.post('/api/auth/google', async (req, res) => {
  if (!googleClient) {
    return res.status(503).json({ error: 'Google sign-in is not configured.' });
  }

  const { credential, acceptedTermsVersion } = req.body ?? {};

  if (!credential) {
    return res.status(400).json({ error: 'Missing credential (ID token) in request body.' });
  }

  try {
    // 1. Cryptographically verify the Google ID token
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    if (!payload) {
      return res.status(401).json({ error: 'Invalid Google token payload.' });
    }

    const {
      sub: googleId,
      email,
      name: displayName,
      picture: avatarUrl,
      email_verified: emailVerified,
      hd: hostedDomain,
    } = payload;

    if (typeof googleId !== 'string' || !googleId) {
      return res.status(401).json({ error: 'Invalid Google token payload.' });
    }

    const normalizedEmail = (email || '').toLowerCase().trim();

    // 2. Strict Campus Domain Enforcement
    if (!isCampusEmail(normalizedEmail)) {
      return res.status(403).json({
        error: CAMPUS_EMAIL_REQUIRED,
        email: normalizedEmail,
      });
    }

    if (!emailVerified) {
      return res.status(403).json({ error: 'Google account email is not verified.' });
    }

    if (hostedDomain !== undefined &&
        !['charlotte.edu', 'uncc.edu'].includes(hostedDomain?.toLowerCase())) {
      return res.status(403).json({ error: CAMPUS_EMAIL_REQUIRED });
    }

    // 3. User Resolution / Database Upsert
    let userRecord = null;

    if (db) {
      // Never invent an in-memory account here: its id would collide with a real one.
      try {
        userRecord = await findOrCreateGoogleUser(db, {
          googleId,
          email: normalizedEmail,
          displayName: displayName || normalizedEmail.split('@')[0],
          avatarUrl: avatarUrl || null,
          acceptedTermsVersion,
        });
      } catch (dbErr) {
        if (dbErr instanceof GoogleAccountConflictError ||
            dbErr instanceof TermsAcceptanceRequiredError) throw dbErr;
        console.error('[UniVerse Server] Sign-in database error:', dbErr);
        if (dbErr.code === '23505') {
          return res.status(409).json({ error: 'This account could not be linked. Please try again.' });
        }
        return res.status(503).json({ error: 'Sign-in is temporarily unavailable. Please try again.' });
      }
    } else {
      // In-memory development mode
      const users = Array.from(inMemoryUsers.values());
      const existing = users.find((u) => u.google_id === googleId) ??
        users.find((u) => u.email === normalizedEmail);

      if (existing) {
        if (existing.google_id != null && existing.google_id !== googleId) {
          throw new GoogleAccountConflictError();
        }
        existing.google_id ??= googleId;
        existing.avatar_url = avatarUrl || existing.avatar_url;
        existing.display_name = existing.display_name || displayName;
        userRecord = existing;
      } else {
        const termsAcceptance = newAccountTermsAcceptance(acceptedTermsVersion);
        userRecord = {
          user_id: nextUserId++,
          university_id: 1,
          email: normalizedEmail,
          display_name: displayName || normalizedEmail.split('@')[0],
          avatar_url: avatarUrl || null,
          google_id: googleId,
          auth_provider: 'google',
          ...termsAcceptance,
          created_at: new Date().toISOString(),
          profile: {
            bio: null,
            interests: null,
            graduation_year: null,
          },
        };
        inMemoryUsers.set(userRecord.user_id, userRecord);
      }
    }

    // 4. Issue session JWT in HttpOnly cookie
    const token = jwt.sign(
      {
        userId: userRecord.user_id,
        email: userRecord.email,
        displayName: userRecord.display_name,
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.cookie(SESSION_COOKIE_NAME, token, {
      ...SESSION_COOKIE_OPTIONS,
      maxAge: SESSION_MAX_AGE_MS,
    });

    return res.status(200).json({
      success: true,
      user: {
        user_id: userRecord.user_id,
        id: userRecord.user_id,
        email: userRecord.email,
        display_name: userRecord.display_name,
        fullName: userRecord.display_name,
        avatar_url: userRecord.avatar_url,
        university_id: userRecord.university_id,
        profile: userRecord.profile || null,
      },
    });
  } catch (err) {
    if (err instanceof TermsAcceptanceRequiredError) {
      return res.status(428).json({
        error: err.message,
        requiredTermsVersion: TERMS_VERSION,
      });
    }
    if (err instanceof GoogleAccountConflictError) {
      return res.status(409).json({ error: err.message });
    }
    console.error('[UniVerse Server] Error verifying Google OAuth token:', err);
    return res.status(401).json({
      error: 'Google authentication failed.',
    });
  }
});

/**
 * POST /api/auth/logout
 * Clears the HttpOnly session cookie.
 */
app.post('/api/auth/logout', (req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS);
  return res.json({ success: true });
});

/**
 * Middleware: Verify JWT from HttpOnly cookie (or Bearer header fallback)
 */
function authenticateToken(req, res, next) {
  const token = readSessionToken(req);

  if (!token) {
    return res.status(401).json({ error: 'No authorization token provided.' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token.' });
    }
    req.user = user;
    next();
  });
}

/**
 * GET /api/auth/me
 * Restores session from stored JWT
 */
app.get('/api/auth/me', authenticateToken, async (req, res) => {
  const userId = req.user.userId;

  if (db) {
    // A failed query is forwarded to the error handler (500)
    const user = await getUserWithProfile(db, userId);

    // No such user: the token is from before the database existed (or the user
    // was deleted). Make the client sign in again, which creates the user.
    if (!user) {
      return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }
    return res.json({ user: { ...user, id: user.user_id, fullName: user.display_name } });
  }

  // In-memory development mode
  const inMem = inMemoryUsers.get(userId);
  if (inMem) {
    const user = { ...inMem, id: inMem.user_id, fullName: inMem.display_name };
    delete user.terms_version;
    delete user.terms_accepted_at;
    return res.json({ user });
  }
  return res.json({
    user: {
      user_id: req.user.userId,
      id: req.user.userId,
      email: req.user.email,
      display_name: req.user.displayName,
      fullName: req.user.displayName,
    },
  });
});

// ============================================================================
// FORUM ROUTES
// ============================================================================

// Map-place reviews (target_type = 'map_tack') – dedicated router
app.use('/api/map-reviews', createReviewsRouter({ forumDb, userDb: db, authenticateToken }));

// Roommate matching, saved bookmarks, and connection requests – dedicated router
app.use('/api/roommates', createRoommatesRouter({ roommateDb, userDb: db, authenticateToken }));

// ---------------------------------------------------------------------------
// Reviews  –  POST /api/reviews  |  GET /api/reviews
// ---------------------------------------------------------------------------
const MAX_REVIEW_TARGET_ID_LEN = 64;
const MAX_REVIEW_TITLE_LEN = 150;
const MAX_REVIEW_COMMENT_LEN = 2000;

async function enrichReviewsWithNames(reviews) {
  if (!reviews.length) return [];
  const userIds = [...new Set(reviews.map((r) => r.user_id).filter((id) => typeof id === 'number'))];
  let nameMap = new Map();

  if (db && userIds.length > 0) {
    try {
      nameMap = await getDisplayNamesByIds(db, userIds);
    } catch (err) {
      console.warn('[UniVerse Forum] Could not load reviewer names:', err.message);
    }
  }

  return reviews.map((r) => ({
    ...r,
    reviewerName:
      nameMap.get(r.user_id) ??
      (db ? undefined : inMemoryUsers.get(r.user_id)?.display_name) ??
      r.reviewerName ??
      'Student',
  }));
}

app.post('/api/reviews', authenticateToken, async (req, res) => {
  const { target_type, target_id, rating, title, comment } = req.body;
  if (!target_type || !target_id || rating === undefined || !comment) {
    return res.status(400).json({ error: 'target_type, target_id, rating, and comment are required.' });
  }
  if (!VALID_TARGET_TYPES.includes(target_type)) {
    return res.status(400).json({ error: `target_type must be one of: ${VALID_TARGET_TYPES.join(', ')}` });
  }
  const normalizedTargetId = String(target_id).trim();
  if (!normalizedTargetId || normalizedTargetId.length > MAX_REVIEW_TARGET_ID_LEN) {
    return res.status(400).json({ error: `target_id must be 1 to ${MAX_REVIEW_TARGET_ID_LEN} characters.` });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'rating must be an integer between 1 and 5.' });
  }
  if (title !== undefined && title !== null) {
    if (typeof title !== 'string') {
      return res.status(400).json({ error: 'title must be a string.' });
    }
    if (title.trim().length > MAX_REVIEW_TITLE_LEN) {
      return res.status(400).json({ error: `title must be at most ${MAX_REVIEW_TITLE_LEN} characters.` });
    }
  }
  if (typeof comment !== 'string' || comment.trim().length === 0) {
    return res.status(400).json({ error: 'comment is required.' });
  }
  if (comment.trim().length > MAX_REVIEW_COMMENT_LEN) {
    return res.status(400).json({ error: `comment must be at most ${MAX_REVIEW_COMMENT_LEN} characters.` });
  }

  const payload = {
    user_id: req.user.userId,
    target_type,
    target_id: normalizedTargetId,
    rating,
    title: typeof title === 'string' && title.trim() ? title.trim() : null,
    comment: comment.trim(),
  };

  const fallbackName =
    req.user.displayName || (!db && inMemoryUsers.get(req.user.userId)?.display_name) || 'Student';

  if (forumDb) {
    try {
      const review = await createReview(forumDb, payload);
      const [enriched] = await enrichReviewsWithNames([{ ...review, reviewerName: fallbackName }]);
      return res.status(201).json({ success: true, review: enriched });
    } catch (err) {
      if (err.message?.includes('uq_user_target_review') || err.code === '23505') {
        return res.status(409).json({ error: 'You have already reviewed this item.' });
      }
      throw err;
    }
  }

  // In-memory development mode
  const dup = inMemoryReviews.find(
    (r) => r.user_id === payload.user_id && r.target_type === payload.target_type && r.target_id === payload.target_id
  );
  if (dup) return res.status(409).json({ error: 'You have already reviewed this item.' });
  const now = new Date().toISOString();
  const review = {
    ...payload,
    review_id: inMemoryReviewIdSeq++,
    reviewerName: fallbackName,
    created_at: now,
    updated_at: now,
  };
  inMemoryReviews.push(review);
  return res.status(201).json({ success: true, review });
});

app.get('/api/reviews', async (req, res) => {
  const { target_type, target_id, limit = '20', offset = '0' } = req.query;
  if (!target_type || !target_id) {
    return res.status(400).json({ error: 'target_type and target_id query params are required.' });
  }
  if (!VALID_TARGET_TYPES.includes(target_type)) {
    return res.status(400).json({ error: `target_type must be one of: ${VALID_TARGET_TYPES.join(', ')}` });
  }
  const normalizedTargetId = String(target_id).trim();
  const lim = Math.max(1, Math.min(100, Number(limit) || 20));
  const off = Math.max(0, Number(offset) || 0);

  if (forumDb) {
    const result = await getReviewsByTarget(forumDb, target_type, normalizedTargetId, lim, off);
    const summary = await getReviewSummary(forumDb, target_type, normalizedTargetId);
    const enriched = await enrichReviewsWithNames(result.reviews);
    return res.json({ reviews: enriched, total: result.total, summary });
  }

  const filtered = inMemoryReviews
    .filter((r) => r.target_type === target_type && r.target_id === normalizedTargetId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const page = filtered.slice(off, off + lim);
  const enriched = await enrichReviewsWithNames(page);
  const avg = filtered.length ? filtered.reduce((s, r) => s + r.rating, 0) / filtered.length : 0;
  return res.json({
    reviews: enriched,
    total: filtered.length,
    summary: {
      target_type,
      target_id: normalizedTargetId,
      avg_rating: Number(avg.toFixed(2)),
      count: filtered.length,
    },
  });
});

app.get('/api/reviews/summary', async (req, res) => {
  const { target_type, target_id } = req.query;
  if (!target_type || !target_id) {
    return res.status(400).json({ error: 'target_type and target_id query params are required.' });
  }
  if (!VALID_TARGET_TYPES.includes(target_type)) {
    return res.status(400).json({ error: `target_type must be one of: ${VALID_TARGET_TYPES.join(', ')}` });
  }
  const normalizedTargetId = String(target_id).trim();

  if (forumDb) {
    const summary = await getReviewSummary(forumDb, target_type, normalizedTargetId);
    return res.json(summary);
  }

  const filtered = inMemoryReviews.filter(
    (r) => r.target_type === target_type && r.target_id === normalizedTargetId
  );
  const avg = filtered.length ? filtered.reduce((s, r) => s + r.rating, 0) / filtered.length : 0;
  return res.json({
    target_type,
    target_id: normalizedTargetId,
    avg_rating: Number(avg.toFixed(2)),
    count: filtered.length,
  });
});

app.put('/api/reviews/:id', authenticateToken, async (req, res) => {
  const reviewId = Number(req.params.id);
  if (!Number.isInteger(reviewId) || reviewId <= 0) {
    return res.status(400).json({ error: 'Invalid review id.' });
  }
  const { rating, title, comment } = req.body;
  if (rating !== undefined && (!Number.isInteger(rating) || rating < 1 || rating > 5)) {
    return res.status(400).json({ error: 'rating must be an integer between 1 and 5.' });
  }
  if (title !== undefined && title !== null) {
    if (typeof title !== 'string') {
      return res.status(400).json({ error: 'title must be a string.' });
    }
    if (title.trim().length > MAX_REVIEW_TITLE_LEN) {
      return res.status(400).json({ error: `title must be at most ${MAX_REVIEW_TITLE_LEN} characters.` });
    }
  }
  if (comment !== undefined) {
    if (typeof comment !== 'string' || comment.trim().length === 0) {
      return res.status(400).json({ error: 'comment must be a non-empty string.' });
    }
    if (comment.trim().length > MAX_REVIEW_COMMENT_LEN) {
      return res.status(400).json({ error: `comment must be at most ${MAX_REVIEW_COMMENT_LEN} characters.` });
    }
  }

  if (forumDb) {
    try {
      const existing = await getReviewById(forumDb, reviewId);
      if (!existing) return res.status(404).json({ error: 'Review not found.' });
      if (existing.user_id !== req.user.userId) return res.status(403).json({ error: 'Not authorized.' });
      const update = {};
      if (rating !== undefined) update.rating = rating;
      if (title !== undefined) update.title = typeof title === 'string' && title.trim() ? title.trim() : null;
      if (comment !== undefined) update.comment = comment.trim();
      const review = await updateReview(forumDb, reviewId, update);
      const [enriched] = await enrichReviewsWithNames([review]);
      return res.json({ success: true, review: enriched });
    } catch (err) {
      console.warn('[UniVerse Forum] updateReview DB error:', err.message);
      return res.status(500).json({ error: 'Failed to update review.' });
    }
  }

  const idx = inMemoryReviews.findIndex((r) => r.review_id === reviewId);
  if (idx === -1) return res.status(404).json({ error: 'Review not found.' });
  if (inMemoryReviews[idx].user_id !== req.user.userId) return res.status(403).json({ error: 'Not authorized.' });
  if (rating !== undefined) inMemoryReviews[idx].rating = rating;
  if (title !== undefined) inMemoryReviews[idx].title = typeof title === 'string' && title.trim() ? title.trim() : null;
  if (comment !== undefined) inMemoryReviews[idx].comment = comment.trim();
  inMemoryReviews[idx].updated_at = new Date().toISOString();
  const [enriched] = await enrichReviewsWithNames([inMemoryReviews[idx]]);
  return res.json({ success: true, review: enriched });
});

app.delete('/api/reviews/:id', authenticateToken, async (req, res) => {
  const reviewId = Number(req.params.id);
  if (!Number.isInteger(reviewId) || reviewId <= 0) {
    return res.status(400).json({ error: 'Invalid review id.' });
  }

  if (forumDb) {
    try {
      const existing = await getReviewById(forumDb, reviewId);
      if (!existing) return res.status(404).json({ error: 'Review not found.' });
      if (existing.user_id !== req.user.userId) return res.status(403).json({ error: 'Not authorized.' });
      await deleteReview(forumDb, reviewId);
      return res.json({ success: true, deleted_id: reviewId });
    } catch (err) {
      console.warn('[UniVerse Forum] deleteReview DB error:', err.message);
      return res.status(500).json({ error: 'Failed to delete review.' });
    }
  }

  const idx = inMemoryReviews.findIndex((r) => r.review_id === reviewId);
  if (idx === -1) return res.status(404).json({ error: 'Review not found.' });
  if (inMemoryReviews[idx].user_id !== req.user.userId) return res.status(403).json({ error: 'Not authorized.' });
  inMemoryReviews.splice(idx, 1);
  return res.json({ success: true, deleted_id: reviewId });
});

// ---------------------------------------------------------------------------
// Posted Course Plans  –  POST /api/course-plans/posts  |  GET /api/course-plans/posts
// ---------------------------------------------------------------------------
app.post('/api/course-plans/posts', authenticateToken, async (req, res) => {
  const { title, description, major_id, plan_data } = req.body;
  if (!title || !plan_data) {
    return res.status(400).json({ error: 'title and plan_data are required.' });
  }

  const payload = {
    user_id: req.user.userId,
    title,
    description: description || null,
    major_id: major_id || null,
    plan_data,
    is_public: true,
  };

  if (forumDb) {
    const plan = await createPostedCoursePlan(forumDb, payload);
    return res.status(201).json({ success: true, plan });
  }

  const now = new Date().toISOString();
  const plan = { ...payload, plan_id: inMemoryCoursePlanIdSeq++, created_at: now, updated_at: now };
  inMemoryCoursePlans.push(plan);
  return res.status(201).json({ success: true, plan });
});

app.get('/api/course-plans/posts', async (req, res) => {
  const { major_id, limit = '20', offset = '0' } = req.query;

  if (forumDb) {
    const result = await getPostedCoursePlans(forumDb, major_id || undefined, Number(limit), Number(offset));
    // Attach review summaries
    const plans = await Promise.all(
      result.plans.map(async (plan) => {
        const summary = await getReviewSummary(forumDb, 'course_plan', String(plan.plan_id));
        return { ...plan, avg_rating: summary.avg_rating, review_count: summary.count };
      })
    );
    return res.json({ plans, total: result.total });
  }

  let filtered = inMemoryCoursePlans.filter((p) => p.is_public);
  if (major_id) filtered = filtered.filter((p) => p.major_id === major_id);
  const page = filtered.slice(Number(offset), Number(offset) + Number(limit));
  const withSummaries = page.map((plan) => {
    const planReviews = inMemoryReviews.filter(
      (r) => r.target_type === 'course_plan' && r.target_id === String(plan.plan_id)
    );
    const avg = planReviews.length ? planReviews.reduce((s, r) => s + r.rating, 0) / planReviews.length : 0;
    return { ...plan, avg_rating: Number(avg.toFixed(2)), review_count: planReviews.length };
  });
  return res.json({ plans: withSummaries, total: filtered.length });
});

app.get('/api/course-plans/posts/:id', async (req, res) => {
  const planId = Number(req.params.id);

  if (forumDb) {
    const plan = await getPostedCoursePlanById(forumDb, planId);
    if (!plan) return res.status(404).json({ error: 'Course plan not found.' });
    const { reviews } = await getReviewsByTarget(forumDb, 'course_plan', String(planId));
    return res.json({ plan, reviews });
  }

  const plan = inMemoryCoursePlans.find((p) => p.plan_id === planId);
  if (!plan) return res.status(404).json({ error: 'Course plan not found.' });
  const reviews = inMemoryReviews.filter(
    (r) => r.target_type === 'course_plan' && r.target_id === String(planId)
  );
  return res.json({ plan, reviews });
});

app.delete('/api/course-plans/posts/:id', authenticateToken, async (req, res) => {
  const planId = Number(req.params.id);

  if (forumDb) {
    try {
      const plan = await getPostedCoursePlanById(forumDb, planId);
      if (!plan) return res.status(404).json({ error: 'Course plan not found.' });
      if (plan.user_id !== req.user.userId) return res.status(403).json({ error: 'Not authorized.' });
      await deletePostedCoursePlan(forumDb, planId);
      return res.json({ success: true, deleted_id: planId });
    } catch (err) {
      console.warn('[UniVerse Forum] deletePostedCoursePlan DB error:', err.message);
      return res.status(500).json({ error: 'Failed to delete course plan.' });
    }
  }

  const idx = inMemoryCoursePlans.findIndex((p) => p.plan_id === planId);
  if (idx === -1) return res.status(404).json({ error: 'Course plan not found.' });
  if (inMemoryCoursePlans[idx].user_id !== req.user.userId) return res.status(403).json({ error: 'Not authorized.' });
  inMemoryCoursePlans.splice(idx, 1);
  return res.json({ success: true, deleted_id: planId });
});

// ---------------------------------------------------------------------------
// Roommate Forum  –  POST /api/forum/roommates  |  GET /api/forum/roommates
// ---------------------------------------------------------------------------
app.post('/api/forum/roommates', authenticateToken, async (req, res) => {
  const { title, description, budget_max, housing_status, location_preference, move_in_term,
    sleep_schedule, cleanliness, pets_ok, smoking_ok, contact_info } = req.body;

  if (!title || !description) {
    return res.status(400).json({ error: 'title and description are required.' });
  }

  const payload = {
    user_id: req.user.userId,
    title,
    description,
    budget_max: budget_max ?? null,
    housing_status: housing_status ?? null,
    location_preference: location_preference ?? null,
    move_in_term: move_in_term ?? null,
    sleep_schedule: sleep_schedule ?? null,
    cleanliness: cleanliness ?? null,
    pets_ok: pets_ok ?? false,
    smoking_ok: smoking_ok ?? false,
    contact_info: contact_info ?? null,
    status: 'open',
  };

  if (forumDb) {
    const post = await createRoommatePost(forumDb, payload);
    return res.status(201).json({ success: true, post });
  }

  const now = new Date().toISOString();
  const post = { ...payload, post_id: inMemoryRoommatePostIdSeq++, created_at: now, updated_at: now };
  inMemoryRoommatePosts.push(post);
  return res.status(201).json({ success: true, post });
});

app.get('/api/forum/roommates', async (req, res) => {
  const { maxBudget, sleepSchedule, cleanliness, petsOk, smokingOk, status = 'open', limit = '20', offset = '0' } = req.query;
  const filters = {
    status,
    limit: Number(limit),
    offset: Number(offset),
    ...(maxBudget !== undefined && { maxBudget: Number(maxBudget) }),
    ...(sleepSchedule && { sleepSchedule }),
    ...(cleanliness && { cleanliness }),
    ...(petsOk !== undefined && { petsOk: petsOk === 'true' }),
    ...(smokingOk !== undefined && { smokingOk: smokingOk === 'true' }),
  };

  if (forumDb) {
    const result = await queryRoommatePosts(forumDb, filters);
    return res.json(result);
  }

  let filtered = inMemoryRoommatePosts.filter((p) => p.status === status);
  if (filters.maxBudget !== undefined) filtered = filtered.filter((p) => p.budget_max == null || p.budget_max <= filters.maxBudget);
  if (filters.sleepSchedule) filtered = filtered.filter((p) => p.sleep_schedule === filters.sleepSchedule);
  if (filters.cleanliness) filtered = filtered.filter((p) => p.cleanliness === filters.cleanliness);
  if (filters.petsOk !== undefined) filtered = filtered.filter((p) => p.pets_ok === filters.petsOk);
  if (filters.smokingOk !== undefined) filtered = filtered.filter((p) => p.smoking_ok === filters.smokingOk);
  const page = filtered.slice(Number(offset), Number(offset) + Number(limit));
  return res.json({ posts: page, total: filtered.length });
});

app.get('/api/forum/roommates/:id', async (req, res) => {
  const postId = Number(req.params.id);

  if (forumDb) {
    const result = await getRoommatePostById(forumDb, postId);
    if (!result) return res.status(404).json({ error: 'Post not found.' });
    return res.json(result);
  }

  const post = inMemoryRoommatePosts.find((p) => p.post_id === postId);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  const comments = inMemoryComments.filter((c) => c.post_id === postId);
  return res.json({ post, comments });
});

app.put('/api/forum/roommates/:id', authenticateToken, async (req, res) => {
  const postId = Number(req.params.id);
  const allowedFields = ['title', 'description', 'budget_max', 'housing_status', 'location_preference',
    'move_in_term', 'sleep_schedule', 'cleanliness', 'pets_ok', 'smoking_ok', 'contact_info', 'status'];
  const update = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) update[field] = req.body[field];
  }

  if (forumDb) {
    try {
      const existing = await forumDb.selectFrom('roommate_posts').selectAll().where('post_id', '=', postId).executeTakeFirst();
      if (!existing) return res.status(404).json({ error: 'Post not found.' });
      if (existing.user_id !== req.user.userId) return res.status(403).json({ error: 'Not authorized.' });
      const post = await updateRoommatePost(forumDb, postId, update);
      return res.json({ success: true, post });
    } catch (err) {
      console.warn('[UniVerse Forum] updateRoommatePost DB error:', err.message);
      return res.status(500).json({ error: 'Failed to update post.' });
    }
  }

  const idx = inMemoryRoommatePosts.findIndex((p) => p.post_id === postId);
  if (idx === -1) return res.status(404).json({ error: 'Post not found.' });
  if (inMemoryRoommatePosts[idx].user_id !== req.user.userId) return res.status(403).json({ error: 'Not authorized.' });
  Object.assign(inMemoryRoommatePosts[idx], update, { updated_at: new Date().toISOString() });
  return res.json({ success: true, post: inMemoryRoommatePosts[idx] });
});

app.delete('/api/forum/roommates/:id', authenticateToken, async (req, res) => {
  const postId = Number(req.params.id);

  if (forumDb) {
    try {
      const existing = await forumDb.selectFrom('roommate_posts').selectAll().where('post_id', '=', postId).executeTakeFirst();
      if (!existing) return res.status(404).json({ error: 'Post not found.' });
      if (existing.user_id !== req.user.userId) return res.status(403).json({ error: 'Not authorized.' });
      await deleteRoommatePost(forumDb, postId);
      return res.json({ success: true, deleted_id: postId });
    } catch (err) {
      console.warn('[UniVerse Forum] deleteRoommatePost DB error:', err.message);
      return res.status(500).json({ error: 'Failed to delete post.' });
    }
  }

  const idx = inMemoryRoommatePosts.findIndex((p) => p.post_id === postId);
  if (idx === -1) return res.status(404).json({ error: 'Post not found.' });
  if (inMemoryRoommatePosts[idx].user_id !== req.user.userId) return res.status(403).json({ error: 'Not authorized.' });
  inMemoryRoommatePosts.splice(idx, 1);
  inMemoryComments = inMemoryComments.filter((c) => c.post_id !== postId);
  return res.json({ success: true, deleted_id: postId });
});

app.post('/api/forum/roommates/:id/comments', authenticateToken, async (req, res) => {
  const postId = Number(req.params.id);
  const { content, parent_comment_id } = req.body;
  if (!content) return res.status(400).json({ error: 'content is required.' });

  const payload = {
    post_id: postId,
    user_id: req.user.userId,
    content,
    parent_comment_id: parent_comment_id ?? null,
  };

  if (forumDb) {
    const postExists = await forumDb.selectFrom('roommate_posts').select('post_id').where('post_id', '=', postId).executeTakeFirst();
    if (!postExists) return res.status(404).json({ error: 'Post not found.' });
    const comment = await addCommentToPost(forumDb, payload);
    return res.status(201).json({ success: true, comment });
  }

  const postExists = inMemoryRoommatePosts.find((p) => p.post_id === postId);
  if (!postExists) return res.status(404).json({ error: 'Post not found.' });
  const now = new Date().toISOString();
  const comment = { ...payload, comment_id: inMemoryCommentIdSeq++, created_at: now };
  inMemoryComments.push(comment);
  return res.status(201).json({ success: true, comment });
});

app.delete('/api/forum/roommates/comments/:id', authenticateToken, async (req, res) => {
  const commentId = Number(req.params.id);

  if (forumDb) {
    try {
      const existing = await forumDb.selectFrom('roommate_post_comments').selectAll().where('comment_id', '=', commentId).executeTakeFirst();
      if (!existing) return res.status(404).json({ error: 'Comment not found.' });
      if (existing.user_id !== req.user.userId) return res.status(403).json({ error: 'Not authorized.' });
      await deleteComment(forumDb, commentId);
      return res.json({ success: true, deleted_id: commentId });
    } catch (err) {
      console.warn('[UniVerse Forum] deleteComment DB error:', err.message);
      return res.status(500).json({ error: 'Failed to delete comment.' });
    }
  }

  const idx = inMemoryComments.findIndex((c) => c.comment_id === commentId);
  if (idx === -1) return res.status(404).json({ error: 'Comment not found.' });
  if (inMemoryComments[idx].user_id !== req.user.userId) return res.status(403).json({ error: 'Not authorized.' });
  // Also remove child replies
  const idsToRemove = new Set([commentId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of inMemoryComments) {
      if (idsToRemove.has(c.parent_comment_id) && !idsToRemove.has(c.comment_id)) {
        idsToRemove.add(c.comment_id);
        changed = true;
      }
    }
  }
  inMemoryComments = inMemoryComments.filter((c) => !idsToRemove.has(c.comment_id));
  return res.json({ success: true, deleted_id: commentId });
});

// Map place pins (STORY-17): PostgreSQL-backed with mock fallback when unconfigured
app.use('/api/map-tacks', createMapTacksRouter({ mapTackDb, allowMemoryFallback: allowMemoryFallback() }));

// Course catalog and course plan: real DBs when configured, mock/in-memory otherwise
app.use(createCourseRouter({ courseDb, coursePlanDb, authenticateToken, allowMemoryFallback: allowMemoryFallback() }));

// User profile, export, and account deletion routes (/api/users/me/*)
app.use(
  '/api/users',
  createUsersRouter({
    userDb: db,
    roommateDb,
    forumDb,
    coursePlanDb,
    authenticateToken,
    allowMemoryFallback: allowMemoryFallback(),
    deleteS3Object: deleteObject,
    isS3ConfiguredFn: isS3Configured,
    sessionCookieName: SESSION_COOKIE_NAME,
    sessionCookieOptions: SESSION_COOKIE_OPTIONS,
  })
);

// Profile pictures in S3 (presigned POST/GET + S3 event webhook). Needs the database.
if (db) {
  app.use(
    createS3Router({
      db,
      authenticate: authenticateToken,
      webhookSecret: process.env.S3_WEBHOOK_SECRET,
      isSeekingRoommate: async (userId) =>
        roommateDb
          ? (await getRoommatePreferenceByUserId(roommateDb, userId))?.is_seeking === true
          : false,
    })
  );
} else {
  console.warn('[UniVerse Server] USER_DATABASE_URL not set: profile picture routes are disabled.');
}

// Unexpected errors in async route handlers (Express 5 forwards rejections here)
// eslint-disable-next-line no-unused-vars -- Express identifies error handlers by their 4 arguments
app.use((err, req, res, _next) => {
  // Bad requests rejected by the body parser (too large, malformed JSON)
  const status = err?.status ?? err?.statusCode;
  if (status >= 400 && status < 500) {
    const error = status === 413 ? 'Request body is too large.' : 'Invalid request.';
    return res.status(status).json({ error });
  }
  console.error('[UniVerse Server] Unhandled error:', err);
  // Unique constraint violation
  if (err?.code === '23505') {
    return res.status(409).json({ error: 'That already exists.' });
  }
  res.status(500).json({ error: 'Internal server error.' });
});

const server = app.listen(PORT, () => {
  console.log(`[UniVerse Server] Express backend running on http://localhost:${PORT}`);
  console.log(`[UniVerse Server] Google OAuth Client ID: ${GOOGLE_CLIENT_ID ? 'Loaded' : 'Not configured'}`);
});

// Graceful shutdown: close HTTP server, then destroy all active DB pools.
const dbPools = [db, forumDb, roommateDb, courseDb, coursePlanDb, mapTackDb].filter(Boolean);
let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[UniVerse Server] Received ${signal}; starting graceful shutdown...`);

  const forceTimer = setTimeout(() => {
    console.error('[UniVerse Server] Shutdown timed out after 10s; forcing exit.');
    process.exit(1);
  }, 10_000);
  forceTimer.unref();

  server.close(async (closeErr) => {
    if (closeErr) {
      console.error('[UniVerse Server] Error closing HTTP server:', closeErr);
    }

    const results = await Promise.allSettled(dbPools.map((pool) => pool?.destroy()));
    for (const res of results) {
      if (res.status === 'rejected') {
        console.error('[UniVerse Server] Failed to close DB pool:', res.reason);
      }
    }

    clearTimeout(forceTimer);
    console.log('[UniVerse Server] Shutdown complete.');
    process.exitCode = 0;
  });

  if (typeof server.closeIdleConnections === 'function') {
    // An in-flight request can still keep the server open until the 10-second forced-exit timeout.
    server.closeIdleConnections();
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
