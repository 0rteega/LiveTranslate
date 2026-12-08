import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authOptions } from '../lib/auth';
import { prisma } from '../lib/db';

test('existing sessions are rejected when their user is removed or no longer approved', async () => {
  const db = prisma as any;
  const original = db.user.findUnique;
  const jwt = authOptions.callbacks!.jwt! as any;
  try {
    let account: { approved: boolean } | null = { approved: true };
    let requestedId: string | undefined;
    db.user.findUnique = async ({ where }: any) => { requestedId = where.id; return account; };
    const token = { id: 'original-user', email: 'user@example.com' };
    assert.equal(await jwt({ token }), token);
    assert.equal(requestedId, 'original-user');
    account = null;
    await assert.rejects(jwt({ token }), /no longer active/);
    account = { approved: false };
    await assert.rejects(jwt({ token }), /no longer active/);
    await assert.rejects(jwt({ token: {} }), /Invalid session/);
  } finally {
    db.user.findUnique = original;
  }
});
