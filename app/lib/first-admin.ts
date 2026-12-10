import bcrypt from 'bcryptjs';
import { prisma } from './db';

export async function provisionFirstAdmin(input: { name?: unknown; email?: unknown; password?: unknown }) {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  if (!name || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !password || Buffer.byteLength(password) > 72) {
    return 'invalid';
  }
  const hash = await bcrypt.hash(password, 12);
  const result = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(726591024)`;
    if (await tx.installation.findUnique({ where: { id: 'initial' } }) || await tx.user.count({ where: { role: 'admin' } })) return 'complete';
    const existing = await tx.user.findUnique({ where: { email } });
    if (existing) {
      if (!existing.approved || !await bcrypt.compare(password, existing.hashedPassword)) return 'existing';
      await tx.user.update({ where: { id: existing.id }, data: { name, role: 'admin' } });
    } else {
      if (password.length < 12) return 'short';
      await tx.user.create({ data: { email, name, hashedPassword: hash, approved: true, role: 'admin' } });
    }
    await tx.installation.create({ data: { id: 'initial' } });
    return 'created';
  });
  return result;
}
