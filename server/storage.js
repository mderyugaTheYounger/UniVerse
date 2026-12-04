// Rules for when the server may keep data in memory instead of PostgreSQL.
//
// A configured database is the only store for its data: if a query fails, the
// request fails. In-memory storage is a local-development mode that has to be
// switched on, because anything written there is lost on restart.

/** True only when in-memory storage was explicitly enabled outside production. */
export function allowMemoryFallback() {
  return process.env.ALLOW_IN_MEMORY_FALLBACK === 'true' && process.env.NODE_ENV !== 'production';
}

/**
 * Connects to a database and brings its tables up to date.
 *
 * Returns null only when no URL is set. A configured database that cannot be
 * prepared always throws, which stops server startup, even when in-memory
 * storage is allowed: falling back would let temporary ids from memory end up
 * in records kept by the other databases.
 */
export async function openDatabase({ name, url, create, migrate }) {
  if (!url) {
    const effect = allowMemoryFallback() ? 'using in-memory storage' : 'its features will return 503';
    console.warn(`[UniVerse Server] No ${name} database URL set: ${effect}.`);
    return null;
  }

  let db = null;
  try {
    db = create(url);
    await migrate(db);
    console.log(`[UniVerse Server] The ${name} database is ready.`);
    return db;
  } catch (err) {
    await db?.destroy().catch(() => {});
    throw new Error(`Could not prepare the ${name} database: ${err.message}`, { cause: err });
  }
}

/** Rejects requests with 503 when there is neither a database nor permission to use memory. */
export function requireStore(db) {
  return (req, res, next) => {
    if (db || allowMemoryFallback()) return next();
    return res.status(503).json({ error: 'This feature is temporarily unavailable.' });
  };
}
