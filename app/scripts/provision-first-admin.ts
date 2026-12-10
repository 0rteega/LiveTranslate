import { provisionFirstAdmin } from '../lib/first-admin';
import { prisma } from '../lib/db';

async function main() {
  // The Windows installer sends a single base64-encoded JSON line over stdin.
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 8192) throw new Error('Invalid setup input.');
    chunks.push(Buffer.from(chunk));
  }
  const input = JSON.parse(Buffer.from(Buffer.concat(chunks).toString().trim(), 'base64').toString('utf8'));
  const result = await provisionFirstAdmin(input);
  const errors = {
    invalid: 'Enter a valid administrator name, email and password.',
    short: 'A new administrator password must have at least 12 characters.',
    existing: 'Use a new email address or enter the current password for the existing approved account.',
  };
  if (result !== 'created' && result !== 'complete') {
    console.error(errors[result]);
    process.exitCode = 1;
    return;
  }
  console.info(result === 'created' ? 'Administrator account created.' : 'Administrator setup is already complete.');
}

main().catch(() => {
  console.error('Could not provision the administrator. Check the database and retry setup.');
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
