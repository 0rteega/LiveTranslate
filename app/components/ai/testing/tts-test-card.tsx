"use client";

import { useState } from "react";

import {
  speak,
} from "@/lib/tts-service";

import {
  LANGUAGES,
} from "@/app/runtime/language-registry";

import {
  getTTSConfiguration,
} from "@/app/runtime/tts-runtime";

export default function TTSTestCard() {

  const [language, setLanguage] =
    useState("en");

  const [text, setText] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [audioUrl, setAudioUrl] =
    useState("");

  const [processingTime, setProcessingTime] =
    useState<number | null>(null);

  async function handleSpeak() {

    if (!text.trim()) {
      return;
    }

    setLoading(true);

    try {

      const runtime =
        getTTSConfiguration(language);

      const response =
        await speak({

          text,

          language,

          provider: runtime.provider,

          model: runtime.model,

          voice: runtime.voice,

        });

      setAudioUrl(
        response.data.audio_url
      );

      setProcessingTime(
        response.data.processing_ms
      );

    } catch (error) {

      console.error(error);

      alert("Speech synthesis failed.");

    } finally {

      setLoading(false);

    }

  }

  return (

    <div className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">

      <div className="mb-6">

        <h2 className="text-xl font-semibold">

          Text-to-Speech Testing

        </h2>

        <p className="mt-2 text-muted-foreground">

          Test the Runtime + TTS Service using Kokoro.

        </p>

      </div>

      {/* Language */}

      <div className="mb-6">

        <label className="mb-2 block text-sm font-medium">

          Language

        </label>

        <select

          value={language}

          onChange={(e) =>
            setLanguage(e.target.value)
          }

          className="w-full rounded-lg border px-3 py-2"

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

      {/* Text */}

      <div className="mb-8">

        <label className="mb-2 block text-sm font-medium">

          Text

        </label>

        <textarea

          rows={5}

          value={text}

          onChange={(e) =>
            setText(e.target.value)
          }

          className="w-full rounded-lg border p-3"

          placeholder="Type something to synthesize..."

        />

      </div>

      {/* Button */}

      <button

        onClick={handleSpeak}

        disabled={loading}

        className="rounded-lg bg-teal-800 px-6 py-3 font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"

      >

        {loading

          ? "Generating..."

          : "Speak"}

      </button>

      {/* Result */}

      {audioUrl && (

        <div className="mt-10 space-y-6">

          <div>

            <div className="mb-2 text-sm font-medium">

              Processing Time

            </div>

            <div className="text-2xl font-bold text-teal-300">

              {processingTime} ms

            </div>

          </div>

          <div>

            <div className="mb-2 text-sm font-medium">

              Generated Audio

            </div>

            <audio

              controls

              className="w-full"

              src={audioUrl}

            />

          </div>

        </div>

      )}

    </div>

  );

}