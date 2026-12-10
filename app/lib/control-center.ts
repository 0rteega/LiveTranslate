import { websocketFetch } from '@/lib/websocket/transport';
import type { VADProfile } from '@/lib/audio/voice-activity-detector';

export type SpeechSettings = { beam_size: number; temperature: number; vad_profile: VADProfile | null };
export type TranslationSettings = { temperature: number; top_p: number; top_k: number; repetition_penalty: number };
export type RuntimeSettings<T> = { active: T; saved: T; pendingRestart: boolean };
export type Engine = 'speech' | 'translation' | 'tts';

export async function controlCenterRequest<T>(engine: Engine, method = 'GET', settings?: object): Promise<T> {
  const response = await websocketFetch(`/api/control-center?engine=${engine}`, {
    method,
    ...(settings ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) } : {}),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'The request failed.');
  return result as T;
}
