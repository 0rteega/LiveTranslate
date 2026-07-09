"use client";

import { useEffect, useRef, useState } from "react";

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

export default function LiveMicrophoneCard() {

  const recorderRef =
    useRef<MediaRecorder | null>(null);

  const transcriptRef =
    useRef<HTMLDivElement | null>(null);

  const [recording, setRecording] =
    useState(false);

  const [transcript, setTranscript] =
    useState("");

  const [language, setLanguage] =
    useState("en");

  useEffect(() => {

    if (transcriptRef.current) {

      transcriptRef.current.scrollTop =
        transcriptRef.current.scrollHeight;

    }

  }, [transcript]);

  async function startRecording() {

    try {

      setTranscript("");

      const stream =
        await navigator.mediaDevices.getUserMedia({

          audio: true,

        });

      const recorder =
        new MediaRecorder(stream);

      recorderRef.current =
        recorder;

      recorder.ondataavailable =
        async (event) => {

          if (event.data.size === 0) {
            return;
          }

          const file =
            new File(

              [event.data],

              "microphone.webm",

              {
                type: event.data.type,
              }

            );

          try {

            const response =
              await transcribeAudio({

                file,

                language,

              });

            if (
              response.data.transcript
            ) {

              setTranscript(
                (previous) =>

                  previous

                    ? previous +
                        " " +
                        response.data.transcript

                    : response.data.transcript

              );

            }

          } catch (error) {

            console.error(error);

          }

        };

      recorder.start(5000);

      setRecording(true);

    } catch (error) {

      console.error(error);

      alert(
        "Unable to access microphone."
      );

    }

  }

  function stopRecording() {

    recorderRef.current?.stop();

    recorderRef.current?.stream

      .getTracks()

      .forEach((track) =>

        track.stop()

      );

    setRecording(false);

  }

  return (

    <Card className="mt-8">

      <CardHeader>

        <CardTitle>

          Live Microphone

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
              setLanguage(
                e.target.value
              )
            }

            className="w-full rounded-lg border px-3 py-2"

          >

            {LANGUAGES.map(
              (language) => (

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

        {/* Recording Controls */}

        <div className="flex items-center justify-between">

          <div className="flex items-center gap-3">

            <div

              className={`h-3 w-3 rounded-full ${

                recording

                  ? "animate-pulse bg-green-500"

                  : "bg-gray-400"

              }`}

            />

            <span className="font-medium">

              {recording

                ? "Recording..."

                : "Idle"}

            </span>

          </div>

          {!recording ? (

            <Button
              onClick={
                startRecording
              }
            >

              Start Recording

            </Button>

          ) : (

            <Button

              variant="destructive"

              onClick={
                stopRecording
              }

            >

              Stop Recording

            </Button>

          )}

        </div>

        {/* Transcript */}

        <div>

          <h3 className="mb-2 font-semibold">

            Live Transcript

          </h3>

          <div

            ref={transcriptRef}

            className="h-80 overflow-y-auto whitespace-pre-wrap rounded-lg border bg-muted/20 p-4"

          >

            {transcript ||

              "Waiting for speech..."}

          </div>

        </div>

      </CardContent>

    </Card>

  );

}