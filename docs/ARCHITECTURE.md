# UniVerse Backend Architecture

## Database Topology

UniVerse runs six separate PostgreSQL 16 databases (defined in `src/database/docker-compose.yaml` and `.env.example`):

| Service | Host Port | Database | Env Var | Purpose |
| --- | --- | --- | --- | --- |
| `user-db` | `5433` | `user_db` | `USER_DATABASE_URL` | Universities, users, Google OAuth links, profiles, S3 avatar state |
| `course-db` | `5434` | `course_db` | `COURSE_DATABASE_URL` | Departments, courses, majors, minors, prerequisites |
| `roommate-db` | `5435` | `roommate_db` | `ROOMMATE_DATABASE_URL` | Roommate preferences, saved bookmarks, connection requests |
| `map-tack-db` | `5436` | `map_tack_db` | `MAP_TACK_DATABASE_URL` | Housing, food places, and map tack coordinates |
| `forum-db` | `5437` | `forum_db` | `FORUM_DATABASE_URL` | Polymorphic reviews, posted course plans, roommate posts & comments |
| `course-plan-db` | `5438` | `course_plan_db` | `COURSE_PLAN_DATABASE_URL` | Per-user saved degree plan entries |

### Decision: Separate Databases (Option B)

UniVerse keeps these six databases separate rather than merging them into a single database. PostgreSQL does not support cross-database foreign keys or cross-database ACID transactions, and consolidating six existing databases into schemas would require migrating all existing volumes, init scripts, and connection helpers (out of scope for STORY-18).

## Cross-Database Write Patterns

### `PUT /api/roommates/me` (`server/routes/roommates.ts`)

`PUT /api/roommates/me` uses a compensating / best-effort pattern with `roommate_db` as the source of truth:

1. **Primary write:** `upsertRoommatePreference` writes to `roommate_db` first. If this fails, the request fails (`500`) and `user_db` is never touched.
2. **Best-effort secondary sync:** Only after `roommate_db` succeeds, `upsertUserProfileFields` syncs shared fields (`bio`, `interests`, `graduation_year`) to `user_db`.
3. **Partial failure handling:** If the `user_db` sync fails, `roommate_db` is **not** rolled back and the endpoint does **not** return `500`. Instead, it logs the error (without user data or secrets) and returns `{ success: true, profileSynced: false, preference }` (or `profileSynced: true` when both succeed).

### Other Multi-Database Endpoints

- **`DELETE /api/users/me` (`server/routes/users.ts`):** Deletes S3 profile picture objects first (aborting with `502`/`503` before any DB deletion if S3 fails or is unavailable), then deletes user-owned rows across `roommate_db`, `forum_db`, `course_plan_db`, and finally `user_db` (which cascades to `profiles`).
- **`GET /api/users/me/export` (`server/routes/users.ts`):** Reads from `user_db`, `roommate_db`, `forum_db`, and `course_plan_db`, returning `503` if any required database is unavailable.

## Graceful Shutdown (`server/index.ts`)

`server/index.ts` handles `SIGTERM` and `SIGINT` with a single-execution guard:

1. Logs the received signal.
2. Starts a 10-second safety timeout (`process.exit(1)`), marked `.unref()` so it does not keep the event loop alive.
3. Calls `server.close(...)` and `server.closeIdleConnections()` (when available) to stop accepting new requests and close idle keep-alive sockets.
4. Once the HTTP server closes, calls `await Promise.allSettled(dbPools.map((pool) => pool?.destroy()))` across all configured Kysely pools (`db`, `forumDb`, `roommateDb`, `courseDb`, `coursePlanDb`, `mapTackDb`), logging any rejections without crashing.
5. Clears the safety timer and sets `process.exitCode = 0`.

To verify graceful shutdown manually:

```bash
npm run server &
SERVER_PID=$!
kill -TERM $SERVER_PID
wait $SERVER_PID
```

## Future Option

If cross-domain foreign keys and single-transaction atomicity become necessary later, all six databases can be consolidated into one PostgreSQL instance using separate schemas (`user`, `course`, `course_plan`, `roommate`, `map_tack`, `forum`). Tradeoffs: gains true ACID transactions and real foreign keys across domains, at the cost of a one-time data/volume migration and losing independent per-service database scaling.
