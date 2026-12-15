'use client';

import { useState, type FormEvent } from 'react';

export default function NetworkForm({ activeUrl, initialUrl }: { activeUrl: string; initialUrl: string }) {
  const [address, setAddress] = useState(() => {
    try { return new URL(initialUrl).hostname; } catch { return ''; }
  });
  const [savedUrl, setSavedUrl] = useState(initialUrl);
  const [restartRequired, setRestartRequired] = useState(initialUrl !== activeUrl);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [repairHelp, setRepairHelp] = useState(false);

  function repair() {
    const desktop = (window as Window & {
      chrome?: { webview?: { postMessage(message: string): void } };
    }).chrome?.webview;
    if (desktop) desktop.postMessage('repair-attendee-access');
    else setRepairHelp(true);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/admin/network', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Could not save the network address.');
      setSavedUrl(result.url);
      setRestartRequired(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save the network address.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="max-w-2xl rounded-2xl border border-white/10 bg-[#1f1f20] p-6">
      <h2 className="text-lg font-semibold">Change Network</h2>
      <p className="mt-2 text-sm text-white/65">
        Attendee phones and tablets must be on the same network as the LiveTranslate host.
        Enter the host computer’s local IPv4 address to set the address used in attendee QR codes.
      </p>
      {activeUrl && <p className="mt-4 break-all text-sm text-white/65">Current address <span className="font-mono text-teal-300">{activeUrl}</span></p>}
      <form className="mt-5 space-y-4" onSubmit={save}>
        <label className="block text-sm font-medium">
          Host IPv4 address
          <input required autoComplete="off" spellCheck={false} value={address} onChange={(event) => setAddress(event.target.value)}
            placeholder="192.168.1.136" className="mt-2 block w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 focus:outline-teal-400" />
        </label>
        <button type="submit" disabled={saving} className="rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold hover:bg-teal-700 disabled:opacity-50">
          {saving ? 'Saving…' : 'Save Network Address'}
        </button>
      </form>
      <button type="button" onClick={repair}
        className="mt-4 rounded-lg border border-white/20 px-4 py-2 text-sm font-semibold hover:bg-white/10">
        Repair attendee access
      </button>
      {repairHelp && (
        <p role="status" className="mt-3 text-sm text-white/65">
          For the Windows desktop installation, open Start LiveTranslate, then use this button in the desktop window.
          If you run from source in WSL, update Windows port forwarding and restart the app after saving a new address.
        </p>
      )}
      {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
      {savedUrl && restartRequired && (
        <p role="status" className="mt-4 rounded-lg bg-teal-500/10 p-3 text-sm text-teal-200">
          Saved <span className="break-all font-mono">{savedUrl}</span>. In the Windows desktop app, select Repair attendee access to apply it. If you run from source, restart LiveTranslate.
        </p>
      )}
    </section>
  );
}
