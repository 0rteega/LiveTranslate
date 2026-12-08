import { readdir, rm } from 'fs/promises';
import path from 'path';
import { getTTSProviderUrl } from '@/lib/tts-service';
import { websocketFetch } from '@/lib/websocket/transport';

export class SessionAudioCleanupError extends Error {}

/** Remove files associated with a session. Safe to retry after partial cleanup. */
export async function clearSessionFiles(id: string): Promise<void> {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('Invalid session ID');

  try {
    const response = await websocketFetch(`${getTTSProviderUrl('omnivoice')}/session-audio/${id}`, { method: 'DELETE' });
    if (!response.ok) throw new Error(`OmniVoice returned ${response.status}`);
  } catch {
    throw new SessionAudioCleanupError('Could not clear audio from OmniVoice. Start the service and try again.');
  }

  for (const kind of ['runtime', 'listener']) {
    const directory = path.join(process.cwd(), 'logs', kind);
    const entries = await readdir(directory).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    await Promise.all(entries.filter(name => name.startsWith(`${id}_`) && name.endsWith('.jsonl'))
      .map(name => rm(path.join(directory, name), { force: true })));
  }
}
