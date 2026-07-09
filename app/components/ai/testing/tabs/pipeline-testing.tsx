"use client";

import { useState } from "react";

import {
  runPipeline,
} from "@/app/runtime/pipeline";

import {
  LANGUAGES,
  RuntimeLanguage,
} from "@/app/runtime/language-registry";

import { Button } from "@/components/ui/button";

export default function PipelineTesting() {

  const [audio, setAudio] =
    useState<File | null>(null);

  const [running, setRunning] =
    useState(false);

  const [sourceLanguage, setSourceLanguage] =
    useState("auto");

  const [targetLanguages, setTargetLanguages] =
    useState<string[]>([
      "en",
      "es",
      "fr",
      "de",
      "it",
    ]);

  async function handleRunPipeline() {

    if (!audio) {

      alert("Please select an audio file.");

      return;

    }

    try {

      setRunning(true);

      const result = await runPipeline({

        audio,

        sourceLanguage,

        targetLanguages,

      });

      console.log("Pipeline Result");

      console.log(result);

      alert(
        "Pipeline completed successfully.\n\n" +
        "Check the browser console for the Runtime result."
      );

    } catch (error) {

      console.error(error);

      alert("Pipeline execution failed.");

    } finally {

      setRunning(false);

    }

  }

  function toggleLanguage(code: string) {

    setTargetLanguages((previous) => {

      if (previous.includes(code)) {

        return previous.filter(
          (language) => language !== code
        );

      }

      return [
        ...previous,
        code,
      ];

    });

  }

  return (

    <div className="rounded-xl border bg-white p-10 shadow-sm">

      <h2 className="text-3xl font-bold">

        End-to-End Pipeline

      </h2>

      <p className="mt-3 text-muted-foreground">

        Validate the complete conference Runtime.

      </p>

      {/* Audio */}

      <div className="mt-10">

        <label className="mb-2 block text-sm font-medium">

          Audio File

        </label>

        <input

          type="file"

          accept="audio/*"

          onChange={(event) =>

            setAudio(

              event.target.files?.[0] ?? null

            )

          }

        />

      </div>

      {/* Source Language */}

      <div className="mt-8">

        <label className="mb-2 block text-sm font-medium">

          Source Language

        </label>

        <select

          value={sourceLanguage}

          onChange={(event) =>

            setSourceLanguage(

              event.target.value

            )

          }

          className="rounded-lg border px-3 py-2"

        >

          <option value="auto">

            Auto Detect

          </option>

          {LANGUAGES.map(

            (language: RuntimeLanguage) => (

              <option

                key={language.code}

                value={language.code}

              >

                {language.name}

              </option>

            )

          )}

        </select>

      </div>

      {/* Target Languages */}

      <div className="mt-8">

        <label className="mb-3 block text-sm font-medium">

          Target Languages

        </label>

        <div className="grid grid-cols-2 gap-3">

          {LANGUAGES.map(

            (language: RuntimeLanguage) => (

              <label

                key={language.code}

                className="flex items-center gap-2"

              >

                <input

                  type="checkbox"

                  checked={

                    targetLanguages.includes(

                      language.code

                    )

                  }

                  onChange={() =>

                    toggleLanguage(

                      language.code

                    )

                  }

                />

                {language.name}

              </label>

            )

          )}

        </div>

      </div>

      {/* Button */}

      <div className="mt-10">

        <Button

          onClick={handleRunPipeline}

          disabled={

            !audio ||

            running ||

            targetLanguages.length === 0

          }

        >

          {running

            ? "Running Pipeline..."

            : "Run Pipeline"}

        </Button>

      </div>

    </div>

  );

}