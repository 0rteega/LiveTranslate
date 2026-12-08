import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import SetupForm from './setup-form';

export const dynamic = 'force-dynamic';

export default async function SetupPage() {
  const administrators = await prisma.user.count({ where: { role: 'admin' } });
  const completed = await prisma.installation.findUnique({ where: { id: 'initial' } });
  if (administrators || completed) redirect('/login');
  return <SetupForm />;
}
