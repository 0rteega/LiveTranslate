'use client';
import { websocketFetch } from "@/lib/websocket/transport";

import { useState, useEffect, useRef, useCallback } from 'react';
import { Languages, Volume2, VolumeX, Radio, ArrowLeft, Headphones, AlertCircle, Loader2, WifiOff, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { SUPPORTED_LANGUAGES, LANGUAGE_MAP } from '@/lib/constants';
import type { LanguageCode } from '@/lib/constants';


import {
  useListenerRuntime,
} from "../../../api/listener/hooks/use-listener-runtime";



function getTranslationLanguage(code: string) {
  return (
    LANGUAGE_MAP[code]?.translationCode ??
    code
  );
}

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


export function JoinSession({ sessionId }: { sessionId: string }) {
  const [selectedLang, setSelectedLang] = useState<LanguageCode | null>(null);
  const [connected, setConnected] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [sessionInfo, setSessionInfo] = useState<{
    name: string;
    sourceLanguage: string;
    status: string;
    availableLanguages: LanguageCode[];
  } | null>(null);
  const [reconnectCount, setReconnectCount] = useState(0);
  const [isReconnecting, setIsReconnecting] = useState(false);


  const messagesEndRef = useRef<HTMLDivElement>(null);
  const audioEnabledRef = useRef(true);
  const wakeLockRef = useRef<any>(null);
  const silentAudioRef = useRef<HTMLAudioElement | null>(null);
  const selectedLangRef = useRef<LanguageCode | null>(null);
  const reconnectTimerRef = useRef<NodeJS.Timeout | null>(null);
  const maxReconnectAttempts = 5;
  const {
  snapshot,
  messages,
  sessionEnded,
  connect,
  disconnect,
  enableAudio,
  disableAudio,
  unlockAudio,
  clearMessages,
  clearSessionEnded,
} = useListenerRuntime();

  const audioEnabled = snapshot.audioEnabled;
  const isSpeaking = snapshot.playing;
  const hasSessionEnded =
    sessionEnded ||
    sessionInfo?.status === 'ended';

  // Keep refs in sync
  useEffect(() => { audioEnabledRef.current = audioEnabled; }, [audioEnabled]);
  useEffect(() => { selectedLangRef.current = selectedLang; }, [selectedLang]);

  // Fetch session info on mount
  useEffect(() => {
    const fetchSessionInfo = async () => {
      try {
        const res = await websocketFetch(`/api/sessions/${sessionId}`);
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
          }
        }
      } catch (e) {
        console.error('Failed to fetch session info:', e);
      }
    };
    fetchSessionInfo();
  }, [sessionId]);


  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages]);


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

  // --- Auto-reconnect logic ---








  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      releaseKeepAlive();
    };
  }, [releaseKeepAlive]);

  const handleLanguageSelect = (
    code: LanguageCode,
  ) => {
    void unlockAudio().then(
      (unlocked) => {
        if (!unlocked) {
          console.warn(
            "[Listener Audio] Persistent player unlock was rejected.",
          );
        }
      },
    );

    startSilentAudio();

    void acquireWakeLock();

    setSelectedLang(code);

    selectedLangRef.current = code;

    enableAudio();

    audioEnabledRef.current = true;

    connect({
      sessionId,

      languageCode: code,

      voiceEnabled: true,
    });
  };

  const handleDisconnect = () => {
    disconnect();
    disableAudio();
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    releaseKeepAlive();
    setConnected(false);
    setSelectedLang(null);
    selectedLangRef.current = null;
    clearMessages();
    clearSessionEnded();
    setConnectionError(null);
    setIsReconnecting(false);
    setReconnectCount(0);
  };

  const handleManualReconnect = () => {
    if (selectedLangRef.current) {
      setReconnectCount(0);
      setConnectionError(null);
      connect({
        sessionId,

        languageCode:
          selectedLangRef.current,

        voiceEnabled:
          audioEnabledRef.current,
      });
    }
  };

  const handleToggleAudio = () => {
    const language = selectedLangRef.current;

    if (audioEnabled) {
      disableAudio();

      audioEnabledRef.current = false;

      if (language) {
        connect({
          sessionId,

          languageCode:
            language,

          voiceEnabled: false,
        });
      }

      return;
    }

    void unlockAudio().then(
      (unlocked) => {
        if (!unlocked) {
          console.warn(
            "[Listener Audio] Persistent player unlock was rejected.",
          );
        }
      },
    );

    startSilentAudio();

    void acquireWakeLock();

    enableAudio();

    audioEnabledRef.current = true;

    if (language) {
      connect({
        sessionId,

        languageCode:
          language,

        voiceEnabled: true,
      });
    }
  };

  // --- Session ended (before language selection) ---
  if (hasSessionEnded && !selectedLang) {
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
  const speakerTranslationLanguage =
  getTranslationLanguage(
    sessionInfo?.sourceLanguage ?? ""
  );

  // Session ended (after connected)
  if (hasSessionEnded) {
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
                {msg?.originalText &&
                  speakerTranslationLanguage !==
                    getTranslationLanguage(msg.language ?? "") && (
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