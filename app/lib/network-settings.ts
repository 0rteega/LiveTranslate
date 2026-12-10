import { readFileSync } from 'node:fs';
import { isIPv4 } from 'node:net';
import { join } from 'node:path';

export const networkProfilePath = join(process.cwd(), 'certificates', 'network-profile.json');

export function isLanAddress(value: unknown): value is string {
  if (typeof value !== 'string' || !isIPv4(value)) return false;
  const firstOctet = Number(value.split('.')[0]);
  return firstOctet > 0 && firstOctet < 224 && firstOctet !== 127;
}

export function readNetworkProfile() {
  let contents: string;
  try {
    contents = readFileSync(networkProfilePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }

  const profile = JSON.parse(contents);
  if (!isLanAddress(profile?.address) || typeof profile?.id !== 'string' || !/^[a-f0-9]{32}$/.test(profile.id)) {
    throw new Error('Invalid LiveTranslate network profile.');
  }

  return { address: profile.address as string, id: profile.id as string };
}

export function networkOrigin(address: string) {
  return `https://${address}:${Number(process.env.PORT ?? 3000)}`;
}

export function networkCertificateDirectory(id: string) {
  return join(process.cwd(), 'certificates', 'network-' + id);
}
