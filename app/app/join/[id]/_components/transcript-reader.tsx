'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MessageSquare, Type } from 'lucide-react';

const PREFERENCES_KEY = 'livetranslate:transcript-reading';
const TEXT_SIZES = [
  { name: 'Default', className: 'text-base sm:text-lg' },
  { name: 'Large', className: 'text-xl sm:text-2xl' },
  { name: 'Extra large', className: 'text-2xl sm:text-3xl' },
] as const;

interface TranscriptMessage {
  text: string;
  originalText?: string;
}

export function useTranscriptReading() {
  const [showOriginal, setShowOriginal] = useState(true);
  const [textSize, setTextSize] = useState(0);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const scrollAnchor = useRef<{ element: Element; top: number } | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? 'null');
      if (typeof saved?.showOriginal === 'boolean') {
        setShowOriginal(saved.showOriginal);
      }
      if (Number.isInteger(saved?.textSize) && saved.textSize >= 0 && saved.textSize < TEXT_SIZES.length) {
        setTextSize(saved.textSize);
      }
    } catch {
      // Reading controls still work when browser storage is unavailable.
    }
    setPreferencesLoaded(true);
  }, []);

  useEffect(() => {
    if (!preferencesLoaded) return;
    try {
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ showOriginal, textSize }));
    } catch {
      // Preferences are optional in private or storage-restricted browsers.
    }
  }, [preferencesLoaded, showOriginal, textSize]);

  // Keep the first visible passage in place when the transcript reflows.
  const rememberPosition = () => {
    const headerBottom = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
    const element = Array.from(transcriptRef.current?.children ?? []).find(
      (passage) => passage.getBoundingClientRect().bottom > headerBottom,
    );
    scrollAnchor.current = element ? { element, top: element.getBoundingClientRect().top } : null;
  };

  useLayoutEffect(() => {
    const anchor = scrollAnchor.current;
    if (anchor) {
      window.scrollBy({ top: anchor.element.getBoundingClientRect().top - anchor.top, behavior: 'instant' as ScrollBehavior });
      scrollAnchor.current = null;
    }
  }, [showOriginal, textSize]);

  return {
    showOriginal,
    textSize,
    transcriptRef,
    cycleTextSize: () => {
      rememberPosition();
      setTextSize((size) => (size + 1) % TEXT_SIZES.length);
    },
    toggleOriginal: () => {
      rememberPosition();
      setShowOriginal((visible) => !visible);
    },
  };
}

type ReadingSettings = ReturnType<typeof useTranscriptReading>;

export function TranscriptReadingControls({ reading }: { reading: ReadingSettings }) {
  const { textSize, showOriginal, cycleTextSize, toggleOriginal } = reading;

  return (
    <>
      <button
        type="button"
        aria-label={`Text size: ${TEXT_SIZES[textSize].name}. Change to ${TEXT_SIZES[(textSize + 1) % TEXT_SIZES.length].name.toLowerCase()}`}
        title={`Text size: ${TEXT_SIZES[textSize].name}. Click to cycle sizes`}
        onClick={cycleTextSize}
        className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg text-white/80 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
      >
        <Type className="h-5 w-5" aria-hidden="true" />
        <span className="text-[10px] leading-3" aria-hidden="true">{textSize + 1}/3</span>
      </button>
      <button
        type="button"
        aria-label="Show original text"
        aria-pressed={showOriginal}
        title={showOriginal ? 'Hide original text' : 'Show original text'}
        onClick={toggleOriginal}
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${showOriginal ? 'bg-violet-500/20 text-violet-400' : 'bg-white/10 text-white/50'}`}
      >
        <MessageSquare className="h-5 w-5" aria-hidden="true" />
      </button>
      <span className="sr-only" role="status">Text size: {TEXT_SIZES[textSize].name}. Original text {showOriginal ? 'shown' : 'hidden'}.</span>
    </>
  );
}

export function TranscriptReader({
  messages,
  sourceLanguage,
  translationLanguage,
  reading,
}: {
  messages: TranscriptMessage[];
  sourceLanguage: string;
  translationLanguage: string;
  reading: ReadingSettings;
}) {
  const { showOriginal, textSize, transcriptRef } = reading;

  return (
    <section aria-label="Session transcript">
      <div ref={transcriptRef} className="min-w-0 space-y-3 [overflow-anchor:none]">
        {messages.map((message, index) => {
          const original = message.originalText?.trim();
          const displayOriginal = showOriginal && Boolean(original) && sourceLanguage !== translationLanguage;
          return (
            <article key={index} className="break-words rounded-2xl border border-white/10 bg-white/5 p-4 sm:p-5">
              {displayOriginal && (
                <p className={`${TEXT_SIZES[textSize].className} font-semibold leading-relaxed whitespace-pre-wrap`}>
                  {original}
                </p>
              )}
              <p className={`${TEXT_SIZES[textSize].className} leading-relaxed whitespace-pre-wrap ${displayOriginal ? 'mt-2 border-t border-white/10 pt-2 text-white/70' : 'font-semibold'}`}>
                {message.text}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
