import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const testHash = await bcrypt.hash('johndoe123', 12);
  await prisma.user.upsert({
    where: { email: 'john@doe.com' },
    update: { approved: true },
    create: {
      email: 'john@doe.com',
      name: 'Test User',
      hashedPassword: testHash,
      approved: true,
    },
  });
  console.log('Seeded test user');

  const adminHash = await bcrypt.hash('Admin123!', 12);
  await prisma.user.upsert({
    where: { email: 'admin@livetranslate.app' },
    update: { approved: true },
    create: {
      email: 'admin@livetranslate.app',
      name: 'Admin',
      hashedPassword: adminHash,
      approved: true,
    },
  });
  console.log('Seeded admin user');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
