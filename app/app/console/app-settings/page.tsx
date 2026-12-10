import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { networkOrigin, readNetworkProfile } from '@/lib/network-settings';
import NetworkForm from './network-form';

export const dynamic = 'force-dynamic';

export default async function AppSettingsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect('/login');
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { role: true, approved: true },
  });

  if (!user?.approved || user.role !== 'admin') {
    return (
      <section className="rounded-2xl border border-white/10 bg-white/5 p-6">
        <h1 className="text-2xl font-bold">Access restricted</h1>
        <p className="mt-2 text-white/60">Only an administrator can change app settings.</p>
      </section>
    );
  }

  const activeUrl = process.env.APP_URL ?? '';
  const saved = readNetworkProfile();
  const savedUrl = saved ? networkOrigin(saved.address) : activeUrl;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">App Settings</h1>
      <NetworkForm activeUrl={activeUrl} initialUrl={savedUrl} />
    </div>
  );
}
