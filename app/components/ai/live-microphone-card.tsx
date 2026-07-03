"use client";

import { useEffect, useRef, useState } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

import { transcribeAudio } from "@/lib/speech-service";

export default function LiveMicrophoneCard() {
  const recorderRef = useRef<MediaRecorder | null>(null);
  const transcriptRef = useRef<HTMLDivElement | null>(null);

  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");

  useEffect(() => {
    if (transcriptRef.current) {
      transcriptRef.current.scrollTop =
        transcriptRef.current.scrollHeight;
    }
  }, [transcript]);

  async function startRecording() {
    try {
      // Clear previous session
      setTranscript("");

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });

      const recorder = new MediaRecorder(stream);

      recorderRef.current = recorder;

      recorder.ondataavailable = async (event) => {
        if (event.data.size === 0) return;

        const file = new File(
          [event.data],
          "microphone.webm",
          {
            type: event.data.type,
          }
        );

        try {
          const response = await transcribeAudio(file);

          if (response.data.transcript) {
            setTranscript((previous) =>
              previous
                ? previous + " " + response.data.transcript
                : response.data.transcript
            );
          }
        } catch (err) {
          console.error(err);
        }
      };

      recorder.start(5000);

      setRecording(true);
    } catch (err) {
      console.error(err);
      alert("Unable to access microphone.");
    }
  }

  function stopRecording() {
    recorderRef.current?.stop();

    recorderRef.current?.stream
      .getTracks()
      .forEach((track) => track.stop());

    setRecording(false);
  }

  return (
    <Card className="mt-8">
      <CardHeader>
        <CardTitle>Live Microphone</CardTitle>
      </CardHeader>

      <CardContent className="space-y-6">

        <div className="flex items-center justify-between">

          <div className="flex items-center gap-3">

            <div
              className={`h-3 w-3 rounded-full ${
                recording
                  ? "bg-green-500 animate-pulse"
                  : "bg-gray-400"
              }`}
            />

            <span className="font-medium">
              {recording ? "Recording..." : "Idle"}
            </span>

          </div>

          {!recording ? (
            <Button onClick={startRecording}>
              Start Recording
            </Button>
          ) : (
            <Button
              variant="destructive"
              onClick={stopRecording}
            >
              Stop Recording
            </Button>
          )}

        </div>

        <div>

          <h3 className="font-semibold mb-2">
            Live Transcript
          </h3>

          <div
            ref={transcriptRef}
            className="rounded-lg border p-4 h-80 overflow-y-auto whitespace-pre-wrap bg-muted/20"
          >
            {transcript || "Waiting for speech..."}
          </div>

        </div>

      </CardContent>
    </Card>
  );
}