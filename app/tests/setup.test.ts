import assert from 'node:assert/strict';
import { test } from 'node:test';
import bcrypt from 'bcryptjs';
import { NextRequest } from 'next/server';
import { prisma } from '../lib/db';
import { GET, POST } from '../app/api/setup/route';

// Exercise the setup route against an isolated in-memory transaction double.
test('setup validates the code, creates one administrator, and preserves existing accounts', async () => {
  const db = prisma as any;
  const originalCount = db.user.count;
  const originalTransaction = db.$transaction;
  const originalInstallationFind = db.installation.findUnique;
  let admin = false;
  let complete = false;
  let created: any;
  const existingHash = await bcrypt.hash('existing-password', 12);
  const user = {
    count: async () => admin ? 1 : 0,
    findUnique: async ({ where }: any) => where.email === 'existing@example.com' ? { id: 'existing', approved: true, hashedPassword: existingHash } : null,
    create: async ({ data }: any) => { created = data; admin = true; },
    update: async () => { admin = true; },
  };
  const installation = { findUnique: async () => complete ? { id: 'initial' } : null, create: async () => { complete = true; } };
  db.user.count = user.count;
  db.installation.findUnique = installation.findUnique;
  db.$transaction = async (fn: any) => fn({ $queryRaw: async () => [], user, installation });
  process.env.LIVETRANSLATE_SETUP_CODE = 'test-code';
  const request = (body: object) => new NextRequest('http://localhost/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    assert.equal((await (await GET()).json()).setupRequired, true);
    assert.equal((await POST(request({ code: 'wrong' }))).status, 403);
    const base = { code: 'test-code', name: 'Owner', email: 'owner@example.com' };
    assert.equal((await POST(request({ ...base, password: 'short' }))).status, 400);
    assert.equal((await POST(request({ ...base, email: 'existing@example.com', password: 'incorrect' }))).status, 409);
    assert.equal((await POST(request({ ...base, password: 'a-strong-password' }))).status, 200);
    assert.equal(created.role, 'admin');
    assert.equal(created.approved, true);
    assert.equal(await bcrypt.compare('a-strong-password', created.hashedPassword), true);
    process.env.LIVETRANSLATE_SETUP_CODE = 'test-code';
    assert.equal((await POST(request({ ...base, password: 'a-strong-password' }))).status, 409);
    assert.equal((await (await GET()).json()).setupRequired, false);
    admin = false;
    assert.equal((await (await GET()).json()).setupRequired, false);
    assert.equal((await POST(request({ ...base, password: 'a-strong-password' }))).status, 409);
    complete = false;
    assert.equal((await POST(request({ ...base, email: 'existing@example.com', password: 'existing-password' }))).status, 200);
    assert.equal(admin, true);
  } finally {
    db.user.count = originalCount;
    db.$transaction = originalTransaction;
    db.installation.findUnique = originalInstallationFind;
    delete process.env.LIVETRANSLATE_SETUP_CODE;
  }
});
