import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { isLanAddress, networkOrigin } from '@/lib/network-settings';
import { saveNetworkProfile } from '@/lib/save-network-profile';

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

  try {
    await saveNetworkProfile(address);
  } catch (error) {
    console.error('Unable to save LiveTranslate network address:', error);
    return NextResponse.json({ error: 'Could not save the network address or generate its HTTPS certificate.' }, { status: 500 });
  }
  return NextResponse.json({ url: networkOrigin(address) });
}
