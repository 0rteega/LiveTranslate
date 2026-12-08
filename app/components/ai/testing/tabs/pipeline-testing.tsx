"use client";

import { useMemo, useState } from "react";

import {
  LANGUAGES,
} from "@/app/runtime/language-registry";

import {
  runPipeline,
  PipelineResult,
} from "@/app/runtime/pipeline";

export default function PipelineTesting() {

  const [audio, setAudio] =
    useState<File | null>(null);

  const [sourceLanguage, setSourceLanguage] =
    useState("auto");

  const [selectedLanguages, setSelectedLanguages] =
    useState<string[]>(["en"]);

  const [running, setRunning] =
    useState(false);

  const [error, setError] =
    useState("");

  const [result, setResult] =
    useState<PipelineResult | null>(null);

  const targetLanguages =
    useMemo(
      () =>
        LANGUAGES.filter(
          language =>
            language.code !== sourceLanguage
        ),
      [sourceLanguage]
    );

  function toggleLanguage(code: string) {

    setSelectedLanguages(current => {

      if (current.includes(code)) {

        return current.filter(
          value => value !== code
        );

      }

      return [...current, code];

    });

  }

  async function executePipeline() {

    if (!audio) {

      setError(
        "Please select an audio file."
      );

      return;

    }

    if (selectedLanguages.length === 0) {

      setError(
        "Select at least one target language."
      );

      return;

    }

    setRunning(true);

    setError("");

    setResult(null);

    try {

      const pipeline =
        await runPipeline({

          audio,

          sourceLanguage,

          targetLanguages:
            selectedLanguages,

        });

      setResult(pipeline);

    }

    catch (err) {

      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : "Pipeline execution failed."
      );

    }

    finally {

      setRunning(false);

    }

  }

  return (

    <div className="space-y-8">

      <div className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">

        <h2 className="text-xl font-semibold">

          End-to-End Pipeline

        </h2>

        <p className="mt-2 text-muted-foreground">

          Executes the complete Runtime pipeline:

          Speech → Translation → TTS

        </p>

      </div>

      <div className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6 space-y-6">

        <div>

          <label className="font-medium">

            Audio File

          </label>

          <input

            className="mt-2 block w-full"

            type="file"

            accept="audio/*"

            onChange={(event) => {

              const file =
                event.target.files?.[0];

              if (file) {

                setAudio(file);

              }

            }}

          />

        </div>

        <div>

          <label className="font-medium">

            Source Language

          </label>

          <select

            className="mt-2 w-full rounded border p-2"

            value={sourceLanguage}

            onChange={(event) =>
              setSourceLanguage(
                event.target.value
              )
            }

          >

            <option value="auto">

              Auto Detect

            </option>

            {LANGUAGES.map(language => (

              <option
                key={language.code}
                value={language.code}
              >

                {language.name}

              </option>

            ))}

          </select>

        </div>

        <div>

          <label className="font-medium">

            Target Languages

          </label>

          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">

            {targetLanguages.map(language => (

              <label

                key={language.code}

                className="flex items-center gap-2"

              >

                <input

                  type="checkbox"

                  checked={selectedLanguages.includes(
                    language.code
                  )}

                  onChange={() =>
                    toggleLanguage(language.code)
                  }

                />

                {language.name}

              </label>

            ))}

          </div>

        </div>

        <button

          onClick={executePipeline}

          disabled={running}

          className="rounded-lg bg-teal-800 px-6 py-3 font-medium text-white disabled:opacity-50"

        >

          {running
            ? "Running Pipeline..."
            : "Run Pipeline"}

        </button>

        {error && (

          <div className="rounded border border-red-500/20 bg-red-500/10 p-4 text-red-400">

            {error}

          </div>

        )}

      </div>
            {result && (

        <div className="space-y-8">

          {/* ------------------------------------------------ */}
          {/* Transcript                                        */}
          {/* ------------------------------------------------ */}

          <div className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">

            <h3 className="text-xl font-semibold">

              Transcript

            </h3>

            <div className="mt-4">

              <p className="text-sm text-muted-foreground">

                Detected Language

              </p>

              <p className="font-semibold">

                {result.detectedLanguage}

              </p>

            </div>

            <div className="mt-6 rounded-lg bg-muted p-4">

              {result.transcript}

            </div>

          </div>

          {/* ------------------------------------------------ */}
          {/* Translations                                     */}
          {/* ------------------------------------------------ */}

          <div className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">

            <h3 className="text-xl font-semibold">

              Translations

            </h3>

            <div className="mt-6 space-y-4">

              {Object.entries(result.translations).map(

                ([language, translation]) => (

                  <div

                    key={language}

                    className="rounded-lg border p-4"

                  >

                    <h4 className="font-semibold">

                      {language.toUpperCase()}

                    </h4>

                    <p className="mt-3">

                      {translation}

                    </p>

                  </div>

                )

              )}

            </div>

          </div>

          {/* ------------------------------------------------ */}
          {/* Pipeline Benchmark                               */}
          {/* ------------------------------------------------ */}

          <div className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">

            <h3 className="text-xl font-semibold">

              Pipeline Benchmark

            </h3>

            <div className="mt-6 grid gap-4 md:grid-cols-2">

              <div className="rounded-lg border p-4">

                <div className="text-sm text-muted-foreground">

                  Speech

                </div>

                <div className="mt-2 text-xl font-semibold">

                  {result.benchmark.speechMs} ms

                </div>

              </div>

              <div className="rounded-lg border p-4">

                <div className="text-sm text-muted-foreground">

                  Translation

                </div>

                <div className="mt-2 text-xl font-semibold">

                  {result.benchmark.translationMs} ms

                </div>

              </div>

              <div className="rounded-lg border p-4 md:col-span-2">

                <div className="text-sm text-muted-foreground">

                  Total Pipeline

                </div>

                <div className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">

                  {result.benchmark.totalMs} ms

                </div>

              </div>

            </div>

          </div>

          {/* ------------------------------------------------ */}
          {/* TTS Benchmark                                    */}
          {/* ------------------------------------------------ */}

          <div className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">

            <h3 className="text-xl font-semibold">

              TTS Benchmark

            </h3>

            <div className="mt-6 space-y-4">

              {result.benchmark.tts.map((tts) => (

                <div

                  key={tts.language}

                  className="rounded-lg border p-4"

                >

                  <div className="flex items-center justify-between">

                    <div>

                      <div className="text-lg font-semibold">

                        {tts.language.toUpperCase()}

                      </div>

                      <div className="text-sm text-muted-foreground">

                        {tts.provider}

                        {" • "}

                        {tts.model}

                        {" • "}

                        {tts.voice}

                      </div>

                    </div>

                    <div className="text-2xl font-bold">

                      {tts.processingMs} ms

                    </div>

                  </div>

                </div>

              ))}

            </div>

          </div>

          {/* ------------------------------------------------ */}
          {/* Generated Audio                                 */}
          {/* ------------------------------------------------ */}

          <div className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">

            <h3 className="text-xl font-semibold">

              Generated Audio

            </h3>

            <div className="mt-6 space-y-6">

              {Object.entries(result.audio).map(

                ([language, audio]) => (

                  <div key={language}>

                    <div className="mb-2 font-semibold">

                      {language.toUpperCase()}

                    </div>

                    <audio

                      controls

                      className="w-full"

                      src={audio.audio_url}

                    />

                  </div>

                )

              )}

            </div>

          </div>

        </div>

      )}

    </div>

  );

}