# UniVerse 🎓

[![React](https://img.shields.io/badge/React-19-61dafb.svg?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646cff.svg?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Express](https://img.shields.io/badge/Express-5-000000.svg?logo=express&logoColor=white)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791.svg?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![AWS S3](https://img.shields.io/badge/AWS-S3-569A31.svg?logo=amazons3&logoColor=white)](https://aws.amazon.com/s3/)

> **UniVerse** is an all-in-one student portal platform engineered to simplify college life by uniting academic degree planning, housing discovery, roommate matching, and verified campus community into a single cohesive experience.

While architected from the ground up to support multiple universities, UniVerse's pilot implementation is built for **UNC Charlotte** (`@charlotte.edu` / `@uncc.edu`) for its inaugural release and software engineering demonstration (ITSC 3155).

---

## Project Status

Students can sign in with a UNC Charlotte Google account, explore the campus map and course catalog, leave reviews, build degree plans, and connect with potential roommates. The app also supports profile management, account data export and deletion, and published course plans and roommate forum posts.

Course catalog and campus map content can use PostgreSQL when configured; bundled sample data and in-memory storage are available for local development when their database URLs are unset and `ALLOW_IN_MEMORY_FALLBACK=true`. User profiles, roommate preferences, reviews, and saved degree plans also use PostgreSQL when configured. In-memory data is temporary. Direct messaging remains planned.

---

## ✨ Key Features

### 🔒 Campus Domain & Google OAuth 2.0 Authentication
- **Institutional Login**: Google Identity Services handles both sign-in and account creation. With no browser OAuth client ID, the app still opens and the sign-in page displays a configuration notice.
- **Domain Gatekeeping**: Restricts access exclusively to verified UNC Charlotte student emails (`@charlotte.edu` and `@uncc.edu`).
- **Session Security**: Uses signed JSON Web Tokens in an HttpOnly session cookie and restores signed-in users through `GET /api/auth/me`. The browser does not read or store the session token.
- **Terms Acceptance**: Requires new accounts to accept the current terms before registration completes.
- **Development Storage**: Supports in-memory storage when a database URL is unset and `ALLOW_IN_MEMORY_FALLBACK=true`; configured but unreachable databases prevent startup.

### 🗺️ Interactive Campus, Housing & Dining Explorer
- **Leaflet & React-Leaflet Integration**: Interactive map centered on the UNC Charlotte campus (`35.3075° N, 80.7337° W`).
- **Dynamic Radius Filter**: Slider control adjusting search radius from 1 to 13 miles with automatic boundary fitting (`MapController`).
- **Categorized Campus Tacks**:
  - 🏠 **Student Housing**: On-campus dorms and off-campus complexes with rent ranges and UNCC safety standards.
  - 🍔 **Dining & Local Spots**: Standalone restaurants and famous Charlotte eateries.
  - 🏬 **Dining Plazas & Hubs**: Consolidated dining plazas (e.g., University City Blvd, Shoppes at University Place) with individual tenant listings.
- **UNC Charlotte Standards**: Badges identifying complexes recognized under Charlotte Off-Campus Housing "Gold Standard" and "Green Standard" tiers.
- **Detailed Place Cards**: Synchronized sidebar cards with distance calculations, pricing tiers, crime/noise indicators, and fly-to map navigation.

### 📚 Academic Course Catalog & Degree Planning
- **Catalog Search & Filtering**: Instant lookup across departments (ITSC, ITIS, ITCS, MATH, etc.), level (1000–4000), credit count, and keywords.
- **Prerequisite Tree Visualizer (`PrereqTreeViewer`)**: Interactive component showing prerequisite and corequisite relationships.
- **Major & Minor Requirement Tracks**: View courses grouped by degree requirements (e.g., Computer Science BS, AI Concentration, Software Engineering).
- **4-Year Degree Planner**:
  - Organize courses across academic years (Freshman, Sophomore, Junior, Senior) and terms (Fall, Spring, Summer).
  - Add custom notes per course, calculate semester credit hours, and adjust schedules.
  - The API requires a valid session and scopes reads and writes to the signed-in student. Plan entries are stored in PostgreSQL when configured.

### 🤝 Roommate Matching & Lifestyle Compatibility
- **Lifestyle Matching Algorithm**: Matches candidates based on budget limits, sleep schedules (Early bird, Night owl, Flexible), cleanliness standards, pet friendliness, and smoking preferences.
- **"My Living Preferences" Profile**: Students configure their own living habits and roommate criteria.
- **Candidate Profiles**: View compatibility percentage scores, major, graduation year, lifestyle tags, and bio.
- **Bookmark & Connect**: Save candidate roommates to a personal shortlist and send outreach connection requests.
- **Profile Sync**: Stores roommate preferences and synchronizes shared profile fields with the user profile.

### ☁️ Cloud Avatar Management (AWS S3)
- **Direct-to-S3 Uploads**: Uses `@aws-sdk/s3-presigned-post` to generate secure, pre-signed upload policies so user avatars upload directly to Amazon S3.
- **Upload Constraints**: Enforces client-side and server-side restrictions on file types (`image/jpeg`, `image/png`, `image/webp`) and file sizes (max 5 MB).
- **Pre-signed Access & Cleanup**: Generates short-lived GET signed URLs for secure private bucket delivery and automated deletion upon avatar updates.
- **MinIO / LocalStack Compatible**: Supports local S3-compatible endpoints for offline development.

**Upload flow.** File bytes never pass through our server (see `src/s3.ts`, `server/s3Routes.ts`, `server/s3Events.ts`, and the browser helpers in `src/api/profilePicture.ts`):

1. **Sign in**: the user logs in with Google, which creates their `users` row (`upload_status = 'PENDING'`).
2. **Request a presigned POST**: `POST /api/users/me/profile-picture` with `{ contentType }`. The server picks the object key, stores it as the pending key with `upload_status = 'UPLOADING'`, and returns the presigned POST. The current picture is kept until the new one is verified, then deleted.
3. **Upload**: the browser posts the file straight to S3 with that presigned POST (S3 enforces the 5 MB limit and content type).
4. **S3 notification (CDC)**: An event relay can forward S3 `ObjectCreated` events to `POST /webhooks/s3` with `Authorization: Bearer $S3_WEBHOOK_SECRET`. The handler sets `upload_status = 'UPLOADED'`.
5. **Display**: `GET /api/users/:id/profile-picture` (`:id` may be `me`) returns a short-lived presigned GET URL for the latest verified picture (409 if there is none). Users can view their own, and those of people looking for roommates.

**Fallback without notifications.** S3 can't deliver notifications to `localhost`, so step 4 never happens in local dev. Instead, after uploading, the browser calls `POST /api/users/me/profile-picture/confirm`, and the server checks S3 itself (the file's size and its first bytes, which must be JPEG, PNG or WebP) before marking the picture `UPLOADED`. The webhook runs the same check, and a file that fails it is deleted. If the browser never confirms (e.g. the tab closed), the next `GET .../profile-picture` runs the same check. The client's word is never trusted, and running this alongside the webhook is safe.

**AWS setup:** configure a working user database and set the `S3_*` variables in `.env`. The server's credentials need `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` and `s3:ListBucket` (without the last, S3 reports a missing file as a permissions error). The picture routes are mounted only when the user database is available and return 503 when S3 is unconfigured. For uploads, add a CORS rule on the bucket allowing `POST` from the site's origin, and optionally relay `s3:ObjectCreated:*` events for the `profile-pictures/` prefix to the webhook (the confirm fallback works without it). `handleS3Event` is transport-agnostic, so it can also be called from a Lambda or SQS consumer.

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | [React 19](https://react.dev/), [Vite 8](https://vitejs.dev/), [Leaflet](https://leafletjs.com/) & [React-Leaflet](https://react-leaflet.js.org/), Modern CSS |
| **Backend & APIs** | [Express 5](https://expressjs.com/), [Node.js](https://nodejs.org/), [tsx](https://github.com/privatenumber/tsx), [CORS](https://github.com/expressjs/cors) |
| **Authentication** | [Google Identity Services](https://developers.google.com/identity), [@react-oauth/google](https://www.npmjs.com/package/@react-oauth/google), [google-auth-library](https://github.com/googleapis/google-auth-library-nodejs), [jsonwebtoken](https://github.com/auth0/node-jsonwebtoken) |
| **Cloud Storage** | [AWS SDK for JavaScript v3](https://aws.amazon.com/sdk-for-javascript/) (`@aws-sdk/client-s3`, `@aws-sdk/s3-presigned-post`, `@aws-sdk/s3-request-presigner`) |
| **Database & ORM** | [PostgreSQL 16](https://www.postgresql.org/), [Kysely](https://kysely.dev/) (Type-safe SQL query builder), `pg` driver |
| **DevOps & Tooling** | [Docker](https://www.docker.com/) & Docker Compose, [Concurrently](https://github.com/open-cli-tools/concurrently), [ESLint](https://eslint.org/) |

---

## 🏛️ System Architecture

### Multi-Database Topology

Docker Compose runs six PostgreSQL 16 services on localhost. The domain schemas are described in [the ERD](docs/ERD.md).

| Compose service | Local port | Connection variable |
| --- | --- | --- |
| `user-db` | 5433 | `USER_DATABASE_URL` |
| `course-db` | 5434 | `COURSE_DATABASE_URL` |
| `roommate-db` | 5435 | `ROOMMATE_DATABASE_URL` |
| `map-tack-db` | 5436 | `MAP_TACK_DATABASE_URL` |
| `forum-db` | 5437 | `FORUM_DATABASE_URL` |
| `course-plan-db` | 5438 | `COURSE_PLAN_DATABASE_URL` |

Express runs migrations for configured databases at startup. A configured database must be reachable or startup fails. When a database URL is unset, development can use an in-memory fallback only if `ALLOW_IN_MEMORY_FALLBACK=true`; production never uses this fallback. The migration CLI applies the schema to any of the six databases with a connection URL. Applying a schema does not populate the catalog or campus map; run `npm run db:seed` to populate the course and map databases. `COURSE_PLAN_DATABASE_URL` requires `COURSE_DATABASE_URL`.

### Backend API & Dev Server Integration

| Routes | Purpose |
| --- | --- |
| `GET /api/health` | Express service health |
| `POST /api/auth/google`, `GET /api/auth/me`, `POST /api/auth/logout` | Google sign-in, session restoration, and sign-out |
| `/api/departments`, `/api/courses`, `/api/majors`, `/api/minors` | Course catalog and degree requirements |
| `/api/plan` | Authenticated degree plan management, backed by the course-plan database when configured |
| `/api/reviews`, `/api/map-reviews` | Academic and campus map reviews |
| `/api/map-tacks` | Campus map locations, backed by the map database when configured |
| `/api/roommates` | Candidate discovery, preferences, bookmarks, and connection requests |
| `/api/users/me/profile`, `/api/users/me/export`, `/api/users/me` | Profile management, account data export, and account deletion |
| `/api/course-plans/posts`, `/api/forum/roommates` | Published course plans and roommate forum posts |
| `/api/users/*/profile-picture`, `/webhooks/s3` | Verified profile picture uploads and S3 event handling |

Express applies Helmet security headers, a CORS allowlist, a 100 KB JSON body limit, and rate limits for Google sign-in, failed S3 webhook requests, and selected API writes. Vite proxies `/api` to Express on port 5001 during development.

---

## 🚀 Getting Started

### Prerequisites

- Node.js 24.19.0 or newer and npm
- Docker with Compose for optional local PostgreSQL services
- A Google OAuth web client for campus sign-in

### Installation

1. Clone the repository and install the locked dependencies.

   ```bash
   git clone https://github.com/mderyugaTheYounger/UniVerse.git
   cd UniVerse
   npm ci
   cp .env.example .env
   ```

   Node.js 24.19.0 is pinned in `.nvmrc` for the project's supported CI runtime (with nvm, run `nvm install && nvm use`). npm does not block installs on other Node versions.
   GitHub Actions uses the exact version in `.nvmrc` for pull request checks.

2. Generate a signing secret and paste the output as the value of `JWT_SECRET` in the root `.env`. Express refuses to start with a missing or blank secret. It trims surrounding whitespace before using the secret for signing and verification.

   ```bash
   openssl rand -hex 32
   ```

3. Set `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` to the same Google OAuth web client ID. Add `http://localhost:5173` to the client's authorized JavaScript origins. When developing without Google sign-in, clear both template values. Clear the example `S3_BUCKET` as well if you are skipping profile picture uploads.

4. To use local PostgreSQL, copy `src/database/.env.example`, choose local database credentials, and update the connection URLs to match. Put the URLs for the databases you want to use in the **root** `.env` so Express and the migration CLI can read them. If you skip PostgreSQL, clear the database URLs in the root `.env`.

   ```bash
   cp src/database/.env.example src/database/.env
   docker compose --env-file src/database/.env -f src/database/docker-compose.yaml up -d
   npm run db:migrate
   ```

   The CLI skips databases with no configured URL. Run it once the containers are ready to accept connections.

5. Start Express and Vite with `npm run dev`, then open [http://localhost:5173](http://localhost:5173).

### Production configuration

- Set `NODE_ENV=production` on the Express service. This enables the required `GOOGLE_CLIENT_ID` check and the 32-character minimum for `JWT_SECRET`.
- Set the matching `VITE_GOOGLE_CLIENT_ID` **before** running `npm run build`. Add your deployed frontend origin to the OAuth client's authorized JavaScript origins.
- Configure the static host or reverse proxy to forward `/api/*` to Express. Set `ALLOWED_ORIGINS` to the comma-separated browser origins permitted to call Express across origins. Set `TRUST_PROXY` to the number of trusted proxy hops if applicable.
- Configure the PostgreSQL URLs for persistent account, forum, and roommate data. Set S3 configuration and credentials if enabling profile picture uploads.

---

## 📜 Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Concurrently starts the Express backend server (`server/index.ts`) and Vite frontend dev server. |
| `npm run client` | Starts only the Vite frontend dev server (port `5173`). |
| `npm run server` | Starts only the Express backend authentication server (port `5001`) via `tsx`. |
| `npm start` | Starts the backend for production with plain Node (Node 24 runs `server/index.ts` natively, so `tsx` is not needed). Use this as the Render start command. |
| `npm run build` | Compiles and bundles production assets into `dist/`. |
| `npm test` | Runs the full automated test suite with Node's built-in test runner. |
| `npm run preview` | Locally serves and previews the production build from `dist/`. |
| `npm run db:migrate` | Applies migrations for configured PostgreSQL databases. |
| `npm run lint` | Runs ESLint across the codebase to check syntax and code quality. |

GitHub Actions runs the tests, TypeScript check, dependency audit, lint, and production build on every pull request and every push to `main`.

---

## 📁 Project Structure

```text
UniVerse/
├── docs/
│   ├── ARCHITECTURE.md                 # Backend architecture and database behavior
│   └── ERD.md                          # Entity Relationship Diagram
├── public/
│   ├── UniVerseLogo.png                # Main UniVerse branding logo
│   ├── UniVerseSmallLogo.png           # Small logo and favicon asset
│   ├── hero-campus.jpg                 # Landing page hero photography
│   └── campus-panorama.jpg             # Campus panorama visual asset
├── server/
│   ├── index.ts                        # Express API, Google OAuth, and startup checks
│   ├── courseRoutes.ts                 # Course catalog and authenticated degree plan routes
│   ├── courseRoutes.test.ts            # Degree plan API integration tests
│   ├── security.ts                     # CORS, security headers, and API rate limits
│   ├── routes/                         # Map reviews and roommate routers
│   ├── s3Routes.ts                     # Profile picture routes (presigned POST/GET, S3 webhook)
│   ├── s3Events.ts                     # S3 ObjectCreated notification handler
│   └── profilePictureVerify.ts         # Checks uploaded files before they become pictures
├── src/
│   ├── components/
│   │   ├── LandingPage.tsx             # Public landing page with portal navigation
│   │   ├── LoginPage.tsx               # Campus-restricted Sign-in / Sign-up with Google OAuth
│   │   ├── ProfilePage.tsx             # Student profile dashboard & lifestyle preferences
│   │   ├── Map.tsx                     # Interactive Leaflet campus & housing explorer
│   │   ├── CourseCatalogPage.tsx       # Course catalog, major requirements & 4-year degree planner
│   │   ├── CourseCatalogPage.css       # Catalog & planner styling
│   │   ├── PrereqTreeViewer.tsx        # Visual prerequisite dependency tree viewer
│   │   ├── PrereqTreeViewer.css        # Tree visualizer styling
│   │   ├── RoommateFinderPage.tsx      # Roommate finder & lifestyle compatibility matching
│   │   └── RoommateFinderPage.css      # Roommate page styling
│   ├── database/
│   │   ├── docker-compose.yaml         # Multi-database container orchestration (ports 5433–5438)
│   │   ├── .env.example                # Database connection strings template
│   │   ├── init/                      # User, forum, and roommate initialization SQL
│   │   ├── migrate.ts                 # Migration CLI for all six database schemas
│   │   ├── forumDB.ts                 # Reviews and community posts
│   │   ├── userDB.ts                   # User, profile, and university schema & Kysely helpers
│   │   ├── courseDB.ts                 # Departments, courses, prerequisites, majors schema
│   │   ├── coursePlanDB.ts             # Course plan entries schema & planner helpers
│   │   ├── roommateDB.ts               # Roommate preference schema & matching queries
│   │   └── mapTackDB.ts                # Housing, food places, and map pins schema & helpers
│   ├── data/
│   │   ├── mappingData.ts              # Verified Charlotte housing & dining dataset with tiers
│   │   ├── mockCourseData.ts           # UNC Charlotte course, department, major & prerequisite data
│   │   └── mockRoommateData.ts         # Roommate candidates dataset and filter algorithms
│   ├── s3.ts                           # AWS S3 avatar upload & pre-signed URL management
│   ├── App.tsx                         # Main client routing and view controller
│   ├── App.css                         # Global application layout styling
│   ├── index.css                       # Base stylesheet & reset rules
│   └── main.tsx                        # React root entrypoint
├── .env.example                        # Template environment variables
├── eslint.config.js                    # ESLint configuration
├── index.html                          # HTML5 root template
├── package.json                        # Dependencies, scripts, and package metadata
├── tsconfig.json                       # TypeScript compiler options
└── vite.config.ts                      # Vite config: proxies /api to the Express server
```

## License

UniVerse is available under the [MIT License](LICENSE). Third-party assets and dependencies may have separate license terms; see their respective notices and attributions.

---

## 👥 Team & Contributors — ITSC 3155

Developed for **ITSC 3155 - Software Engineering** at the University of North Carolina at Charlotte:

- **Jaden Patterson**
- **Misha Deryuga**
- **Asal Tiwari**
- **Harsimran Singh**
- **Riley Smitherman**
