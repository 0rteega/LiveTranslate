'use client';
import { websocketFetch } from "@/lib/websocket/transport";

import { useAudioInput } from "@/hooks/use-audio-input";
import { transcribeAudio } from "@/lib/transcribe";
import { controlCenterRequest, type RuntimeSettings, type SpeechSettings } from '@/lib/control-center';
import { toSpeechLanguage } from "@/lib/languages";
import {
  DEFAULT_VAD_PROFILE,
  VoiceActivityDetector,
  type VADUtteranceMetadata,
} from "@/lib/audio/voice-activity-detector";
import { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, Radio, Square, QrCode, Languages, Users, Plus, Clock, AlertCircle, Volume2, Copy, Check, Loader2, Download, FileText, BookOpen, X, Tag, Trash2, LogOut, KeyRound, Activity } from 'lucide-react';
import Link from 'next/link';
import { signOut } from 'next-auth/react';
import {
  SPEECH_LANGUAGES,
  SPEECH_LANGUAGE_MAP,
  SUPPORTED_LANGUAGES,
} from "@/lib/constants";
import { buildDictionaryHotwords, DOMAIN_DICTIONARIES } from '@/lib/dictionaries';
import { toast } from 'sonner';

interface Session {
  id: string;
  name: string;
  status: string;
  sourceLanguage: string;
  availableLanguages: string[];
  domain: string;
  customTerms: string | null;
  createdAt: string;
  endedAt: string | null;
  transcript?: string | null;
}

interface ConferenceUtterance {
  sequenceId: number;
  blob: Blob;
  captureStartedAt: number;
  captureMs: number;
  captureReason: VADUtteranceMetadata['reason'];
}

type ConferenceLatencyStatus = 'completed' | 'skipped' | 'failed';

interface ConferenceLatencyMetric {
  sequenceId: number;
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

interface ConferencePreparationResult {
  success: boolean;
  status: string;
  totalMs?: number;
  error?: string;
  performance?: {
    translationLastRunMs: number | null;
    omnivoiceLastRunMsByVoice: Record<string, number | null>;
    omnivoiceAverageLastRunMs: number | null;
    speechLastRunMs: number | null;
  };
  services?: {
    translation?: {
      status: string;
      ready: boolean;
      lastRunMs?: number | null;
    };
    omnivoice?: {
      status: string;
      ready: boolean;
      lastRunMsByVoice?: Record<string, number | null>;
      averageLastRunMs?: number | null;
    };
    speech?: {
      status: string;
      ready: boolean;
      lastRunMs?: number | null;
    };
  };
}

const MAX_LATENCY_HISTORY = 100;
// Temporary comparison: retain dictionaries, but omit live Speech hotwords.
const ENABLE_SPEECH_HOTWORDS = false;

export function OperatorConsole() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const audioInput = useAudioInput(activeSession?.status === 'active' ? activeSession.id : undefined);
  const [transcript, setTranscript] = useState<string[]>([]);
  const transcriptRef = useRef<string[]>([]);
  const [resumingSessionId, setResumingSessionId] = useState<string | null>(null);
  const replaceTranscript = (lines: string[]) => {
    transcriptRef.current = lines;
    setTranscript(lines);
  };
  const [selectedTranslationLanguage, setSelectedTranslationLanguage] = useState<string | null>(null);
  const [translationHistory, setTranslationHistory] = useState<Record<string, string[]>>({});
  const [qrData, setQrData] = useState<{ qrDataUrl: string; joinUrl: string } | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [listenerCount, setListenerCount] = useState(0);
  const [listenersByLanguage, setListenersByLanguage] = useState<Record<string, number>>({});
  const [isCreating, setIsCreating] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isPreparingConference, setIsPreparingConference] = useState(false);
  const [preparationResult, setPreparationResult] = useState<ConferencePreparationResult | null>(null);
  const [sessionName, setSessionName] = useState('');
  const [
  sourceLanguage,
  setSourceLanguage,
] = useState("auto");
  const [
    selectedListenerLanguages,
    setSelectedListenerLanguages,
  ] = useState<string[]>([]);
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

  const vadRef = useRef<VoiceActivityDetector | null>(null);
  const processingQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pollRef = useRef<NodeJS.Timeout | null>(null);
  const recentContextRef = useRef<string>('');
  const activeSessionRef = useRef<Session | null>(null);
  const latencyHistoryRef = useRef<ConferenceLatencyMetric[]>([]);
  const sequenceCounterRef = useRef(0);
  const runIdRef = useRef<string | null>(null);

  // Keep ref in sync with state so interval callbacks always see latest
  useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);

  useEffect(() => {
    setPreparationResult(null);
    setIsPreparingConference(false);
    setSelectedTranslationLanguage(null);
    setTranslationHistory({});
    setListenerCount(0);
    setListenersByLanguage({});
  }, [activeSession?.id]);

  useEffect(() => {
    return () => {
      void vadRef.current?.stop({ emitCurrentUtterance: false });
      vadRef.current = null;
    };
  }, []);

  // Fetch sessions
  const fetchSessions = useCallback(async () => {
    try {
      const res = await websocketFetch('/api/sessions');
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
          const res = await websocketFetch(`/api/sessions/${activeSession.id}`);
          const data = await res.json();
          if (activeSessionRef.current?.id !== activeSession.id) return;
          setListenerCount(data?.listenerCount ?? 0);
          const counts = data?.listenersByLanguage ?? {};
          setListenersByLanguage(counts);
          setSelectedTranslationLanguage(current => current && (counts[current] ?? 0) > 0 ? current : null);
        } catch (e: any) { /* ignore */ }
      };
      poll();
      pollRef.current = setInterval(poll, 5000);
      return () => { if (pollRef.current) clearInterval(pollRef.current); };
    }
  }, [activeSession?.id, activeSession?.status]);

  const toggleListenerLanguage = (
    languageCode: string,
  ) => {
    setSelectedListenerLanguages(
      (currentLanguages) =>
        currentLanguages.includes(
          languageCode,
        )
          ? currentLanguages.filter(
              (code) =>
                code !== languageCode,
            )
          : [
              ...currentLanguages,
              languageCode,
            ],
    );
  };

  // Create session
  const createSession = async () => {
    if (!sessionName.trim()) {
      toast.error('Please enter a session name');
      return;
    }

    if (
      selectedListenerLanguages.length === 0
    ) {
      toast.error(
        'Please select at least one listener language',
      );
      return;
    }

    setIsCreating(true);
    try {
      const res = await websocketFetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: sessionName.trim(),
          sourceLanguage,
          availableLanguages:
            selectedListenerLanguages,
          domain: selectedDomain,
          customTerms: customTerms.length > 0 ? customTerms.join(',') : null,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data?.error ??
            'Failed to create session',
        );
      }

      if (data?.session) {
        setActiveSession(data.session);
        replaceTranscript([]);
        recentContextRef.current = '';
        setSessions((prev) => [data.session, ...(prev ?? [])]);
        setShowNewSession(false);
        setSessionName('');
        setSourceLanguage('auto');
        setSelectedListenerLanguages([]);
        setSelectedDomain('church');
        setCustomTerms([]);
        setNewTerm('');
        toast.success('Session created!');
        // Generate QR
        fetchQr(data.session.id);
      }
    } catch (e: any) {
      toast.error(
        e instanceof Error
          ? e.message
          : 'Failed to create session',
      );
    } finally {
      setIsCreating(false);
    }
  };

  const fetchQr = async (sessionId: string) => {
    try {
      const res = await fetch(`/api/sessions/${sessionId}/qrcode`, { cache: "no-store" });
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
      await stopRecording();
      audioInput.stop();
      const fullTranscript = transcriptRef.current.join('\n');
      const response = await websocketFetch(`/api/sessions/${activeSession.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'ended', transcript: fullTranscript }),
      });
      if (!response.ok) throw new Error('Failed to end session');
      const { session } = await response.json();
      setActiveSession(session);
      toast.success('Session ended — transcript saved!');
      fetchSessions();
    } catch (e: any) {
      toast.error('Failed to end session');
    }
  };

  const resumeSession = async (session: Session) => {
    if (resumingSessionId) return;
    setResumingSessionId(session.id);
    try {
      const response = await websocketFetch(`/api/sessions/${session.id}`, session.status === 'ended' ? {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'active' }),
      } : undefined);
      if (!response.ok) throw new Error('Failed to resume session');
      const { session: resumed } = await response.json() as { session: Session };
      if (resumed.status !== 'active') throw new Error('Session has ended. Refresh the list and try again.');
      setPreparationResult(null);
      replaceTranscript(resumed.transcript ? resumed.transcript.split('\n') : []);
      recentContextRef.current = '';
      setQrData(null);
      setActiveSession(resumed);
      setSessions(previous => previous.map(item => item.id === resumed.id ? resumed : item));
      void fetchQr(resumed.id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to resume session');
    } finally {
      setResumingSessionId(null);
    }
  };

  // Download transcript
  const downloadTranscript = async (sessionId: string, sessionName: string) => {
    try {
      const res = await websocketFetch(`/api/sessions/${sessionId}`);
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

  const storeLatencyMetric = (metric: ConferenceLatencyMetric) => {
    latencyHistoryRef.current = [
      ...latencyHistoryRef.current,
      metric,
    ].slice(-MAX_LATENCY_HISTORY);

    console.groupCollapsed(
      `%c[Conference Latency #${metric.sequenceId}] ${Math.round(metric.totalMs)} ms`,
      'color: #a78bfa; font-weight: 700;'
    );
    console.table({
      sequenceId: metric.sequenceId,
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

  const enqueueUtterance = (
    blob: Blob,
    metadata: VADUtteranceMetadata,
  ) => {
    const utterance: ConferenceUtterance = {
      sequenceId: ++sequenceCounterRef.current,
      blob,
      captureStartedAt: metadata.startedAt,
      captureMs: metadata.durationMs,
      captureReason: metadata.reason,
    };

    // Every utterance receives its sequence ID at capture time. The promise
    // chain ensures transcription, translation, transcript updates, and
    // broadcast all remain in that same order even when capture continues.
    processingQueueRef.current = processingQueueRef.current
      .then(() => processUtterance(utterance))
      .catch((error: unknown) => {
        console.error(`Utterance #${utterance.sequenceId} queue error:`, error);
      });
  };

  const prepareConference = async () => {
    if (!activeSession?.id || isPreparingConference) {
      return;
    }

    setIsPreparingConference(true);
    setPreparationResult(null);

    try {
      const response = await websocketFetch(
        `/api/sessions/${activeSession.id}/prepare`,
        {
          method: 'POST',
        },
      );

      const data =
        (await response.json()) as ConferencePreparationResult;

      setPreparationResult(data);

      if (!response.ok || !data.success) {
        throw new Error(
          data.error ??
            'Conference preparation failed.',
        );
      }

      toast.success(
        `Conference ready in ${Math.round((data.totalMs ?? 0) / 100) / 10}s`,
      );
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Conference preparation failed.';

      setPreparationResult((current) =>
        current ?? {
          success: false,
          status: 'failed',
          error: message,
        },
      );

      toast.error(message);
    } finally {
      setIsPreparingConference(false);
    }
  };

  const startRecording = async () => {
    if (vadRef.current || isRecording) return;

    if (!preparationResult?.success) {
      toast.error(
        'Prepare the conference before starting the recording.',
      );
      return;
    }

    try {
      recentContextRef.current = '';
      latencyHistoryRef.current = [];
      sequenceCounterRef.current = 0;
      runIdRef.current = crypto.randomUUID();
      processingQueueRef.current = Promise.resolve();

      const speechSettings = await controlCenterRequest<RuntimeSettings<SpeechSettings>>('speech');
      const inputStream = audioInput.stream.current?.active
        ? audioInput.stream.current
        : await audioInput.start();
      const detector = new VoiceActivityDetector({
        stream: inputStream,
        profile: speechSettings.active.vad_profile ?? DEFAULT_VAD_PROFILE,
        onDiagnostic: process.env.NODE_ENV === 'development'
          ? (diagnostic) => console.debug('[VAD segment]', diagnostic)
          : undefined,
        onUtterance: (blob, metadata) => {
          enqueueUtterance(blob, metadata);
        },
        onError: (error) => {
          console.error('Voice activity detector error:', error);
        },
      });

      vadRef.current = detector;
      await detector.start();
      setIsRecording(true);
      toast.success('Recording started');
    } catch (e: any) {
      vadRef.current = null;
      runIdRef.current = null;
      setIsRecording(false);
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

  const stopRecording = async () => {
    const detector = vadRef.current;
    vadRef.current = null;
    setIsRecording(false);

    if (!detector) {
      runIdRef.current = null;
      return;
    }

    try {
      // Flush a valid in-progress utterance before closing the microphone.
      await detector.stop({ emitCurrentUtterance: true });
      await processingQueueRef.current;
    } catch (error) {
      console.error('Failed to stop voice activity detector:', error);
    } finally {
      runIdRef.current = null;
    }
  };

  const processUtterance = async ({
    sequenceId,
    blob,
    captureStartedAt,
    captureMs,
    captureReason,
  }: ConferenceUtterance) => {
    if (blob.size < 500) return;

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
        sequenceId,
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

      console.debug(
        `[Conference Utterance #${sequenceId}] Processing ${Math.round(captureMs)} ms capture (${captureReason}).`
      );

        const speechLanguage =
          toSpeechLanguage(
            session.sourceLanguage,
          );

        const runId =
          runIdRef.current ?? undefined;

        const sessionCustomTerms =
          session.customTerms
            ?.split(",")
            .map((term) =>
              term.trim()
            )
            .filter(Boolean) ??
          [];

        const hotwords =
          !ENABLE_SPEECH_HOTWORDS ||
          session.sourceLanguage === "auto" ||
          !speechLanguage
            ? undefined
            : buildDictionaryHotwords(
                session.domain,
                speechLanguage,
                sessionCustomTerms,
              ) || undefined;

              console.log("[Speech Hotwords]", {
              sourceLanguage: session.sourceLanguage,
              speechLanguage,
              domain: session.domain,
              customTerms: sessionCustomTerms,
              hotwords,
              hotwordsLength: hotwords?.length ?? 0,
            });


        const transcriptionStartedAt =
          performance.now();

        const transcription =
          await transcribeAudio(
            blob,
            speechLanguage,
            {
              sessionId: session.id,
              sessionName: session.name,
              runId,
              chunkSequence: sequenceId,
              hotwords,
            },
          );
        text = transcription.transcript.trim();

        const translationSourceLanguage =
          session.sourceLanguage.trim().toLowerCase() === "auto"
            ? transcription.language?.trim()
            : session.sourceLanguage;

        if (
          text &&
          (!translationSourceLanguage ||
            translationSourceLanguage.toLowerCase() === "auto")
        ) {
          throw new Error("Speech language detection returned no language. Please select a source language and try again.");
        }

        transcriptionMs =
          performance.now() -
          transcriptionStartedAt;

      if (!text || text.length < 3 || /^[\s.…,;:!?\-–—]+$/.test(text)) {
        completeMetric('skipped', { skipReason: 'Noise or empty transcription' });
        return;
      }

      const lastLine = recentContextRef.current;
      if (lastLine && text === lastLine) {
        console.log(`Skipping exact duplicate transcript line #${sequenceId}`);
        completeMetric('skipped', { skipReason: 'Exact duplicate transcript' });
        return;
      }
      recentContextRef.current = text;

      // Because processUtterance is called through the ordered queue, transcript
      // state is always appended in sequence-ID order.
      replaceTranscript([...transcriptRef.current, text]);

      setIsTranslating(true);
      translationStartedAt = performance.now();

      try {
        const translationResponse = await websocketFetch(`/api/sessions/${session.id}/translate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            sourceLanguage: translationSourceLanguage,
            sessionName: session.name,
            runId,
            chunkSequence: sequenceId,
            sequenceId,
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
        const data = await translationResponse.json();
        if (activeSessionRef.current?.id === session.id) {
          setTranslationHistory((previous) => {
            const next = { ...previous };
            for (const translation of data.translations ?? []) {
              if (typeof translation.code === 'string' && typeof translation.text === 'string') {
                next[translation.code] = [...(next[translation.code] ?? []), translation.text];
              }
            }
            return next;
          });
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
      console.error(`Processing error for utterance #${sequenceId}:`, err);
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
    <div className="min-h-screen bg-gradient-to-br from-[#141415] via-[#141415] to-[#141415] text-white">
      {/* Header */}
      <header className="sticky top-0 z-50 backdrop-blur-md bg-white/5 border-b border-white/10">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-gradient-to-br from-teal-500 to-teal-800 flex items-center justify-center">
              <Languages className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <span className="font-display text-lg sm:text-xl font-bold tracking-tight">LiveTranslate</span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-4">
            <span className="text-xs sm:text-sm text-white/50 hidden sm:inline">Operator Console</span>
            <Link
              href="/console"
              className="flex items-center gap-1.5 text-xs sm:text-sm text-white/50 hover:text-white transition-colors"
              aria-label="AI Console"
              title="AI Console"
            >
              <Activity className="w-4 h-4" />
              <span className="hidden sm:inline">AI Console</span>
            </Link>
            <button
              onClick={() => { setShowPasswordModal(true); setPasswordError(''); setPasswordSuccess(false); setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); }}
              className="flex items-center gap-1.5 text-xs sm:text-sm text-white/50 hover:text-white transition-colors"
              title="Change Password"
            >
              <KeyRound className="w-4 h-4" />
              <span className="hidden sm:inline">Password</span>
            </button>
            <button
              onClick={() => signOut({ callbackUrl: new URL('/login', window.location.origin).href })}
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
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-white/40 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
                    onKeyDown={(e: React.KeyboardEvent) => e.key === 'Enter' && createSession()}
                  />

                  {/* Source Language Selection */}
                  <div>
                    <label className="block text-sm font-medium text-white/70 mb-2">
                      <Languages className="w-4 h-4 inline-block mr-1.5 -mt-0.5" />
                      What language will the speaker be using?
                    </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {SPEECH_LANGUAGES.map((language) => {
                      const selected =
                        sourceLanguage === language.code;

                      return (
                        <button
                          key={language.code}
                          type="button"
                          onClick={() =>
                            setSourceLanguage(language.code)
                          }
                          className={`flex items-center gap-2.5 p-3 rounded-xl border transition-all text-left ${
                            selected
                              ? "bg-teal-600/30 border-teal-500 text-white shadow-md shadow-teal-500/10"
                              : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10 hover:border-white/20"
                          }`}
                        >
                          <span
                            className={
                              language.code === "auto"
                                ? "flex min-w-10 items-center justify-center text-xs font-bold tracking-wide text-teal-200"
                                : "flex min-w-10 items-center justify-center text-sm font-semibold"
                            }
                          >
                            {language.code === "auto"
                              ? language.displayCode
                              : language.flag}
                          </span>

                          <div className="min-w-0">
                            <p className="text-sm font-medium">
                              {language.name}
                            </p>

                            <p className="truncate text-xs text-white/50">
                              {language.nativeName}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  </div>

                  {/* Listener Language Selection */}
                  <div>
                    <div className="mb-2 flex items-start justify-between gap-3">
                      <div>
                        <label className="block text-sm font-medium text-white/70">
                          <Users className="mr-1.5 inline-block h-4 w-4 -mt-0.5" />
                          Which languages will be available to listeners?
                        </label>
                        <p className="mt-1 text-xs text-white/45">
                          Select one or more languages. Only these options will appear on the listener page.
                        </p>
                      </div>

                      <span className="shrink-0 rounded-full bg-teal-500/15 px-2.5 py-1 text-xs font-medium text-teal-200">
                        {selectedListenerLanguages.length} selected
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                      {SUPPORTED_LANGUAGES.map(
                        (language) => {
                          const selected =
                            selectedListenerLanguages.includes(
                              language.code,
                            );

                          return (
                            <button
                              key={language.code}
                              type="button"
                              aria-pressed={selected}
                              onClick={() =>
                                toggleListenerLanguage(
                                  language.code,
                                )
                              }
                              className={`relative flex items-center gap-2.5 rounded-xl border p-3 text-left transition-all ${
                                selected
                                  ? "border-teal-500 bg-teal-600/30 text-white shadow-md shadow-teal-500/10"
                                  : "border-white/10 bg-white/5 text-white/70 hover:border-white/20 hover:bg-white/10"
                              }`}
                            >
                              <span className="flex min-w-8 items-center justify-center text-xl">
                                {language.flag}
                              </span>

                              <div className="min-w-0 pr-5">
                                <p className="truncate text-sm font-medium">
                                  {language.name}
                                </p>
                                <p className="truncate text-xs text-white/50">
                                  {language.nativeName}
                                </p>
                              </div>

                              <span
                                className={`absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full border ${
                                  selected
                                    ? "border-teal-400 bg-teal-500 text-white"
                                    : "border-white/20 bg-black/10 text-transparent"
                                }`}
                              >
                                <Check className="h-3 w-3" />
                              </span>
                            </button>
                          );
                        },
                      )}
                    </div>
                  </div>

                  {/* Domain / Context Selection — temporarily hidden while testing raw transcription */}

                  <div className="flex gap-3">
                    <button
                      onClick={createSession}
                      disabled={isCreating}
                      className="px-6 py-3 rounded-xl bg-gradient-to-r from-teal-800 to-teal-800 hover:from-teal-800 hover:to-teal-800 font-semibold transition-all disabled:opacity-50 flex items-center gap-2"
                    >
                      {isCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                      Create Session
                    </button>
                    <button
                      onClick={() => { setShowNewSession(false); setSessionName(''); setSourceLanguage('auto'); setSelectedListenerLanguages([]); setSelectedDomain('church'); setCustomTerms([]); setNewTerm(''); }}
                      className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 font-medium transition-all"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => { setShowNewSession(true); setSelectedListenerLanguages([]); }}
                  className="px-8 py-4 rounded-xl bg-gradient-to-r from-teal-800 to-teal-800 hover:from-teal-800 hover:to-teal-800 font-semibold text-lg transition-all flex items-center gap-2 shadow-lg shadow-teal-500/25"
                >
                  <Plus className="w-5 h-5" />
                  New Session
                </button>
              )}
            </div>

            {/* Past Sessions */}
            <div className="rounded-2xl bg-white/5 border border-white/10 p-5 sm:p-8">
              <h3 className="font-display text-xl font-semibold mb-4 flex items-center gap-2">
                <Clock className="w-5 h-5 text-teal-400" />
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
                      onClick={() => { if (s.status === 'active') void resumeSession(s); }}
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
                        <button
                          type="button"
                          disabled={resumingSessionId !== null}
                          onClick={(event) => {
                            event.stopPropagation();
                            void resumeSession(s);
                          }}
                          className="rounded-full bg-green-500/20 px-3 py-1 text-xs text-green-400 hover:bg-green-500/30 disabled:opacity-50"
                        >
                          {resumingSessionId === s.id ? 'Resuming…' : 'Resume'}
                        </button>
                        <button
                          onClick={async (e: React.MouseEvent) => {
                            e.stopPropagation();
                            if (!confirm(`Clear audio, logs and transcript for "${s.name}"? Stop any ongoing recording first. The session will remain. This cannot be undone.`)) return;
                            try {
                              const res = await websocketFetch(`/api/sessions/${s.id}/clear-data`, { method: 'POST' });
                              const result = await res.json();
                              if (!res.ok) throw new Error(result.error || 'Failed to clear session data');
                              toast.success('Session data cleared');
                            } catch (error) {
                              toast.error(error instanceof Error ? error.message : 'Failed to clear session data');
                            }
                          }}
                          className="text-xs px-3 py-1.5 rounded-full bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 transition-colors"
                          title="Clear session audio, logs and transcript"
                        >
                          Clear data
                        </button>
                        {s?.status === 'ended' && (
                          <button
                            onClick={(e: React.MouseEvent) => { e.stopPropagation(); downloadTranscript(s.id, s.name); }}
                            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-teal-500/20 text-teal-300 hover:bg-teal-500/30 transition-colors"
                            title="Download transcript"
                          >
                            <Download className="w-3 h-3" />
                            Transcript
                          </button>
                        )}
                        <button
                          onClick={async (e: React.MouseEvent) => {
                            e.stopPropagation();
                            if (!confirm(`Delete session "${s?.name ?? 'Untitled'}" and its audio, logs and transcript? Stop any ongoing recording first. This cannot be undone.`)) return;
                            try {
                              const res = await websocketFetch(`/api/sessions/${s.id}`, { method: 'DELETE' });
                              if (res.ok) {
                                setSessions((prev) => (prev ?? []).filter((x: Session) => x.id !== s.id));
                                if (activeSession?.id === s.id) setActiveSession(null);
                                toast.success('Session deleted');
                              } else {
                                const result = await res.json().catch(() => ({}));
                                toast.error(result.error || 'Failed to delete session');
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
                  <span className="flex items-center gap-1.5 text-sm text-teal-300">
                    <Languages className="w-3.5 h-3.5" />
                    {(() => {
                      const language =
                        SPEECH_LANGUAGE_MAP[
                          activeSession?.sourceLanguage ?? "auto"
                        ];

                      return (
                        <>
                          <span>
                            {language?.code === "auto"
                              ? "✨"
                              : language?.flag ?? "🌐"}
                          </span>

                          <span>
                            {language?.name ??
                              activeSession?.sourceLanguage ??
                              "Automatic"}
                          </span>
                        </>
                      );
                    })()}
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
                  <code className="px-4 py-2 rounded-lg bg-white/10 text-sm text-teal-300 font-mono">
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

            {/* Conference Preparation */}
            <div className="rounded-2xl bg-white/5 border border-white/10 p-5 sm:p-8">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <h3 className="font-display text-lg font-semibold flex items-center gap-2">
                    {preparationResult?.success ? (
                      <Check className="w-5 h-5 text-green-400" />
                    ) : isPreparingConference ? (
                      <Loader2 className="w-5 h-5 animate-spin text-teal-400" />
                    ) : (
                      <Clock className="w-5 h-5 text-teal-400" />
                    )}
                    Prepare Conference
                  </h3>
                  <p className="mt-2 text-sm text-white/60">
                    Warm Translation, the selected listener voices, and Speech before recording starts.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={prepareConference}
                  disabled={isPreparingConference || isRecording}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-800 to-teal-800 px-6 py-3 font-semibold transition-all hover:from-teal-800 hover:to-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isPreparingConference ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Preparing...
                    </>
                  ) : preparationResult?.success ? (
                    <>
                      <Check className="h-4 w-4" />
                      Prepare Again
                    </>
                  ) : (
                    <>
                      <Clock className="h-4 w-4" />
                      Prepare Conference
                    </>
                  )}
                </button>
              </div>

              {preparationResult?.success && preparationResult.performance && (
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-green-500/20 bg-green-500/10 p-4">
                    <p className="text-xs uppercase tracking-wide text-green-300/70">Translation hot latency</p>
                    <p className="mt-1 text-xl font-semibold text-green-300">
                      {preparationResult.performance.translationLastRunMs ?? '—'} ms
                    </p>
                  </div>

                  <div className="rounded-xl border border-green-500/20 bg-green-500/10 p-4">
                    <p className="text-xs uppercase tracking-wide text-green-300/70">Voice average hot latency</p>
                    <p className="mt-1 text-xl font-semibold text-green-300">
                      {preparationResult.performance.omnivoiceAverageLastRunMs ?? '—'} ms
                    </p>
                    <div className="mt-2 space-y-1 text-xs text-white/55">
                      {Object.entries(
                        preparationResult.performance.omnivoiceLastRunMsByVoice ?? {},
                      ).map(([voice, latency]) => (
                        <div key={voice} className="flex justify-between gap-3">
                          <span>{voice}</span>
                          <span>{latency ?? '—'} ms</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-green-500/20 bg-green-500/10 p-4">
                    <p className="text-xs uppercase tracking-wide text-green-300/70">Speech hot latency</p>
                    <p className="mt-1 text-xl font-semibold text-green-300">
                      {preparationResult.performance.speechLastRunMs ?? '—'} ms
                    </p>
                  </div>
                </div>
              )}

              {preparationResult && !preparationResult.success && (
                <div className="mt-5 flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{preparationResult.error ?? 'Conference preparation failed.'}</span>
                </div>
              )}
            </div>

            {/* Recording Controls */}
            <div className="grid md:grid-cols-2 gap-4 sm:gap-6">
              {/* Mic Control */}
              <div className="rounded-2xl bg-white/5 border border-white/10 p-5 sm:p-8">
                <h3 className="font-display text-lg font-semibold mb-4 flex items-center gap-2">
                  <Mic className="w-5 h-5 text-teal-400" />
                  Audio Capture
                </h3>
                <p className="text-white/60 text-sm mb-6">
                  Start recording to capture conference audio. Speech will be transcribed and translated automatically.
                </p>
                <div className="mb-6 space-y-4">
                  <div>
                    <label htmlFor="audio-input" className="mb-2 block text-sm font-medium">Audio input</label>
                    <select
                      id="audio-input"
                      value={audioInput.deviceId}
                      disabled={isRecording || audioInput.busy}
                      onChange={(event) => {
                        const id = event.target.value;
                        audioInput.setDeviceId(id);
                        void audioInput.start(id).catch(() => {});
                      }}
                      className="w-full rounded-xl border border-white/20 bg-[#302b63] p-3 text-sm disabled:opacity-50"
                    >
                      <option value="">System default microphone</option>
                      {audioInput.devices.filter(device => device.deviceId).map((device, index) => (
                        <option key={device.deviceId} value={device.deviceId}>{device.label || `Audio input ${index + 1}`}</option>
                      ))}
                    </select>
                    <p className="mt-2 text-xs text-white/50">Allow microphone access to see device names and the live signal level. Stop recording to change the source.</p>
                  </div>
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                      <span>Input level</span>
                      <span className="text-white/60">{!audioInput.monitoring ? (audioInput.busy ? 'Connecting audio…' : 'Audio unavailable') : audioInput.peak >= 0.98 ? 'Too loud / clipping' : audioInput.levelDb < -45 ? 'Quiet / no signal' : audioInput.levelDb < -30 ? 'Low signal' : 'Good level'}</span>
                    </div>
                    <div role="meter" aria-label="Audio input level" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.round(audioInput.levelDb)} aria-valuetext={`${Math.round(audioInput.levelDb)} dBFS`} className="h-3 overflow-hidden rounded-full bg-white/10">
                      <div className={`h-full transition-all duration-100 ${audioInput.peak >= 0.98 ? 'bg-red-400' : audioInput.levelDb < -30 ? 'bg-amber-400' : 'bg-green-400'}`} style={{ width: `${audioInput.monitoring ? Math.min(100, Math.max(0, (audioInput.levelDb + 60) / 60 * 100)) : 0}%` }} />
                    </div>
                    <div className="mt-1 flex justify-between text-xs text-white/40"><span>Quiet</span><span>{audioInput.monitoring ? `${Math.round(audioInput.levelDb)} dBFS` : '—'}</span><span>Loud</span></div>
                  </div>
                  {audioInput.error && <p role="alert" className="text-sm text-red-300">{audioInput.error}</p>}
                </div>
                <div className="flex items-center gap-4">
                  <button
                    onClick={isRecording ? stopRecording : startRecording}
                    disabled={!isRecording && (!preparationResult?.success || isPreparingConference || audioInput.busy)}
                    className={`px-8 py-4 rounded-xl font-semibold text-lg transition-all flex items-center gap-3 disabled:cursor-not-allowed disabled:opacity-50 ${
                      isRecording
                        ? 'bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30'
                        : 'bg-gradient-to-r from-teal-800 to-teal-800 hover:from-teal-800 hover:to-teal-800 shadow-lg shadow-teal-500/25'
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
                  <div className="mt-4 flex items-center gap-2 text-teal-400 text-sm">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Translating...
                  </div>
                )}
              </div>

              {/* Languages Status */}
              <div className="rounded-2xl bg-white/5 border border-white/10 p-5 sm:p-8">
                <h3 className="font-display text-lg font-semibold mb-4 flex items-center gap-2">
                  <Languages className="w-5 h-5 text-teal-400" />
                  Translation Languages
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  {SUPPORTED_LANGUAGES
                    .filter((language) =>
                      (
                        activeSession?.availableLanguages ??
                        []
                      ).includes(
                        language.code,
                      ),
                    )
                    .map((lang) => (
                      <button
                        type="button"
                        key={lang.code}
                        aria-pressed={selectedTranslationLanguage === lang.code}
                        disabled={(listenersByLanguage[lang.code] ?? 0) === 0}
                        onClick={() => setSelectedTranslationLanguage(lang.code)}
                        className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 disabled:opacity-40 disabled:cursor-not-allowed ${selectedTranslationLanguage === lang.code ? 'border-teal-400 bg-teal-500/25' : 'border-transparent bg-white/5 hover:bg-white/10'}`}
                      >
                        <span className="text-2xl">
                          {lang.flag}
                        </span>
                        <div>
                          <p className="text-sm font-medium">
                            {lang.name}
                          </p>
                          <p className="text-xs text-white/40">
                            {lang.nativeName}
                          </p>
                          <p className="mt-1 flex items-center gap-1 text-xs text-white/50">
                            <Users className="h-3.5 w-3.5" />
                            {listenersByLanguage[lang.code] ?? 0} listener{(listenersByLanguage[lang.code] ?? 0) !== 1 ? 's' : ''}
                          </p>
                        </div>
                      </button>
                    ))}
                </div>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2 sm:gap-6">
            {/* Transcript */}
            <div className="min-w-0 rounded-2xl bg-white/5 border border-white/10 p-5 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h3 className="font-display text-lg font-semibold flex items-center gap-2">
                  <Volume2 className="w-5 h-5 text-teal-400" />
                  Live Transcript (Original)
                </h3>
                  <button
                    type="button"
                    disabled={transcript.length === 0}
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
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 transition-colors text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Download className="w-4 h-4" />
                    Download Transcript
                  </button>
              </div>
              {(transcript?.length ?? 0) === 0 ? (
                <div className="flex items-center gap-3 text-white/40 py-8 justify-center">
                  <AlertCircle className="w-5 h-5" />
                  <p>No transcript yet. Start recording to see speech transcription here.</p>
                </div>
              ) : (
                <div className="h-96 space-y-2 overflow-y-auto">
                  {(transcript ?? []).map((text: string, i: number) => (
                    <div key={i} className="p-3 rounded-xl bg-white/5 text-sm leading-relaxed break-words">
                      {text}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="min-w-0 rounded-2xl bg-white/5 border border-white/10 p-5 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h3 className="font-display text-lg font-semibold flex items-center gap-2">
                  <Languages className="w-5 h-5 text-teal-400" />
                  Live Translation{selectedTranslationLanguage ? ` (${SUPPORTED_LANGUAGES.find(language => language.code === selectedTranslationLanguage)?.name ?? selectedTranslationLanguage})` : ''}
                </h3>
                <button
                  type="button"
                  disabled={!selectedTranslationLanguage || !(translationHistory[selectedTranslationLanguage]?.length)}
                  onClick={() => {
                    if (!selectedTranslationLanguage) return;
                    const blob = new Blob([(translationHistory[selectedTranslationLanguage] ?? []).join('\n')], { type: 'text/plain;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `${(activeSession?.name ?? 'session').replace(/[^a-zA-Z0-9]/g, '_')}_translation_${selectedTranslationLanguage}.txt`;
                    link.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="flex items-center gap-2 rounded-lg bg-teal-500/20 px-4 py-2 text-sm text-teal-300 hover:bg-teal-500/30 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Download className="w-4 h-4" /> Download Translation
                </button>
              </div>
              <div className="h-96 overflow-y-auto space-y-2" aria-live="polite" aria-relevant="additions text">
                {!selectedTranslationLanguage ? (
                  <p className="py-12 text-center text-sm text-white/40">Select a language with active listeners above to view live translation.</p>
                ) : !(translationHistory[selectedTranslationLanguage]?.length) ? (
                  <p className="py-12 text-center text-sm text-white/40">Waiting for translations. New translations will appear here while recording.</p>
                ) : translationHistory[selectedTranslationLanguage].map((line, index) => (
                  <div key={index} className="rounded-xl bg-white/5 p-3 text-sm break-words">{line}</div>
                ))}
              </div>
            </div>
            </div>

            {/* Back */}
            <button
              onClick={() => { setActiveSession(null); setPreparationResult(null); replaceTranscript([]); setQrData(null); }}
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
          <div className="w-full max-w-md mx-4 rounded-2xl bg-[#19191b] border border-white/10 p-8 shadow-2xl" onClick={(e) => e.stopPropagation()}>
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
                <button onClick={() => setShowPasswordModal(false)} className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-sm font-semibold transition-colors">Done</button>
              </div>
            ) : (
              <form onSubmit={async (e) => {
                e.preventDefault();
                setPasswordError('');
                if (newPassword.length < 12) { setPasswordError('New password must be at least 12 characters'); return; }
                if (newPassword !== confirmPassword) { setPasswordError('Passwords do not match'); return; }
                setChangingPassword(true);
                try {
                  const res = await websocketFetch('/api/auth/change-password', {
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
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white text-sm placeholder:text-white/40 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
                    placeholder="Enter current password" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/70 mb-1.5">New Password</label>
                  <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white text-sm placeholder:text-white/40 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
                    placeholder="Min 12 characters" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/70 mb-1.5">Confirm New Password</label>
                  <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white text-sm placeholder:text-white/40 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
                    placeholder="Repeat new password" />
                </div>
                {passwordError && <p className="text-red-400 text-sm text-center bg-red-500/10 rounded-lg py-2">{passwordError}</p>}
                <button type="submit" disabled={changingPassword}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-teal-800 to-teal-800 hover:from-teal-800 hover:to-teal-800 font-semibold transition-all disabled:opacity-50 flex items-center justify-center gap-2">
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
