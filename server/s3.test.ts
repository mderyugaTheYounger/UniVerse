import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Kysely } from 'kysely';
import type { ProfilePictureState, UserDatabase } from '../src/database/userDB.ts';
import { isImageHeader } from '../src/s3.ts';
import { handleS3Event } from './s3Events.ts';
import { verifyUpload } from './profilePictureVerify.ts';
import { createS3Router } from './s3Routes.ts';

// These tests inject fakes for every db-touching dependency, so the db is never used.
const fakeDb = {} as Kysely<UserDatabase>;
type VerifyOperations = NonNullable<Parameters<typeof verifyUpload>[2]>;

test('image magic byte validation recognizes JPEG, PNG, and WebP headers', () => {
  assert.equal(isImageHeader(Uint8Array.from([0xff, 0xd8, 0xff, 0x00])), true);
  assert.equal(isImageHeader(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), true);
  assert.equal(isImageHeader(Buffer.from('RIFFxxxxWEBP', 'latin1')), true);
  assert.equal(isImageHeader(Buffer.from('<script>bad', 'utf8')), false);
});

test('S3 event handler confirms matching bucket objects and ignores unrelated events', async () => {
  const previousBucket = process.env.S3_BUCKET;
  process.env.S3_BUCKET = 'universe-test';
  try {
    const called: string[] = [];
    const result = await handleS3Event(fakeDb, { Records: [
      { eventName: 'ObjectCreated:Post', s3: { bucket: { name: 'universe-test' }, object: { key: 'profile-pictures%2F8%2Fpic.png' } } },
      { eventName: 'ObjectRemoved:Delete', s3: { bucket: { name: 'universe-test' }, object: { key: 'profile-pictures%2F8%2Fold.png' } } },
      { eventName: 'ObjectCreated:Post', s3: { bucket: { name: 'other' }, object: { key: 'profile-pictures%2F8%2Fother.png' } } },
    ] }, async (_db: unknown, key: string) => { called.push(key); return 'confirmed'; });
    assert.deepEqual(called, ['profile-pictures/8/pic.png']);
    assert.deepEqual(result.confirmed, ['profile-pictures/8/pic.png']);
    assert.equal(result.ignored, 2);
  } finally {
    if (previousBucket === undefined) delete process.env.S3_BUCKET;
    else process.env.S3_BUCKET = previousBucket;
  }
});

test('verifyUpload deletes invalid uploads and orphans, and deletes replaced images after confirmation', async () => {
  const deleted: string[] = [];
  const discarded: string[] = [];
  const base: VerifyOperations = {
    findProfilePictureOwner: async () => ({ user_id: 8 }) as ProfilePictureState,
    inspectUpload: async () => 'invalid',
    discardProfilePictureKey: async (_db, key) => { discarded.push(key); },
    markProfilePictureUploaded: async () => ({ user_id: 8, replacedKey: 'profile-pictures/8/old.png' }),
    deleteObject: async (key) => { deleted.push(key); },
  };
  assert.equal(await verifyUpload(fakeDb, 'profile-pictures/8/bad.png', base), 'rejected');
  assert.deepEqual(discarded, ['profile-pictures/8/bad.png']);
  assert.deepEqual(deleted, ['profile-pictures/8/bad.png']);

  assert.equal(await verifyUpload(fakeDb, 'profile-pictures/8/new.png', {
    ...base,
    inspectUpload: async () => 'valid',
  }), 'confirmed');
  assert.deepEqual(deleted.slice(1), ['profile-pictures/8/old.png']);

  assert.equal(await verifyUpload(fakeDb, 'profile-pictures/8/orphan.png', {
    ...base,
    findProfilePictureOwner: async () => undefined,
  }), 'orphaned');
  assert.equal(deleted.at(-1), 'profile-pictures/8/orphan.png');
});

test('S3 webhook requires configured secret and a matching bearer token', async (t) => {
  const app = express();
  app.use(express.json());
  app.use(createS3Router({
    db: fakeDb, authenticate: (_req, _res, next) => next(), webhookSecret: 'webhook-secret',
    isSeekingRoommate: async () => false,
  }));
  const server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/webhooks/s3`;
  assert.equal((await fetch(url, { method: 'POST' })).status, 401);
  assert.equal((await fetch(url, { method: 'POST', headers: { authorization: 'Bearer wrong' } })).status, 401);
});

