// HTTP hardening for the API server: CORS allowlist, security headers,
// request body limit and rate limits.
import cors from 'cors';
import express from 'express';
import type { Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Options } from 'express-rate-limit';
import helmet from 'helmet';

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const DEV_ORIGIN = 'http://localhost:5173';
const BODY_LIMIT = '100kb';

// Requests that only read data don't count against the write limit.
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const WRITE_LIMITED_PATHS = [
  '/api/reviews',
  '/api/map-reviews',
  '/api/roommates',
  '/api/course-plans',
  '/api/forum',
  '/api/plan',
  '/api/users/me',
  '/api/users/me/profile',
  '/api/users/me/profile-picture',
];

/** Origins allowed to call the API from a browser (comma-separated ALLOWED_ORIGINS). */
function allowedOrigins() {
  const configured = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (configured.length > 0) return configured;

  if (process.env.NODE_ENV === 'production') {
    console.warn('[UniVerse Server] ALLOWED_ORIGINS is not set: cross-origin requests are not allowed.');
    return [];
  }
  return [DEV_ORIGIN];
}

/** Origin of an http(s) URL, or null (with a warning) if it isn't one. */
function endpointOrigin(endpoint: string): string | null {
  // "localhost:9000" parses without error, as a URL whose scheme is "localhost:"
  try {
    const { protocol, origin } = new URL(endpoint);
    if (protocol === 'http:' || protocol === 'https:') return origin;
  } catch {
    // not a URL at all: fall through to the warning
  }
  console.warn('[UniVerse Server] S3_ENDPOINT must start with http:// or https://; leaving it out of the CSP.');
  return null;
}

/** Where the browser uploads and downloads profile pictures, if S3 is set up. */
function s3Origin() {
  const { S3_ENDPOINT, S3_BUCKET, S3_REGION } = process.env;
  if (S3_ENDPOINT) return endpointOrigin(S3_ENDPOINT);
  if (S3_BUCKET) return `https://${S3_BUCKET}.s3.${S3_REGION || 'us-east-1'}.amazonaws.com`;
  return null;
}

function securityHeaders() {
  const s3 = s3Origin();
  const withS3 = (sources: string[]) => (s3 ? [...sources, s3] : sources);

  return helmet({
    // Google sign-in popups need to talk to the page that opened them, should
    // this server ever serve the web pages too.
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://accounts.google.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com'],
        frameSrc: ['https://accounts.google.com'],
        connectSrc: withS3(["'self'", 'https://accounts.google.com']),
        imgSrc: withS3([
          "'self'",
          'data:',
          'https://*.googleusercontent.com',
          'https://server.arcgisonline.com',
        ]),
      },
    },
  });
}

function limiter(options: Partial<Options>) {
  return rateLimit({
    windowMs: FIFTEEN_MINUTES,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many requests. Please try again later.' },
    ...options,
  });
}

/** Installs the security middleware. Call before any routes are registered. */
export function applySecurity(app: Express): void {
  // Behind a reverse proxy, every request appears to come from the proxy's
  // address unless Express is told how many proxy hops to trust.
  const proxyHops = Number(process.env.TRUST_PROXY);
  if (Number.isInteger(proxyHops) && proxyHops > 0) {
    app.set('trust proxy', proxyHops);
  }

  app.use(securityHeaders());

  // Requests from other origins get no CORS headers, so the browser blocks
  // them. `credentials` is for cookie-based sessions (STORY-05).
  app.use(cors({ origin: allowedOrigins(), credentials: true }));

  app.use('/api/auth/google', limiter({ limit: 20 }));

  // Only failed calls count, so a busy stream of genuine S3 notifications is
  // never throttled while guessing the webhook secret still is.
  app.use('/webhooks/s3', limiter({ limit: 20, skipSuccessfulRequests: true }));

  app.use(
    WRITE_LIMITED_PATHS,
    limiter({ limit: 60, skip: (req) => READ_METHODS.has(req.method) })
  );

  app.use(express.json({ limit: BODY_LIMIT }));
}
