"use client";

import { useState } from "react";

import {
  translate,
} from "@/lib/translation-service";

const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "es", name: "Spanish" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "it", name: "Italian" },
  { code: "nl", name: "Dutch" },
  { code: "pt-BR", name: "Portuguese (Brazil)" },
  { code: "pt-PT", name: "Portuguese (Portugal)" },
];

export default function TranslationTestCard() {

  const [text, setText] =
    useState("");

  const [sourceLanguage, setSourceLanguage] =
    useState("en");

  const [selectedLanguages, setSelectedLanguages] =
    useState<string[]>([
      "es",
      "fr",
      "de",
    ]);

  const [loading, setLoading] =
    useState(false);

  const [translations, setTranslations] =
    useState<Record<string, string>>({});

  const [processingTime, setProcessingTime] =
    useState<number | null>(null);

  function toggleLanguage(code: string) {

    setSelectedLanguages((current) =>
      current.includes(code)
        ? current.filter(
            (item) => item !== code
          )
        : [...current, code]
    );

  }

  async function handleTranslate() {

    if (!text.trim()) {
      return;
    }

    setLoading(true);

    setTranslations({});
    setProcessingTime(null);

    try {

      const response = await translate({

        text,

        source_language: sourceLanguage,

        target_languages:
          selectedLanguages.map((code) => ({

            code,

            name:
              LANGUAGES.find(
                (language) =>
                  language.code === code
              )?.name ?? code,

          })),

      });

      setTranslations(
        response.data.translations
      );

      setProcessingTime(
        response.data.processing_ms
      );

    } catch (error) {

      console.error(error);

      alert("Translation failed.");

    } finally {

      setLoading(false);

    }

  }

  return (

    <div className="rounded-xl border bg-white p-6 shadow-sm">

      <div className="mb-6">

        <h2 className="text-2xl font-semibold">
          Translation Testing
        </h2>

        <p className="mt-2 text-muted-foreground">
          Test the Translation Service using Ollama.
        </p>

      </div>

      {/* Original Text */}

      <div className="mb-6">

        <label className="mb-2 block text-sm font-medium">
          Original Text
        </label>

        <textarea
          rows={4}
          value={text}
          onChange={(e) =>
            setText(e.target.value)
          }
          className="w-full rounded-lg border p-3"
          placeholder="Type a sentence to translate..."
        />

      </div>

      {/* Source Language */}

      <div className="mb-6">

        <label className="mb-2 block text-sm font-medium">
          Source Language
        </label>

        <select
          value={sourceLanguage}
          onChange={(e) =>
            setSourceLanguage(
              e.target.value
            )
          }
          className="rounded-lg border px-3 py-2"
        >

          {LANGUAGES.map((language) => (

            <option
              key={language.code}
              value={language.code}
            >
              {language.name}
            </option>

          ))}

        </select>

      </div>

      {/* Target Languages */}

      <div className="mb-8">

        <label className="mb-3 block text-sm font-medium">
          Target Languages
        </label>

        <div className="grid grid-cols-2 gap-3">

          {LANGUAGES
            .filter(
              (language) =>
                language.code !==
                sourceLanguage
            )
            .map((language) => (

              <label
                key={language.code}
                className="flex items-center gap-2 rounded-lg border p-3 hover:bg-slate-50"
              >

                <input
                  type="checkbox"
                  checked={selectedLanguages.includes(
                    language.code
                  )}
                  onChange={() =>
                    toggleLanguage(
                      language.code
                    )
                  }
                />

                <span>
                  {language.name}
                </span>

              </label>

            ))}

        </div>

      </div>

      {/* Button */}

      <button
        onClick={handleTranslate}
        disabled={loading}
        className="rounded-lg bg-violet-600 px-6 py-3 font-medium text-white transition hover:bg-violet-700 disabled:opacity-50"
      >

        {loading
          ? "Translating..."
          : "Translate"}

      </button>

      {/* Results */}

      {Object.keys(translations).length > 0 && (

        <div className="mt-10">

          <h3 className="mb-4 text-xl font-semibold">
            Translation Results
          </h3>

          {processingTime !== null && (

            <div className="mb-6 rounded-lg border bg-slate-50 p-4">

              <div className="text-sm font-medium">
                Processing Time
              </div>

              <div className="mt-1 text-2xl font-bold text-violet-700">
                {processingTime} ms
              </div>

            </div>

          )}

          <div className="space-y-4">

            {Object.entries(
              translations
            ).map(
              ([code, translation]) => {

                const language =
                  LANGUAGES.find(
                    (item) =>
                      item.code === code
                  );

                return (

                  <div
                    key={code}
                    className="rounded-lg border bg-slate-50 p-4"
                  >

                    <div className="mb-2 font-semibold text-violet-700">

                      {language?.name ??
                        code}

                    </div>

                    <div className="text-slate-700">

                      {translation}

                    </div>

                  </div>

                );

              }
            )}

          </div>

        </div>

      )}

    </div>

  );

}