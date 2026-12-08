import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import UsersPanel from './users-panel';

export const dynamic = 'force-dynamic';
export default async function UsersPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect('/login');
  const user = await prisma.user.findUnique({ where: { email: session.user.email }, select: { role: true, approved: true } });
  if (!user?.approved || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-xl py-8 sm:py-12">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 sm:p-8">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/10 text-amber-300">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold">Access restricted</h1>
          <p className="mt-3 text-white/60">Only an administrator can manage accounts. Contact your administrator if you need access.</p>
          <Link href="/console/monitoring" className="mt-6 inline-flex rounded-xl bg-white/10 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-400">
            Back to monitoring
          </Link>
        </div>
      </div>
    );
  }
  return <UsersPanel />;
}
