'use client';

import { useEffect, useState } from 'react';
import { DEFAULT_VAD_PROFILE, type VADProfile } from '@/lib/audio/voice-activity-detector';
import {
  controlCenterRequest, type RuntimeSettings, type SpeechSettings,
  type TranslationSettings,
} from '@/lib/control-center';

type Field = { key: string; label: string; min: number; max: number; step: number };
const speechFields: Field[] = [
  { key: 'beam_size', label: 'Beam size', min: 1, max: 32, step: 1 },
  { key: 'temperature', label: 'Temperature', min: 0, max: 1, step: 0.01 },
];
const vadFields: Field[] = [
  { key: 'threshold', label: 'Speech threshold', min: 0.001, max: 0.999, step: 0.001 },
  { key: 'silenceTimeoutMs', label: 'Silence timeout (ms)', min: 0, max: 30000, step: 1 },
  { key: 'preSpeechBufferMs', label: 'Pre-speech buffer (ms)', min: 0, max: 30000, step: 1 },
  { key: 'minimumSpeechMs', label: 'Minimum speech (ms)', min: 0, max: 30000, step: 1 },
  { key: 'maximumUtteranceMs', label: 'Maximum utterance (ms)', min: 1, max: 30000, step: 1 },
];
const translationFields: Field[] = [
  { key: 'temperature', label: 'Temperature', min: 0.01, max: 2, step: 0.01 },
  { key: 'top_p', label: 'Top-p', min: 0.01, max: 1, step: 0.01 },
  { key: 'top_k', label: 'Top-k', min: 0, max: 1000, step: 1 },
  { key: 'repetition_penalty', label: 'Repetition penalty', min: 0.01, max: 3, step: 0.01 },
];

const panel = 'space-y-5 rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6';
const button = 'rounded-xl bg-white/10 px-4 py-2.5 text-sm font-medium hover:bg-white/20 disabled:opacity-50';
const restartMessage = 'Changes saved. The configuration only takes effect after the service restarts or you click Reload.';

type Settings = SpeechSettings | TranslationSettings;
function toDraft(settings: Settings) {
  const values = 'vad_profile' in settings
    ? { beam_size: settings.beam_size, temperature: settings.temperature, ...(settings.vad_profile ?? DEFAULT_VAD_PROFILE) }
    : settings;
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)]));
}

function SettingsCard({ engine }: { engine: 'speech' | 'translation' }) {
  const speech = engine === 'speech';
  const label = speech ? 'Speech' : 'Translation';
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState<string | null>('Loading');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function run(method: 'GET' | 'PUT' | 'DELETE' | 'POST', payload?: Settings) {
    setBusy(method === 'POST' ? 'Reloading' : 'Loading');
    setError('');
    setMessage('');
    try {
      const result = await controlCenterRequest<RuntimeSettings<Settings>>(engine, method, payload);
      setValues(toDraft(result.saved));
      setPending(result.pendingRestart);
      if (method === 'PUT' || method === 'DELETE') setMessage(restartMessage);
      if (method === 'POST') setMessage(`${label} reloaded. Saved configuration is active.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The request failed.');
    } finally { setBusy(null); }
  }

  useEffect(() => { void run('GET'); }, [engine]);

  function inputs(fields: Field[]) {
    return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map(({ key, label, ...limits }) => (
        <label key={key} className="block text-sm text-white/70">
          {label}
          <input type="number" required {...limits} value={values?.[key] ?? ''}
            onChange={event => {
              const value = event.target.value;
              setValues(previous => ({ ...previous, [key]: value }));
            }}
            className="mt-1 w-full rounded-lg border border-white/10 px-3 py-2" />
        </label>
      ))}
    </div>;
  }

  return <section className={panel}>
    <header>
      <h2 className="text-xl font-semibold">{label} Engine</h2>
      <p className="mt-1 text-sm text-white/60">{speech ? 'Faster Whisper and microphone chunking' : 'Hy-MT2 generation settings'}</p>
    </header>
    {values ? <form className="space-y-5" onSubmit={event => {
      event.preventDefault();
      const numbers = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, Number(value)]));
      if (speech) {
        const { beam_size, temperature, ...vad } = numbers;
        void run('PUT', { beam_size, temperature, vad_profile: vad as unknown as VADProfile });
      } else {
        const { temperature, top_p, top_k, repetition_penalty } = numbers;
        void run('PUT', { temperature, top_p, top_k, repetition_penalty });
      }
    }}>
      <fieldset disabled={busy !== null} className="space-y-5">
        {inputs(speech ? speechFields : translationFields)}
        {speech && <div>
          <h3 className="mb-3 text-sm font-semibold">Microphone VAD profile</h3>
          {inputs(vadFields)}
        </div>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={`${button} bg-teal-800 hover:bg-teal-700`}>Save configuration</button>
          <button type="button" className={button} onClick={() => void run('DELETE')}>Restore default configuration</button>
          <button type="button" className={button} onClick={() => void run('POST')}>Reload {label}</button>
        </div>
      </fieldset>
    </form> : !busy && <button className={button} onClick={() => void run('GET')}>Retry</button>}
    {busy && <p role="status" className="text-sm text-white/60">{busy}…</p>}
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    {message && <p role="status" className="text-sm text-teal-200">{message}</p>}
    {pending && !message && <p className="text-sm text-amber-300">Saved configuration is waiting for a service restart.</p>}
  </section>;
}

function TtsCard() {
  const [model, setModel] = useState('');
  const [state, setState] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    controlCenterRequest<{ data: { model: string } }>('tts')
      .then(result => setModel(result.data.model))
      .catch(() => setError('Could not read the OmniVoice configuration.'));
  }, []);

  async function reload() {
    setBusy(true);
    setError('');
    setState('');
    try {
      await controlCenterRequest('tts', 'POST');
      setState('TTS reloaded.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Reload failed.');
    } finally { setBusy(false); }
  }

  return <section className={panel}>
    <div><h2 className="text-xl font-semibold">TTS Engine</h2>
      <p className="mt-1 text-sm text-white/60">{model || 'OmniVoice'}</p></div>
    <button className={button} disabled={busy} onClick={() => void reload()}>{busy ? 'Reloading TTS…' : 'Reload TTS'}</button>
    {state && <p role="status" className="text-sm text-teal-200">{state}</p>}
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
  </section>;
}

export default function ControlCenterPage() {
  return <div className="space-y-8">
    <header>
      <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">AI Control Center</h1>
      <p className="mt-2 text-muted-foreground">Save engine settings and reload each service between recordings.</p>
    </header>
    <SettingsCard engine="speech" />
    <SettingsCard engine="translation" />
    <TtsCard />
  </div>;
}
