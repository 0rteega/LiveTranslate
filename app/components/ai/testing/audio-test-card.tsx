"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { transcribeAudio } from "@/lib/speech-service";

export default function AudioTestCard() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  async function handleTranscribe() {
    if (!file) return;

    setLoading(true);

    try {
      const response = await transcribeAudio(file);

      setResult(response.data);
    } catch (error) {
      console.error(error);
      alert("Unable to transcribe audio.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="mt-8">
      <CardHeader>
        <CardTitle>Audio Test</CardTitle>
      </CardHeader>

      <CardContent className="space-y-6">

        <input
          type="file"
          accept="audio/*"
          onChange={(e) =>
            setFile(e.target.files?.[0] ?? null)
          }
        />

        <Button
          onClick={handleTranscribe}
          disabled={!file || loading}
        >
          {loading ? "Transcribing..." : "Transcribe Audio"}
        </Button>

        {result && (
          <div className="space-y-4">

            <div>
              <h3 className="font-semibold">Transcript</h3>

              <div className="rounded-lg border p-4 mt-2 whitespace-pre-wrap">
                {result.transcript || "(empty)"}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">

              <div>
                <strong>Language</strong>

                <div>{result.language}</div>
              </div>

              <div>
                <strong>Confidence</strong>

                <div>
                  {(result.language_probability * 100).toFixed(1)}%
                </div>
              </div>

              <div>
                <strong>Processing</strong>

                <div>{result.processing_ms} ms</div>
              </div>

              <div>
                <strong>Total</strong>

                <div>{result.total_ms} ms</div>
              </div>

            </div>

          </div>
        )}

      </CardContent>
    </Card>
  );
}