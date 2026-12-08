// DELETE /api/users/me/profile-picture: going back to the Google avatar.
// Run with: npx tsx --test server/profilePictureReset.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import express, { type RequestHandler } from 'express';
import type { Kysely } from 'kysely';
import type { UserDatabase } from '../src/database/userDB.ts';
import { createS3Router } from './s3Routes.ts';

type Row = {
  user_id: number;
  s3_object_key: string | null;
  pending_s3_object_key: string | null;
  upload_status: string;
};

// "Authorization: Bearer user-<id>" signs in as that user, like users.test.js
const authenticate: RequestHandler = (req, res, next) => {
  const match = req.get('authorization')?.match(/^Bearer user-(\d+)$/);
  if (!match) {
    res.status(401).json({ error: 'No authorization token provided.' });
    return;
  }
  (req as typeof req & { user: { userId: number } }).user = { userId: Number(match[1]) };
  next();
};

/** Just enough of Kysely for clearProfilePicture: one locked read, one update. */
function createMockDb(rows: Row[]) {
  const byId = (id: unknown) => rows.find((row) => row.user_id === id);
  const trx = {
    selectFrom() {
      let id: unknown;
      const query = {
        select: () => query,
        where: (_col: string, _op: string, value: unknown) => ((id = value), query),
        forUpdate: () => query,
        executeTakeFirst: async () => {
          const row = byId(id);
          return row && { ...row };
        },
      };
      return query;
    },
    updateTable() {
      let changes: Partial<Row> = {};
      let id: unknown;
      const query = {
        set: (values: Partial<Row>) => ((changes = values), query),
        where: (_col: string, _op: string, value: unknown) => ((id = value), query),
        execute: async () => {
          const row = byId(id);
          if (row) Object.assign(row, changes);
        },
      };
      return query;
    },
  };
  return {
    transaction: () => ({ execute: (callback: (t: typeof trx) => unknown) => callback(trx) }),
  } as unknown as Kysely<UserDatabase>;
}

async function startServer(rows: Row[], deletePicture: (key: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  app.use(
    createS3Router({
      db: createMockDb(rows),
      authenticate,
      webhookSecret: undefined,
      isSeekingRoommate: async () => false,
      deletePicture,
    })
  );
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address() as { port: number };
  return {
    reset: (userId?: number) =>
      fetch(`http://127.0.0.1:${port}/api/users/me/profile-picture`, {
        method: 'DELETE',
        headers: userId ? { Authorization: `Bearer user-${userId}` } : {},
      }),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function withBucket() {
  const before = process.env.S3_BUCKET;
  process.env.S3_BUCKET = 'test-bucket';
  return () => {
    if (before === undefined) delete process.env.S3_BUCKET;
    else process.env.S3_BUCKET = before;
  };
}

test('reset removes the uploaded and pending pictures and deletes both files', async (t) => {
  t.after(withBucket());
  const rows: Row[] = [
    {
      user_id: 1,
      s3_object_key: 'profile-pictures/1/current.png',
      pending_s3_object_key: 'profile-pictures/1/in-progress.png',
      upload_status: 'UPLOADING',
    },
    { user_id: 2, s3_object_key: 'profile-pictures/2/theirs.png', pending_s3_object_key: null, upload_status: 'UPLOADED' },
  ];
  const deleted: string[] = [];
  const server = await startServer(rows, async (key) => {
    deleted.push(key);
  });
  t.after(server.close);

  const res = await server.reset(1);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'PENDING' });
  assert.deepEqual(rows[0], {
    user_id: 1,
    s3_object_key: null,
    pending_s3_object_key: null,
    upload_status: 'PENDING',
  });
  assert.deepEqual(deleted.sort(), ['profile-pictures/1/current.png', 'profile-pictures/1/in-progress.png']);
  // Another user's picture is untouched
  assert.equal(rows[1].s3_object_key, 'profile-pictures/2/theirs.png');
});

test('reset is safe to repeat when the user already shows the Google avatar', async (t) => {
  t.after(withBucket());
  const rows: Row[] = [{ user_id: 1, s3_object_key: null, pending_s3_object_key: null, upload_status: 'PENDING' }];
  const deleted: string[] = [];
  const server = await startServer(rows, async (key) => {
    deleted.push(key);
  });
  t.after(server.close);

  const res = await server.reset(1);
  assert.equal(res.status, 200);
  assert.deepEqual(deleted, []);
  assert.equal(rows[0].upload_status, 'PENDING');
});

test('reset still succeeds when S3 fails to delete the old file', async (t) => {
  t.after(withBucket());
  const rows: Row[] = [
    { user_id: 1, s3_object_key: 'profile-pictures/1/current.png', pending_s3_object_key: null, upload_status: 'UPLOADED' },
  ];
  const server = await startServer(rows, async () => {
    throw new Error('S3 is down');
  });
  t.after(server.close);
  t.mock.method(console, 'warn', () => {});

  const res = await server.reset(1);
  assert.equal(res.status, 200);
  assert.equal(rows[0].s3_object_key, null);
});

test('reset requires a signed-in, existing user', async (t) => {
  t.after(withBucket());
  const server = await startServer([], async () => {});
  t.after(server.close);

  assert.equal((await server.reset()).status, 401);
  assert.equal((await server.reset(99)).status, 404);
});

test('reset returns 503 when profile pictures are turned off', async (t) => {
  const before = process.env.S3_BUCKET;
  delete process.env.S3_BUCKET;
  t.after(() => {
    if (before !== undefined) process.env.S3_BUCKET = before;
  });
  const server = await startServer([], async () => {});
  t.after(server.close);

  assert.equal((await server.reset(1)).status, 503);
});
