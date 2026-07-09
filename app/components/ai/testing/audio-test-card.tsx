"use client";

import { useState } from "react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  Button,
} from "@/components/ui/button";

import {
  transcribeAudio,
} from "@/lib/speech-service";

import {
  LANGUAGES,
} from "@/app/runtime/language-registry";

export default function AudioTestCard() {

  const [file, setFile] =
    useState<File | null>(null);

  const [loading, setLoading] =
    useState(false);

  const [result, setResult] =
    useState<any>(null);

  const [language, setLanguage] =
    useState("en");

  async function handleTranscribe() {

    if (!file) {
      return;
    }

    setLoading(true);

    try {

      const response =
        await transcribeAudio({

          file,

          language,

        });

      setResult(
        response.data
      );

    } catch (error) {

      console.error(error);

      alert(
        "Unable to transcribe audio."
      );

    } finally {

      setLoading(false);

    }

  }

  return (

    <Card className="mt-8">

      <CardHeader>

        <CardTitle>

          Audio Test

        </CardTitle>

      </CardHeader>

      <CardContent className="space-y-6">

        {/* Source Language */}

        <div>

          <label className="mb-2 block text-sm font-medium">

            Source Language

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

        {/* Audio File */}

        <div>

          <label className="mb-2 block text-sm font-medium">

            Audio File

          </label>

          <input

            type="file"

            accept="audio/*"

            onChange={(e) =>

              setFile(

                e.target.files?.[0] ?? null

              )

            }

          />

        </div>

        {/* Button */}

        <Button

          onClick={handleTranscribe}

          disabled={!file || loading}

        >

          {loading

            ? "Transcribing..."

            : "Transcribe Audio"}

        </Button>

        {/* Result */}

        {result && (

          <div className="space-y-5">

            <div>

              <h3 className="font-semibold">

                Transcript

              </h3>

              <div className="mt-2 rounded-lg border p-4 whitespace-pre-wrap">

                {result.transcript || "(empty)"}

              </div>

            </div>

            <div className="grid grid-cols-2 gap-4">

              <div>

                <strong>

                  Detected Language

                </strong>

                <div>

                  {result.language}

                </div>

              </div>

              <div>

                <strong>

                  Confidence

                </strong>

                <div>

                  {(result.language_probability * 100).toFixed(1)}%

                </div>

              </div>

              <div>

                <strong>

                  Processing

                </strong>

                <div>

                  {result.processing_ms} ms

                </div>

              </div>

              <div>

                <strong>

                  Total

                </strong>

                <div>

                  {result.total_ms} ms

                </div>

              </div>

            </div>

          </div>

        )}

      </CardContent>

    </Card>

  );

}