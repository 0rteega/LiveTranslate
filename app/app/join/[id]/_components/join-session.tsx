'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Languages, Volume2, VolumeX, Radio, ArrowLeft, Headphones, AlertCircle, Loader2, WifiOff, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { SUPPORTED_LANGUAGES, LANGUAGE_MAP } from '@/lib/constants';
import type { LanguageCode } from '@/lib/constants';

interface TranslationMessage {
  type: string;
  text: string;
  originalText?: string;
  language?: string;
  timestamp?: string;
  sessionId?: string;
  sessionName?: string;
  runId?: string;
  chunkSequence?: number;
  session_id?: string;
  session_name?: string;
  run_id?: string;
  chunk_sequence?: number;
  sequence?: number;
  metadata?: {
    sessionId?: string;
    sessionName?: string;
    runId?: string;
    chunkSequence?: number;
    session_id?: string;
    session_name?: string;
    run_id?: string;
    chunk_sequence?: number;
    sequence?: number;
  };
}

interface TTSCorrelationContext {
  sessionId?: string;
  sessionName?: string;
  runId?: string;
  chunkSequence?: number;
}

// BCP 47 tags for browser TTS fallback
const LANG_MAP: Record<string, string> = {
  en: 'en-US', es: 'es-ES', fr: 'fr-FR',
  de: 'de-DE', it: 'it-IT', nl: 'nl-NL',
  'pt-BR': 'pt-BR', 'pt-PT': 'pt-PT',
};

export function JoinSession({ sessionId }: { sessionId: string }) {
  const [selectedLang, setSelectedLang] = useState<LanguageCode | null>(null);
  const [connected, setConnected] = useState(false);
  const [messages, setMessages] = useState<TranslationMessage[]>([]);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [sessionInfo, setSessionInfo] = useState<{
    name: string;
    sourceLanguage: string;
    status: string;
    availableLanguages: LanguageCode[];
  } | null>(null);
  const [reconnectCount, setReconnectCount] = useState(0);
  const [isReconnecting, setIsReconnecting] = useState(false);

  const eventSourceRef = useRef<EventSource | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const synthRef = useRef<SpeechSynthesis | null>(null);
  const audioEnabledRef = useRef(true);
  const speechPrimedRef = useRef(false);
  const wakeLockRef = useRef<any>(null);
  const silentAudioRef = useRef<HTMLAudioElement | null>(null);
  const selectedLangRef = useRef<LanguageCode | null>(null);
  const audioQueueRef = useRef<string[]>([]);
  const isPlayingRef = useRef(false);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const reconnectTimerRef = useRef<NodeJS.Timeout | null>(null);
  const maxReconnectAttempts = 5;

  // Keep refs in sync
  useEffect(() => { audioEnabledRef.current = audioEnabled; }, [audioEnabled]);
  useEffect(() => { selectedLangRef.current = selectedLang; }, [selectedLang]);

  // Fetch session info on mount
  useEffect(() => {
    const fetchSessionInfo = async () => {
      try {
        const res = await fetch(`/api/sessions/${sessionId}`);
        if (res.ok) {
          const data = await res.json();
          if (data?.session) {
            const availableLanguages = Array.isArray(
              data.session.availableLanguages,
            )
              ? data.session.availableLanguages.filter(
                  (language: unknown): language is LanguageCode =>
                    typeof language === 'string' &&
                    Object.prototype.hasOwnProperty.call(
                      LANGUAGE_MAP,
                      language,
                    ),
                )
              : [];

            setSessionInfo({
              name: data.session.name,
              sourceLanguage: data.session.sourceLanguage,
              status: data.session.status,
              availableLanguages,
            });
            if (data.session.status === 'ended') {
              setSessionEnded(true);
            }
          }
        }
      } catch (e) {
        console.error('Failed to fetch session info:', e);
      }
    };
    fetchSessionInfo();
  }, [sessionId]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      synthRef.current = window.speechSynthesis ?? null;
      synthRef.current?.getVoices?.();
      window.speechSynthesis?.addEventListener?.('voiceschanged', () => {
        synthRef.current?.getVoices?.();
      });
    }
  }, []);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages]);

  // --- iOS Speech Priming ---
  const primeSpeechSynthesis = useCallback(() => {
    if (speechPrimedRef.current || !synthRef.current) return;
    try {
      synthRef.current.cancel();
      const primer = new SpeechSynthesisUtterance('');
      primer.volume = 0;
      synthRef.current.speak(primer);
      speechPrimedRef.current = true;
    } catch (e) {
      console.error('Speech priming failed:', e);
    }
  }, []);

  // --- Background Audio Keepalive ---
  const acquireWakeLock = useCallback(async () => {
    try {
      if ('wakeLock' in navigator) {
        wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
        wakeLockRef.current?.addEventListener?.('release', () => {
          wakeLockRef.current = null;
        });
      }
    } catch (e) {
      console.log('Wake Lock not available:', e);
    }
  }, []);

  const startSilentAudio = useCallback(() => {
    if (silentAudioRef.current) return;
    try {
      const silentWav = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
      const audio = new Audio(silentWav);
      audio.loop = true;
      audio.volume = 0.01;
      audio.play().catch(() => {});
      silentAudioRef.current = audio;
    } catch (e) {
      console.log('Silent audio keepalive failed:', e);
    }
  }, []);

  const releaseKeepAlive = useCallback(() => {
    try {
      wakeLockRef.current?.release?.();
      wakeLockRef.current = null;
    } catch (e) { /* ignore */ }
    try {
      if (silentAudioRef.current) {
        silentAudioRef.current.pause();
        silentAudioRef.current.src = '';
        silentAudioRef.current = null;
      }
    } catch (e) { /* ignore */ }
  }, []);

  // Re-acquire wake lock when page becomes visible again
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && connected && audioEnabledRef.current) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [connected, acquireWakeLock]);

  // --- Audio Queue Player ---
  const playNextInQueue = useCallback(() => {
    if (isPlayingRef.current || audioQueueRef.current.length === 0) {
      if (audioQueueRef.current.length === 0) setIsSpeaking(false);
      return;
    }

    if (!audioEnabledRef.current) {
      audioQueueRef.current = [];
      setIsSpeaking(false);
      return;
    }

    isPlayingRef.current = true;
    setIsSpeaking(true);
    const audioBase64 = audioQueueRef.current.shift()!;

    try {
      const audio = new Audio(`data:audio/mp3;base64,${audioBase64}`);
      currentAudioRef.current = audio;
      audio.onended = () => {
        isPlayingRef.current = false;
        currentAudioRef.current = null;
        playNextInQueue();
      };
      audio.onerror = () => {
        console.error('Audio playback error');
        isPlayingRef.current = false;
        currentAudioRef.current = null;
        playNextInQueue();
      };
      audio.play().catch((e) => {
        console.error('Audio play failed:', e);
        isPlayingRef.current = false;
        currentAudioRef.current = null;
        playNextInQueue();
      });
    } catch (e) {
      console.error('Audio creation error:', e);
      isPlayingRef.current = false;
      playNextInQueue();
    }
  }, []);

  // --- Browser TTS Fallback ---
  const speakWithBrowserTTS = useCallback((text: string, langCode: string) => {
    if (!synthRef.current || !audioEnabledRef.current) return;
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = LANG_MAP[langCode] ?? 'en-US';
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      const voices = synthRef.current.getVoices();
      const targetLang = utterance.lang.toLowerCase();
      const match = voices.find(v => v.lang.toLowerCase() === targetLang)
        || voices.find(v => v.lang.toLowerCase().startsWith(targetLang.split('-')[0]));
      if (match) utterance.voice = match;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      synthRef.current.speak(utterance);
    } catch (e: any) {
      console.error('Browser TTS error:', e);
    }
  }, []);

  // --- Fetch Neural TTS + Queue ---
  const speakText = useCallback(async (
    text: string,
    langCode: string,
    context?: TTSCorrelationContext,
  ) => {
    if (!audioEnabledRef.current) return;

    const requestSessionId = context?.sessionId ?? sessionId;
    const requestSessionName = context?.sessionName ?? sessionInfo?.name;

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          language: langCode,
          sessionId: requestSessionId,
          sessionName: requestSessionName,
          runId: context?.runId,
          chunkSequence: context?.chunkSequence,
        }),
      });

      const data = await res.json();

      if (data?.method === 'neural_tts' && data?.audio) {
        audioQueueRef.current.push(data.audio);
        playNextInQueue();
      } else if (data?.method === 'skip') {
        return;
      } else {
        speakWithBrowserTTS(text, langCode);
      }
    } catch (e) {
      console.error('TTS fetch error, falling back to browser:', e);
      speakWithBrowserTTS(text, langCode);
    }
  }, [playNextInQueue, speakWithBrowserTTS, sessionId, sessionInfo?.name]);

  // --- Auto-reconnect logic ---
  const scheduleReconnect = useCallback((lang: LanguageCode, attempt: number) => {
    if (attempt >= maxReconnectAttempts) {
      setConnectionError('Unable to reconnect after multiple attempts. Please tap "Reconnect" to try again.');
      setIsReconnecting(false);
      return;
    }
    // Exponential backoff: 1s, 2s, 4s, 8s, 16s
    const delay = Math.min(1000 * Math.pow(2, attempt), 16000);
    setIsReconnecting(true);
    setReconnectCount(attempt + 1);
    reconnectTimerRef.current = setTimeout(() => {
      connectToSession(lang, true);
    }, delay);
  }, []);

  const connectToSession = useCallback((lang: LanguageCode, isReconnect = false) => {
    if (!isReconnect) {
      setIsConnecting(true);
    }
    setConnectionError(null);

    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    const es = new EventSource(`/api/sessions/${sessionId}/listen?lang=${lang}`);
    eventSourceRef.current = es;

    es.onmessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event?.data ?? '{}');

        if (data?.type === 'connected') {
          setConnected(true);
          setIsConnecting(false);
          setIsReconnecting(false);
          setReconnectCount(0);
          setConnectionError(null);
        } else if (data?.type === 'session_ended') {
          setSessionEnded(true);
          setConnected(false);
          es.close();
        } else if (data?.type === 'translation') {
          const translation = data as TranslationMessage;

          setMessages((prev) => [...(prev ?? []), translation]);

          if (audioEnabledRef.current && translation.text) {
            const metadata = translation.metadata;

            const correlationContext: TTSCorrelationContext = {
              sessionId:
                translation.sessionId ??
                translation.session_id ??
                metadata?.sessionId ??
                metadata?.session_id ??
                sessionId,

              sessionName:
                translation.sessionName ??
                translation.session_name ??
                metadata?.sessionName ??
                metadata?.session_name ??
                sessionInfo?.name,

              runId:
                translation.runId ??
                translation.run_id ??
                metadata?.runId ??
                metadata?.run_id,

              chunkSequence:
                typeof translation.chunkSequence === 'number'
                  ? translation.chunkSequence
                  : typeof translation.chunk_sequence === 'number'
                    ? translation.chunk_sequence
                    : typeof translation.sequence === 'number'
                      ? translation.sequence
                      : typeof metadata?.chunkSequence === 'number'
                        ? metadata.chunkSequence
                        : typeof metadata?.chunk_sequence === 'number'
                          ? metadata.chunk_sequence
                          : typeof metadata?.sequence === 'number'
                            ? metadata.sequence
                            : undefined,
            };

            speakText(
              translation.text,
              selectedLangRef.current || lang,
              correlationContext,
            );
          }
        }
      } catch (e: any) {
        console.error('Parse error:', e);
      }
    };

    es.onerror = () => {
      setIsConnecting(false);
      if (es.readyState === EventSource.CLOSED) {
        setConnected(false);
        // Auto-reconnect with backoff
        scheduleReconnect(lang, reconnectCount);
      }
    };
  }, [sessionId, sessionInfo?.name, speakText, scheduleReconnect, reconnectCount]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      eventSourceRef.current?.close?.();
      synthRef.current?.cancel?.();
      currentAudioRef.current?.pause?.();
      audioQueueRef.current = [];
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      releaseKeepAlive();
    };
  }, [releaseKeepAlive]);

  const handleLanguageSelect = (code: LanguageCode) => {
    primeSpeechSynthesis();
    startSilentAudio();
    acquireWakeLock();
    setSelectedLang(code);
    connectToSession(code);
  };

  const handleDisconnect = () => {
    eventSourceRef.current?.close?.();
    synthRef.current?.cancel?.();
    currentAudioRef.current?.pause?.();
    audioQueueRef.current = [];
    isPlayingRef.current = false;
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    releaseKeepAlive();
    setConnected(false);
    setSelectedLang(null);
    setMessages([]);
    setSessionEnded(false);
    setConnectionError(null);
    setIsSpeaking(false);
    setIsReconnecting(false);
    setReconnectCount(0);
    speechPrimedRef.current = false;
  };

  const handleManualReconnect = () => {
    if (selectedLangRef.current) {
      setReconnectCount(0);
      setConnectionError(null);
      connectToSession(selectedLangRef.current, true);
    }
  };

  const handleToggleAudio = () => {
    if (audioEnabled) {
      synthRef.current?.cancel?.();
      currentAudioRef.current?.pause?.();
      audioQueueRef.current = [];
      isPlayingRef.current = false;
      setIsSpeaking(false);
      setAudioEnabled(false);
    } else {
      primeSpeechSynthesis();
      startSilentAudio();
      acquireWakeLock();
      setAudioEnabled(true);
    }
  };

  // --- Session ended (before language selection) ---
  if (sessionEnded && !selectedLang) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#0f0c29] via-[#302b63] to-[#24243e] text-white flex items-center justify-center">
        <div className="text-center px-6">
          <div className="w-20 h-20 rounded-full bg-white/10 flex items-center justify-center mx-auto mb-6">
            <AlertCircle className="w-10 h-10 text-white/60" />
          </div>
          <h2 className="font-display text-2xl font-bold mb-3">Session Ended</h2>
          <p className="text-white/60 mb-6">This translation session has concluded.</p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  // --- Language selection screen ---
  if (!selectedLang) {
    const sourceLang = sessionInfo?.sourceLanguage
      ? LANGUAGE_MAP[sessionInfo.sourceLanguage as LanguageCode]
      : null;

    const availableListenerLanguages = sessionInfo
      ? SUPPORTED_LANGUAGES.filter((language) =>
          sessionInfo.availableLanguages.includes(
            language.code as LanguageCode,
          ),
        )
      : [];

    return (
      <div className="min-h-screen bg-gradient-to-br from-[#0f0c29] via-[#302b63] to-[#24243e] text-white">
        <header className="sticky top-0 z-50 backdrop-blur-md bg-white/5 border-b border-white/10">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center">
              <Languages className="w-5 h-5 text-white" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight">LiveTranslate</span>
          </div>
        </header>

        <div className="max-w-[600px] mx-auto px-4 sm:px-6 py-10 sm:py-16 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-violet-500/20 text-violet-300 text-sm mb-6">
            <Headphones className="w-4 h-4" />
            Join Translation Session
          </div>

          {/* Session info */}
          {sessionInfo && (
            <div className="mb-8 p-4 rounded-xl bg-white/5 border border-white/10 inline-block">
              <p className="text-lg font-semibold">{sessionInfo.name}</p>
              {sourceLang && (
                <p className="text-sm text-white/50 mt-1">
                  Speaker language: {sourceLang.flag} {sourceLang.name}
                </p>
              )}
            </div>
          )}

          <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight mb-3">
            Choose Your Language
          </h1>
          <p className="text-white/60 mb-8 sm:mb-10">
            Select the language you want to hear the conference in.
          </p>

          {!sessionInfo ? (
            <div className="flex items-center justify-center gap-3 py-12 text-white/50">
              <Loader2 className="w-5 h-5 animate-spin" />
              Loading available languages...
            </div>
          ) : availableListenerLanguages.length === 0 ? (
            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-6 text-amber-200">
              <AlertCircle className="mx-auto mb-3 h-7 w-7" />
              <p className="font-medium">
                No listener languages are configured for this session.
              </p>
              <p className="mt-1 text-sm text-amber-100/70">
                Ask the conference operator to enable at least one language.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {availableListenerLanguages.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() =>
                    handleLanguageSelect(
                      lang.code as LanguageCode,
                    )
                  }
                  className="group p-4 sm:p-6 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-violet-500/40 transition-all duration-300 text-left active:scale-[0.97]"
                >
                  <span className="text-3xl sm:text-4xl block mb-2 sm:mb-3">
                    {lang.flag}
                  </span>
                  <p className="font-display text-base sm:text-lg font-semibold">
                    {lang.name}
                  </p>
                  <p className="text-xs sm:text-sm text-white/50">
                    {lang.nativeName}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const currentLang = LANGUAGE_MAP[selectedLang];

  // Session ended (after connected)
  if (sessionEnded) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#0f0c29] via-[#302b63] to-[#24243e] text-white flex items-center justify-center">
        <div className="text-center px-6">
          <div className="w-20 h-20 rounded-full bg-white/10 flex items-center justify-center mx-auto mb-6">
            <AlertCircle className="w-10 h-10 text-white/60" />
          </div>
          <h2 className="font-display text-2xl font-bold mb-3">Session Ended</h2>
          <p className="text-white/60 mb-6">The translation session has been concluded by the presenter.</p>
          <button
            onClick={handleDisconnect}
            className="px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 font-semibold"
          >
            Choose Another Language
          </button>
        </div>
      </div>
    );
  }

  // Translation view
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0f0c29] via-[#302b63] to-[#24243e] text-white flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-50 backdrop-blur-md bg-white/5 border-b border-white/10">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-3">
            <button onClick={handleDisconnect} className="p-2 rounded-lg hover:bg-white/10 transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-2xl">{currentLang?.flag}</span>
              <div>
                <span className="font-medium text-sm sm:text-base">{currentLang?.name}</span>
                {sessionInfo?.name && (
                  <p className="text-[11px] sm:text-xs text-white/40 leading-tight">{sessionInfo.name}</p>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            {connected && (
              <span className="flex items-center gap-1.5 text-xs text-green-400">
                <Radio className="w-3 h-3 animate-pulse" /> <span className="hidden sm:inline">Live</span>
              </span>
            )}
            {isReconnecting && (
              <span className="flex items-center gap-1.5 text-xs text-amber-400">
                <RefreshCw className="w-3 h-3 animate-spin" /> <span className="hidden sm:inline">Reconnecting...</span>
              </span>
            )}
            {isSpeaking && (
              <span className="flex items-center gap-1 text-xs text-violet-400">
                <Volume2 className="w-3 h-3 animate-pulse" />
              </span>
            )}
            <button
              onClick={handleToggleAudio}
              className={`p-2 rounded-lg transition-colors ${audioEnabled ? 'bg-violet-500/20 text-violet-400' : 'bg-white/10 text-white/50'}`}
            >
              {audioEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-6">
        <div className="max-w-[800px] mx-auto">
          {isConnecting && (
            <div className="flex items-center justify-center gap-3 py-16 text-white/50">
              <Loader2 className="w-5 h-5 animate-spin" />
              Connecting to session...
            </div>
          )}

          {connectionError && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 mb-4">
              <div className="flex items-center gap-3 flex-1">
                <WifiOff className="w-5 h-5 flex-shrink-0" />
                <p className="text-sm">{connectionError}</p>
              </div>
              <button
                onClick={handleManualReconnect}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 text-sm font-medium transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4" />
                Reconnect
              </button>
            </div>
          )}

          {connected && (messages?.length ?? 0) === 0 && (
            <div className="flex flex-col items-center justify-center py-16 text-white/40">
              <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4">
                <Headphones className="w-8 h-8" />
              </div>
              <p className="font-medium">Waiting for translation...</p>
              <p className="text-sm mt-1 text-center px-4">Translations will appear here when the presenter speaks.</p>
            </div>
          )}

          <div className="space-y-3">
            {(messages ?? []).map((msg: TranslationMessage, i: number) => (
              <div
                key={i}
                className="p-4 sm:p-5 rounded-2xl bg-white/5 border border-white/10 animate-in fade-in slide-in-from-bottom-2 duration-300"
              >
                <p className="text-base sm:text-lg leading-relaxed">{msg?.text ?? ''}</p>
                {msg?.originalText && selectedLang !== 'en' && (
                  <p className="text-xs sm:text-sm text-white/30 mt-2 border-t border-white/5 pt-2">
                    Original: {msg.originalText}
                  </p>
                )}
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        </div>
      </div>

      {/* Audio indicator */}
      {audioEnabled && (messages?.length ?? 0) > 0 && (
        <div className="sticky bottom-0 px-4 sm:px-6 py-3 bg-gradient-to-t from-[#24243e] to-transparent">
          <div className="max-w-[800px] mx-auto flex items-center gap-2 text-violet-400 text-sm">
            <Volume2 className="w-4 h-4" />
            {isSpeaking ? 'Speaking...' : 'AI voice enabled'}
          </div>
        </div>
      )}
    </div>
  );
}