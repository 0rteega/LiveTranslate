'use client';

import { transcribeAudio } from "@/lib/transcribe";
import { toSpeechLanguage } from "@/lib/languages";
import { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, Radio, Square, QrCode, Languages, Users, Plus, Clock, AlertCircle, Volume2, Copy, Check, Loader2, Download, FileText, BookOpen, X, Tag, Trash2, LogOut, KeyRound } from 'lucide-react';
import Link from 'next/link';
import { signOut } from 'next-auth/react';
import { SUPPORTED_LANGUAGES } from '@/lib/constants';
import { DOMAIN_DICTIONARIES } from '@/lib/dictionaries';
import { toast } from 'sonner';

interface Session {
  id: string;
  name: string;
  status: string;
  sourceLanguage: string;
  domain: string;
  customTerms: string | null;
  createdAt: string;
  endedAt: string | null;
}

interface RecordedSegment {
  blob: Blob;
  captureStartedAt: number;
  captureMs: number;
}

type ConferenceLatencyStatus = 'completed' | 'skipped' | 'failed';

interface ConferenceLatencyMetric {
  utteranceId: number;
  sessionId: string;
  recordedAt: string;
  status: ConferenceLatencyStatus;
  captureMs: number;
  transcriptionMs: number;
  translationMs: number;
  totalMs: number;
  audioBytes: number;
  text: string;
  skipReason?: string;
  error?: string;
}

const MAX_LATENCY_HISTORY = 100;

export function OperatorConsole() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState<string[]>([]);
  const [qrData, setQrData] = useState<{ qrDataUrl: string; joinUrl: string } | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [listenerCount, setListenerCount] = useState(0);
  const [isCreating, setIsCreating] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [sessionName, setSessionName] = useState('');
  const [sourceLanguage, setSourceLanguage] = useState('en');
  const [selectedDomain, setSelectedDomain] = useState('church');
  const [customTerms, setCustomTerms] = useState<string[]>([]);
  const [newTerm, setNewTerm] = useState('');
  const [showNewSession, setShowNewSession] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pollRef = useRef<NodeJS.Timeout | null>(null);
  const recentContextRef = useRef<string>('');
  const activeSessionRef = useRef<Session | null>(null);
  const latencyHistoryRef = useRef<ConferenceLatencyMetric[]>([]);
  const utteranceCounterRef = useRef(0);

  // Keep ref in sync with state so interval callbacks always see latest
  useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);

  // Fetch sessions
  const fetchSessions = useCallback(async () => {
    try {
      const res = await fetch('/api/sessions');
      const data = await res.json();
      setSessions(data?.sessions ?? []);
    } catch (e: any) {
      console.error('Failed to fetch sessions:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // Poll listener count for active session
  useEffect(() => {
    if (activeSession?.id && activeSession?.status === 'active') {
      const poll = async () => {
        try {
          const res = await fetch(`/api/sessions/${activeSession.id}`);
          const data = await res.json();
          setListenerCount(data?.listenerCount ?? 0);
        } catch (e: any) { /* ignore */ }
      };
      poll();
      pollRef.current = setInterval(poll, 5000);
      return () => { if (pollRef.current) clearInterval(pollRef.current); };
    }
  }, [activeSession?.id, activeSession?.status]);

  // Create session
  const createSession = async () => {
    if (!sessionName.trim()) {
      toast.error('Please enter a session name');
      return;
    }
    setIsCreating(true);
    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: sessionName.trim(),
          sourceLanguage,
          domain: selectedDomain,
          customTerms: customTerms.length > 0 ? customTerms.join(',') : null,
        }),
      });
      const data = await res.json();
      if (data?.session) {
        setActiveSession(data.session);
        setTranscript([]);
        recentContextRef.current = '';
        setSessions((prev) => [data.session, ...(prev ?? [])]);
        setShowNewSession(false);
        setSessionName('');
        setSourceLanguage('en');
        setSelectedDomain('church');
        setCustomTerms([]);
        setNewTerm('');
        toast.success('Session created!');
        // Generate QR
        fetchQr(data.session.id);
      }
    } catch (e: any) {
      toast.error('Failed to create session');
    } finally {
      setIsCreating(false);
    }
  };

  const fetchQr = async (sessionId: string) => {
    try {
      const res = await fetch(`/api/sessions/${sessionId}/qrcode`);
      const data = await res.json();
      setQrData(data);
    } catch (e: any) {
      console.error('QR fetch error:', e);
    }
  };

  // End session
  const endSession = async () => {
    if (!activeSession?.id) return;
    try {
      stopRecording();
      const fullTranscript = transcript.join('\n');
      await fetch(`/api/sessions/${activeSession.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'ended', transcript: fullTranscript }),
      });
      setActiveSession((prev) => prev ? { ...prev, status: 'ended' } : null);
      toast.success('Session ended — transcript saved!');
      fetchSessions();
    } catch (e: any) {
      toast.error('Failed to end session');
    }
  };

  // Download transcript
  const downloadTranscript = async (sessionId: string, sessionName: string) => {
    try {
      const res = await fetch(`/api/sessions/${sessionId}`);
      const data = await res.json();
      const text = data?.session?.transcript;
      if (!text) {
        toast.error('No transcript available for this session');
        return;
      }
      const blob = new Blob([text], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${sessionName.replace(/[^a-zA-Z0-9]/g, '_')}_transcript.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e: any) {
      toast.error('Failed to download transcript');
    }
  };

  // Ref to track if we should keep cycling
  const recordingActiveRef = useRef(false);
  const mimeTypeRef = useRef('audio/webm');

  const storeLatencyMetric = (metric: ConferenceLatencyMetric) => {
    latencyHistoryRef.current = [
      ...latencyHistoryRef.current,
      metric,
    ].slice(-MAX_LATENCY_HISTORY);

    console.groupCollapsed(
      `%c[Conference Latency #${metric.utteranceId}] ${Math.round(metric.totalMs)} ms`,
      'color: #a78bfa; font-weight: 700;'
    );
    console.table({
      captureMs: Math.round(metric.captureMs),
      transcriptionMs: Math.round(metric.transcriptionMs),
      translationMs: Math.round(metric.translationMs),
      totalMs: Math.round(metric.totalMs),
      audioBytes: metric.audioBytes,
      status: metric.status,
    });
    console.log('Transcript:', metric.text || '(none)');
    if (metric.skipReason) console.log('Skip reason:', metric.skipReason);
    if (metric.error) console.error('Pipeline error:', metric.error);
    console.log('Metric:', metric);
    console.log('History size:', latencyHistoryRef.current.length);
    console.groupEnd();
  };

  // Start a single recording segment, returning the audio blob and capture timing.
  const recordSegment = (stream: MediaStream, durationMs: number): Promise<RecordedSegment | null> => {
    return new Promise((resolve) => {
      let settled = false;
      const captureStartedAt = performance.now();

      const finish = (segment: RecordedSegment | null) => {
        if (settled) return;
        settled = true;
        resolve(segment);
      };

      try {
        const mimeType = mimeTypeRef.current;
        const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 128000 });
        const chunks: Blob[] = [];

        recorder.ondataavailable = (e: BlobEvent) => {
          if (e.data.size > 0) chunks.push(e.data);
        };

        recorder.onstop = () => {
          if (chunks.length > 0) {
            finish({
              blob: new Blob(chunks, { type: mimeType }),
              captureStartedAt,
              captureMs: performance.now() - captureStartedAt,
            });
          } else {
            finish(null);
          }
        };

        recorder.onerror = () => finish(null);
        recorder.start();
        mediaRecorderRef.current = recorder;

        // Stop after duration
        setTimeout(() => {
          if (recorder.state === 'recording') {
            recorder.stop();
          } else {
            finish(null);
          }
        }, durationMs);
      } catch {
        finish(null);
      }
    });
  };

  // Recording loop: stop/start cycle produces complete self-contained audio files each time
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 48000,
          channelCount: 1,
        },
      });
      streamRef.current = stream;
      mimeTypeRef.current = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';

      recentContextRef.current = '';
      latencyHistoryRef.current = [];
      utteranceCounterRef.current = 0;
      recordingActiveRef.current = true;
      setIsRecording(true);
      toast.success('Recording started');

      // Continuous cycle: record 3.5s → stop → process → immediately start next segment
      const SEGMENT_DURATION = 3500;
      while (recordingActiveRef.current && streamRef.current?.active) {
        const segment = await recordSegment(stream, SEGMENT_DURATION);
        if (segment && segment.blob.size > 500 && recordingActiveRef.current) {
          processAudioBlob(segment); // Fire and forget so capture continues immediately
        }
      }
    } catch (e: any) {
      console.error('Mic error:', e);
      if (e?.name === 'NotAllowedError' || e?.name === 'PermissionDeniedError') {
        toast.error(
          'Microphone access denied. Please open the app in a new browser tab (not inside the preview iframe) and allow microphone permissions.',
          { duration: 8000 }
        );
      } else if (e?.name === 'NotFoundError') {
        toast.error('No microphone found. Please connect a microphone and try again.', { duration: 6000 });
      } else {
        toast.error(`Microphone error: ${e?.message ?? 'Unknown error'}`, { duration: 6000 });
      }
    }
  };

  const stopRecording = () => {
    recordingActiveRef.current = false;
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    streamRef.current?.getTracks?.()?.forEach?.((track: MediaStreamTrack) => track?.stop?.());
    streamRef.current = null;
    mediaRecorderRef.current = null;
    setIsRecording(false);
  };

  const processAudioBlob = async ({ blob, captureStartedAt, captureMs }: RecordedSegment) => {
    if (blob.size < 500) return; // Skip very small chunks (likely silence)

    const utteranceId = ++utteranceCounterRef.current;
    const session = activeSessionRef.current;
    let transcriptionMs = 0;
    let translationMs = 0;
    let translationStartedAt: number | null = null;
    let text = '';

    const completeMetric = (
      status: ConferenceLatencyStatus,
      details?: { skipReason?: string; error?: string }
    ) => {
      storeLatencyMetric({
        utteranceId,
        sessionId: session?.id ?? 'unknown',
        recordedAt: new Date().toISOString(),
        status,
        captureMs,
        transcriptionMs,
        translationMs,
        totalMs: performance.now() - captureStartedAt,
        audioBytes: blob.size,
        text,
        ...details,
      });
    };

    try {
      if (!session) {
        throw new Error('No active session.');
      }

      // Convert LiveTranslate language code to Faster Whisper language code.
      const speechLanguage = toSpeechLanguage(session.sourceLanguage);

      const transcriptionStartedAt = performance.now();
      text = (await transcribeAudio(blob, speechLanguage)).trim();
      transcriptionMs = performance.now() - transcriptionStartedAt;

      // Filter out noise.
      if (!text || text.length < 3 || /^[\s.…,;:!?\-–—]+$/.test(text)) {
        completeMetric('skipped', { skipReason: 'Noise or empty transcription' });
        return;
      }

      // Deduplication: only skip exact duplicates.
      const lastLine = recentContextRef.current;
      if (lastLine && text === lastLine) {
        console.log('Skipping exact duplicate transcript line');
        completeMetric('skipped', { skipReason: 'Exact duplicate transcript' });
        return;
      }
      recentContextRef.current = text;

      setTranscript((prev) => [...(prev ?? []), text]);

      // Step 2: Translate and broadcast. This process still runs independently
      // from the recording loop, but is awaited here so its latency is measurable.
      setIsTranslating(true);
      translationStartedAt = performance.now();

      try {
        const translationResponse = await fetch(`/api/sessions/${session.id}/translate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            sourceLanguage: session.sourceLanguage,
          }),
        });

        translationMs = performance.now() - translationStartedAt;

        if (!translationResponse.ok) {
          const errorBody = await translationResponse.text().catch(() => '');
          throw new Error(
            `Translation broadcast failed (${translationResponse.status})${
              errorBody ? `: ${errorBody}` : ''
            }`
          );
        }
      } finally {
        setIsTranslating(false);
      }

      completeMetric('completed');
    } catch (err: any) {
      if (translationMs === 0 && translationStartedAt !== null) {
        translationMs = performance.now() - translationStartedAt;
      }

      completeMetric('failed', {
        error: err instanceof Error ? err.message : String(err),
      });
      console.error('Processing error:', err);
    }
  };

  const copyLink = async () => {
    if (qrData?.joinUrl) {
      await navigator.clipboard.writeText(qrData.joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const isSessionActive = activeSession?.status === 'active';

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0f0c29] via-[#302b63] to-[#24243e] text-white">
      {/* Header */}
      <header className="sticky top-0 z-50 backdrop-blur-md bg-white/5 border-b border-white/10">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center">
              <Languages className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <span className="font-display text-lg sm:text-xl font-bold tracking-tight">LiveTranslate</span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-4">
            <span className="text-xs sm:text-sm text-white/50 hidden sm:inline">Operator Console</span>
            <button
              onClick={() => { setShowPasswordModal(true); setPasswordError(''); setPasswordSuccess(false); setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); }}
              className="flex items-center gap-1.5 text-xs sm:text-sm text-white/50 hover:text-white transition-colors"
              title="Change Password"
            >
              <KeyRound className="w-4 h-4" />
              <span className="hidden sm:inline">Password</span>
            </button>
            <button
              onClick={() => signOut({ callbackUrl: '/login' })}
              className="flex items-center gap-1.5 text-xs sm:text-sm text-white/50 hover:text-white transition-colors"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Active Session or Create New */}
        {!activeSession || activeSession?.status === 'ended' ? (
          <div className="space-y-8">
            {/* Create Session Card */}
            <div className="rounded-2xl bg-white/5 border border-white/10 p-5 sm:p-8">
              <h2 className="font-display text-2xl font-bold tracking-tight mb-2">Start a Translation Session</h2>
              <p className="text-white/60 mb-6">Create a new session to begin live conference translation.</p>

              {showNewSession ? (
                <div className="space-y-4">
                  <input
                    type="text"
                    value={sessionName}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSessionName(e.target.value)}
                    placeholder="Session name (e.g., 'Keynote Day 1')"
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-white/40 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
                    onKeyDown={(e: React.KeyboardEvent) => e.key === 'Enter' && createSession()}
                  />

                  {/* Source Language Selection */}
                  <div>
                    <label className="block text-sm font-medium text-white/70 mb-2">
                      <Languages className="w-4 h-4 inline-block mr-1.5 -mt-0.5" />
                      What language will the speaker be using?
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {SUPPORTED_LANGUAGES.map((lang) => (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => setSourceLanguage(lang.code)}
                          className={`flex items-center gap-2.5 p-3 rounded-xl border transition-all text-left ${
                            sourceLanguage === lang.code
                              ? 'bg-violet-600/30 border-violet-500 text-white shadow-md shadow-violet-500/10'
                              : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10 hover:border-white/20'
                          }`}
                        >
                          <span className="text-xl">{lang.flag}</span>
                          <div>
                            <p className="text-sm font-medium">{lang.name}</p>
                            <p className="text-xs text-white/50">{lang.nativeName}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Domain / Context Selection — temporarily hidden while testing raw transcription */}

                  <div className="flex gap-3">
                    <button
                      onClick={createSession}
                      disabled={isCreating}
                      className="px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 font-semibold transition-all disabled:opacity-50 flex items-center gap-2"
                    >
                      {isCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                      Create Session
                    </button>
                    <button
                      onClick={() => { setShowNewSession(false); setSourceLanguage('en'); setSelectedDomain('church'); setCustomTerms([]); setNewTerm(''); }}
                      className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 font-medium transition-all"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowNewSession(true)}
                  className="px-8 py-4 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 font-semibold text-lg transition-all flex items-center gap-2 shadow-lg shadow-violet-500/25"
                >
                  <Plus className="w-5 h-5" />
                  New Session
                </button>
              )}
            </div>

            {/* Past Sessions */}
            <div className="rounded-2xl bg-white/5 border border-white/10 p-5 sm:p-8">
              <h3 className="font-display text-xl font-semibold mb-4 flex items-center gap-2">
                <Clock className="w-5 h-5 text-violet-400" />
                Recent Sessions
              </h3>
              {isLoading ? (
                <div className="flex items-center gap-2 text-white/50">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading...
                </div>
              ) : (sessions?.length ?? 0) === 0 ? (
                <p className="text-white/60">No sessions yet. Create your first one above.</p>
              ) : (
                <div className="space-y-3">
                  {(sessions ?? []).map((s: Session) => (
                    <div
                      key={s?.id}
                      className="flex items-center justify-between p-4 rounded-xl bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
                      onClick={() => {
                        if (s?.status === 'active') {
                          setActiveSession(s);
                          setTranscript([]);
                          recentContextRef.current = '';
                          fetchQr(s.id);
                        }
                      }}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-2.5 h-2.5 rounded-full ${s?.status === 'active' ? 'bg-green-400 animate-pulse' : 'bg-white/20'}`} />
                        <div>
                          <p className="font-medium">{s?.name ?? 'Untitled'}</p>
                          <p className="text-xs text-white/60">
                            {s?.status === 'active' ? 'Active' : 'Ended'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {s?.status === 'active' && (
                          <span className="text-xs px-3 py-1 rounded-full bg-green-500/20 text-green-400">Resume</span>
                        )}
                        {s?.status === 'ended' && (
                          <button
                            onClick={(e: React.MouseEvent) => { e.stopPropagation(); downloadTranscript(s.id, s.name); }}
                            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-violet-500/20 text-violet-300 hover:bg-violet-500/30 transition-colors"
                            title="Download transcript"
                          >
                            <Download className="w-3 h-3" />
                            Transcript
                          </button>
                        )}
                        <button
                          onClick={async (e: React.MouseEvent) => {
                            e.stopPropagation();
                            if (!confirm(`Delete session "${s?.name ?? 'Untitled'}"? This cannot be undone.`)) return;
                            try {
                              const res = await fetch(`/api/sessions/${s.id}`, { method: 'DELETE' });
                              if (res.ok) {
                                setSessions((prev) => (prev ?? []).filter((x: Session) => x.id !== s.id));
                                if (activeSession?.id === s.id) setActiveSession(null);
                                toast.success('Session deleted');
                              } else {
                                toast.error('Failed to delete session');
                              }
                            } catch { toast.error('Failed to delete session'); }
                          }}
                          className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-full bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors"
                          title="Delete session"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Active Session Dashboard */
          <div className="space-y-4 sm:space-y-6">
            {/* Session Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight">{activeSession?.name}</h2>
                <div className="flex items-center gap-3 sm:gap-4 mt-1 flex-wrap">
                  <span className="flex items-center gap-1.5 text-sm text-green-400">
                    <Radio className="w-3.5 h-3.5 animate-pulse" /> Live
                  </span>
                  <span className="flex items-center gap-1.5 text-sm text-violet-300">
                    <Languages className="w-3.5 h-3.5" />
                    {SUPPORTED_LANGUAGES.find(l => l.code === activeSession?.sourceLanguage)?.flag}{' '}
                    {SUPPORTED_LANGUAGES.find(l => l.code === activeSession?.sourceLanguage)?.name ?? 'English'}
                  </span>

                  <span className="flex items-center gap-1.5 text-sm text-white/50">
                    <Users className="w-3.5 h-3.5" /> {listenerCount} listener{listenerCount !== 1 ? 's' : ''}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowQr(!showQr)}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 transition-colors flex items-center gap-2 text-sm font-medium"
                >
                  <QrCode className="w-4 h-4" />
                  QR Code
                </button>
                <button
                  onClick={endSession}
                  className="px-4 py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400 transition-colors flex items-center gap-2 text-sm font-medium"
                >
                  <Square className="w-4 h-4" />
                  End Session
                </button>
              </div>
            </div>

            {/* QR Code Modal */}
            {showQr && qrData && (
              <div className="rounded-2xl bg-white/5 border border-white/10 p-8 text-center">
                <h3 className="font-display text-lg font-semibold mb-4">Share with Attendees</h3>
                <div className="inline-block p-4 bg-white rounded-2xl mb-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qrData?.qrDataUrl} alt="QR Code for session" className="w-64 h-64" />
                </div>
                <p className="text-white/60 text-sm mb-3">Scan this QR code to join the translation session</p>
                <div className="flex items-center gap-2 justify-center">
                  <code className="px-4 py-2 rounded-lg bg-white/10 text-sm text-violet-300 font-mono">
                    {qrData?.joinUrl}
                  </code>
                  <button
                    onClick={copyLink}
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                  >
                    {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {/* Recording Controls */}
            <div className="grid md:grid-cols-2 gap-4 sm:gap-6">
              {/* Mic Control */}
              <div className="rounded-2xl bg-white/5 border border-white/10 p-5 sm:p-8">
                <h3 className="font-display text-lg font-semibold mb-4 flex items-center gap-2">
                  <Mic className="w-5 h-5 text-violet-400" />
                  Audio Capture
                </h3>
                <p className="text-white/60 text-sm mb-6">
                  Start recording to capture conference audio. Speech will be transcribed and translated automatically.
                </p>
                <div className="flex items-center gap-4">
                  <button
                    onClick={isRecording ? stopRecording : startRecording}
                    className={`px-8 py-4 rounded-xl font-semibold text-lg transition-all flex items-center gap-3 ${
                      isRecording
                        ? 'bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30'
                        : 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 shadow-lg shadow-violet-500/25'
                    }`}
                  >
                    {isRecording ? (
                      <>
                        <MicOff className="w-5 h-5" />
                        Stop Recording
                      </>
                    ) : (
                      <>
                        <Mic className="w-5 h-5" />
                        Start Recording
                      </>
                    )}
                  </button>
                  {isRecording && (
                    <div className="flex items-center gap-2 text-red-400 text-sm">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                      Recording
                    </div>
                  )}
                </div>
                {isTranslating && (
                  <div className="mt-4 flex items-center gap-2 text-violet-400 text-sm">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Translating...
                  </div>
                )}
              </div>

              {/* Languages Status */}
              <div className="rounded-2xl bg-white/5 border border-white/10 p-5 sm:p-8">
                <h3 className="font-display text-lg font-semibold mb-4 flex items-center gap-2">
                  <Languages className="w-5 h-5 text-violet-400" />
                  Translation Languages
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <div key={lang?.code} className="flex items-center gap-3 p-3 rounded-xl bg-white/5">
                      <span className="text-2xl">{lang?.flag}</span>
                      <div>
                        <p className="text-sm font-medium">{lang?.name}</p>
                        <p className="text-xs text-white/40">{lang?.nativeName}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Transcript */}
            <div className="rounded-2xl bg-white/5 border border-white/10 p-5 sm:p-8">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-lg font-semibold flex items-center gap-2">
                  <Volume2 className="w-5 h-5 text-violet-400" />
                  Live Transcript (Original)
                </h3>
                {(transcript?.length ?? 0) > 0 && (
                  <button
                    onClick={() => {
                      const blob = new Blob([transcript.join('\n')], { type: 'text/plain' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${(activeSession?.name ?? 'session').replace(/[^a-zA-Z0-9]/g, '_')}_transcript.txt`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 text-violet-300 transition-colors text-sm font-medium"
                  >
                    <Download className="w-4 h-4" />
                    Download Transcript
                  </button>
                )}
              </div>
              {(transcript?.length ?? 0) === 0 ? (
                <div className="flex items-center gap-3 text-white/40 py-8 justify-center">
                  <AlertCircle className="w-5 h-5" />
                  <p>No transcript yet. Start recording to see speech transcription here.</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[400px] overflow-y-auto">
                  {(transcript ?? []).map((text: string, i: number) => (
                    <div key={i} className="p-3 rounded-xl bg-white/5 text-sm leading-relaxed">
                      {text}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Back */}
            <button
              onClick={() => { setActiveSession(null); setTranscript([]); setQrData(null); }}
              className="text-white/50 hover:text-white/80 transition-colors text-sm"
            >
              ← Back to all sessions
            </button>
          </div>
        )}
      </div>

      {/* Change Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setShowPasswordModal(false)}>
          <div className="w-full max-w-md mx-4 rounded-2xl bg-[#1a1740] border border-white/10 p-8 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-display text-xl font-bold">Change Password</h2>
              <button onClick={() => setShowPasswordModal(false)} className="text-white/50 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {passwordSuccess ? (
              <div className="text-center py-4">
                <div className="text-4xl mb-3">✅</div>
                <p className="text-green-400 font-semibold mb-1">Password Changed</p>
                <p className="text-white/60 text-sm mb-6">Your password has been updated successfully.</p>
                <button onClick={() => setShowPasswordModal(false)} className="px-6 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm font-semibold transition-colors">Done</button>
              </div>
            ) : (
              <form onSubmit={async (e) => {
                e.preventDefault();
                setPasswordError('');
                if (newPassword.length < 6) { setPasswordError('New password must be at least 6 characters'); return; }
                if (newPassword !== confirmPassword) { setPasswordError('Passwords do not match'); return; }
                setChangingPassword(true);
                try {
                  const res = await fetch('/api/auth/change-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ currentPassword, newPassword }),
                  });
                  const data = await res.json();
                  if (!res.ok) { setPasswordError(data?.error || 'Failed to change password'); }
                  else { setPasswordSuccess(true); toast.success('Password changed successfully'); }
                } catch { setPasswordError('Something went wrong'); }
                setChangingPassword(false);
              }} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-white/70 mb-1.5">Current Password</label>
                  <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white text-sm placeholder:text-white/40 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
                    placeholder="Enter current password" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/70 mb-1.5">New Password</label>
                  <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white text-sm placeholder:text-white/40 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
                    placeholder="Min 6 characters" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/70 mb-1.5">Confirm New Password</label>
                  <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white text-sm placeholder:text-white/40 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
                    placeholder="Repeat new password" />
                </div>
                {passwordError && <p className="text-red-400 text-sm text-center bg-red-500/10 rounded-lg py-2">{passwordError}</p>}
                <button type="submit" disabled={changingPassword}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 font-semibold transition-all disabled:opacity-50 flex items-center justify-center gap-2">
                  {changingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                  Change Password
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}