'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Menu, MessageSquare, Type, X } from 'lucide-react';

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

export function TranscriptReader({
  messages,
  sourceLanguage,
  translationLanguage,
}: {
  messages: TranscriptMessage[];
  sourceLanguage: string;
  translationLanguage: string;
}) {
  const [toolbarOpen, setToolbarOpen] = useState(false);
  const [showTranslations, setShowTranslations] = useState(true);
  const [textSize, setTextSize] = useState(0);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const scrollAnchor = useRef<{ element: Element; top: number } | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? 'null');
      if (typeof saved?.showTranslations === 'boolean') {
        setShowTranslations(saved.showTranslations);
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
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ showTranslations, textSize }));
    } catch {
      // Preferences are optional in private or storage-restricted browsers.
    }
  }, [preferencesLoaded, showTranslations, textSize]);

  // Keep the first visible passage in place when the transcript reflows.
  const rememberPosition = () => {
    const headerBottom = controlsRef.current?.getBoundingClientRect().bottom ?? 0;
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
  }, [toolbarOpen, showTranslations, textSize]);

  const closeToolbar = () => {
    rememberPosition();
    setToolbarOpen(false);
    toggleRef.current?.focus({ preventScroll: true });
  };

  return (
    <section
      aria-label="Session transcript"
      onKeyDown={(event) => {
        if (toolbarOpen && event.key === 'Escape') { event.preventDefault(); closeToolbar(); }
      }}
    >
      <div ref={controlsRef} className="sticky top-[65px] z-20 mb-3 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#242043] px-3 py-2">
        <h2 className="text-sm font-medium text-white/70">Transcript</h2>
        <button
          ref={toggleRef}
          type="button"
          aria-label={toolbarOpen ? 'Close reading toolbar' : 'Open reading toolbar'}
          aria-expanded={toolbarOpen}
          aria-controls="transcript-reading-toolbar"
          title={toolbarOpen ? 'Close reading toolbar' : 'Open reading toolbar'}
          onClick={() => { rememberPosition(); setToolbarOpen((open) => !open); }}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
        >
          {toolbarOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      <div className="flex items-start gap-3">
        <div ref={transcriptRef} className="min-w-0 flex-1 space-y-3 [overflow-anchor:none]">
          {messages.map((message, index) => {
            const original = message.originalText?.trim();
            const hasTranslation = Boolean(original) && sourceLanguage !== translationLanguage;
            return (
              <article key={index} className="break-words rounded-2xl border border-white/10 bg-white/5 p-4 sm:p-5">
                <p className={`${TEXT_SIZES[textSize].className} font-semibold leading-relaxed whitespace-pre-wrap`}>
                  {original || message.text}
                </p>
                {hasTranslation && showTranslations && (
                  <p className={`${TEXT_SIZES[textSize].className} mt-2 border-t border-white/10 pt-2 leading-relaxed whitespace-pre-wrap text-white/70`}>
                    {message.text}
                  </p>
                )}
              </article>
            );
          })}
        </div>

        {toolbarOpen && (
          <div
            id="transcript-reading-toolbar"
            role="group"
            aria-label="Reading controls"
            className="sticky top-[145px] flex w-14 shrink-0 flex-col items-center gap-2 rounded-2xl border border-white/10 bg-[#242043] p-1"
          >
            <button
              type="button"
              aria-label="Show translations"
              aria-pressed={showTranslations}
              title={showTranslations ? 'Hide translations' : 'Show translations'}
              onClick={() => { rememberPosition(); setShowTranslations((visible) => !visible); }}
              className={`flex h-11 w-11 items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${showTranslations ? 'bg-violet-500/30 text-violet-200' : 'text-white/60 hover:bg-white/10'}`}
            >
              <MessageSquare className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={`Text size: ${TEXT_SIZES[textSize].name}. Change to ${TEXT_SIZES[(textSize + 1) % TEXT_SIZES.length].name.toLowerCase()}`}
              title={`Text size: ${TEXT_SIZES[textSize].name}. Click to cycle sizes`}
              onClick={() => { rememberPosition(); setTextSize((size) => (size + 1) % TEXT_SIZES.length); }}
              className="flex h-11 w-11 flex-col items-center justify-center rounded-xl text-white/80 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
            >
              <Type className="h-5 w-5" aria-hidden="true" />
              <span className="text-[10px] leading-3" aria-hidden="true">{textSize + 1}/3</span>
            </button>
            <span className="sr-only" role="status">Text size: {TEXT_SIZES[textSize].name}. Translations {showTranslations ? 'shown' : 'hidden'}.</span>
          </div>
        )}
      </div>
    </section>
  );
}
