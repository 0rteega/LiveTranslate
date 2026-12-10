import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { isLanAddress, networkCertificateDirectory, networkOrigin, networkProfilePath } from '@/lib/network-settings';

const run = promisify(execFile);

export async function PUT(request: Request) {
  const session = await getServerSession(authOptions);
  const user = session?.user?.email && await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { role: true, approved: true },
  });
  if (!user || !user.approved || user.role !== 'admin') {
    return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
  }

  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return NextResponse.json({ error: 'Expected JSON.' }, { status: 415 });
  }
  const body = await request.json().catch(() => null);
  const address = typeof body?.address === 'string' ? body.address.trim() : null;
  if (!isLanAddress(address)) {
    return NextResponse.json({ error: 'Enter the host computer’s local IPv4 address.' }, { status: 400 });
  }

  const id = randomBytes(16).toString('hex');
  const directory = networkCertificateDirectory(id);
  const temporaryProfile = join(directory, 'profile.json');
  try {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await run('openssl', [
      'req', '-x509', '-newkey', 'rsa:3072', '-sha256', '-nodes', '-days', '825',
      '-keyout', join(directory, 'key.pem'), '-out', join(directory, 'cert.pem'),
      '-subj', '/CN=localhost', '-addext', `subjectAltName=DNS:localhost,IP:127.0.0.1,IP:${address}`,
    ], { timeout: 15_000 });
    await writeFile(temporaryProfile, JSON.stringify({ address, id }) + '\n', { mode: 0o600 });
    await rename(temporaryProfile, networkProfilePath);
  } catch (error) {
    await rm(directory, { recursive: true, force: true }).catch(() => {});
    console.error('Unable to save LiveTranslate network address:', error);
    return NextResponse.json({ error: 'Could not save the network address or generate its HTTPS certificate.' }, { status: 500 });
  }
  return NextResponse.json({ url: networkOrigin(address) });
}
