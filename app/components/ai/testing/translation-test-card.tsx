"use client";

import {
  useState,
} from "react";

import {
  translate,
} from "@/lib/translation-service";

import {
  LANGUAGES,
  getLanguageName,
} from "@/app/runtime/language-registry";


export default function TranslationTestCard() {
  const [
    text,
    setText,
  ] =
    useState("");

  const [
    sourceLanguage,
    setSourceLanguage,
  ] =
    useState("en");

  const [
    selectedLanguages,
    setSelectedLanguages,
  ] =
    useState<string[]>([
      "es",
      "fr",
      "de",
    ]);

  const [
    loading,
    setLoading,
  ] =
    useState(false);

  const [
    translations,
    setTranslations,
  ] =
    useState<
      Record<string, string>
    >({});


  function toggleLanguage(
    code: string,
  ) {
    setSelectedLanguages(
      (current) =>
        current.includes(
          code,
        )
          ? current.filter(
              (item) =>
                item !== code,
            )
          : [
              ...current,
              code,
            ],
    );
  }


  async function handleTranslate() {
    if (
      !text.trim()
    ) {
      return;
    }

    setLoading(
      true,
    );

    try {
      const response =
        await translate({
          text,

          source_language:
            sourceLanguage,

          target_languages:
            selectedLanguages,
        });

      setTranslations(
        response.translations,
      );
    } catch (error) {
      console.error(
        error,
      );

      alert(
        "Translation failed.",
      );
    } finally {
      setLoading(
        false,
      );
    }
  }


  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">
      {/* Header */}

      <div className="mb-6">
        <h2 className="text-xl font-semibold">
          Translation Testing
        </h2>

        <p className="mt-2 text-muted-foreground">
          Test the active Translation Service provider.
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
          onChange={(
            event,
          ) =>
            setText(
              event.target.value,
            )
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
          value={
            sourceLanguage
          }
          onChange={(
            event,
          ) =>
            setSourceLanguage(
              event.target.value,
            )
          }
          className="rounded-lg border px-3 py-2"
        >
          {LANGUAGES.map(
            (language) => (
              <option
                key={
                  language.code
                }
                value={
                  language.code
                }
              >
                {language.name}
              </option>
            ),
          )}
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
                sourceLanguage,
            )
            .map(
              (language) => (
                <label
                  key={
                    language.code
                  }
                  className="flex items-center gap-2 rounded-lg border p-3 hover:bg-white/5"
                >
                  <input
                    type="checkbox"
                    checked={selectedLanguages.includes(
                      language.code,
                    )}
                    onChange={() =>
                      toggleLanguage(
                        language.code,
                      )
                    }
                  />

                  <span>
                    {
                      language.name
                    }
                  </span>
                </label>
              ),
            )}
        </div>
      </div>

      {/* Translate Button */}

      <button
        onClick={
          handleTranslate
        }
        disabled={
          loading
        }
        className="rounded-lg bg-teal-800 px-6 py-3 font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"
      >
        {loading
          ? "Translating..."
          : "Translate"}
      </button>

      {/* Results */}

      {Object.keys(
        translations,
      ).length > 0 && (
        <div className="mt-10">
          <h3 className="mb-4 text-xl font-semibold">
            Translation Results
          </h3>

          <div className="space-y-4">
            {Object.entries(
              translations,
            ).map(
              (
                [
                  code,
                  translation,
                ],
              ) => (
                <div
                  key={
                    code
                  }
                  className="rounded-lg border bg-white/5 p-4"
                >
                  <div className="mb-2 font-semibold text-teal-300">
                    {getLanguageName(
                      code,
                    )}
                  </div>

                  <div className="text-white/70">
                    {
                      translation
                    }
                  </div>
                </div>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
}