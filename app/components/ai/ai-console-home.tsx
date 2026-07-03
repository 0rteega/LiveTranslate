import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function AIConsoleHome() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0f0c29] via-[#302b63] to-[#24243e] text-white">
      <div className="mx-auto max-w-7xl px-6 py-10">
        <div className="mb-10">
          <h1 className="text-4xl font-bold tracking-tight">
            AI Console
          </h1>

          <p className="mt-2 text-white/70">
            Monitor and manage the LiveTranslate AI Platform.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">

          <Link href="/console/speech">
            <Card className="cursor-pointer border-white/10 bg-white/5 transition hover:bg-white/10">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>🎙 Speech Engine</CardTitle>
                  <Badge className="bg-green-600 hover:bg-green-600">
                    Healthy
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="text-sm text-white/70">
                Manage speech recognition, transcription and diagnostics.
              </CardContent>
            </Card>
          </Link>

          <Card className="border-white/10 bg-white/5 opacity-70">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>🌍 Translation Engine</CardTitle>
                <Badge variant="secondary">
                  Coming Soon
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="text-sm text-white/70">
              Local AI translation powered by Ollama.
            </CardContent>
          </Card>

          <Card className="border-white/10 bg-white/5 opacity-70">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>🔊 Voice Engine</CardTitle>
                <Badge variant="secondary">
                  Coming Soon
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="text-sm text-white/70">
              Local text-to-speech and voice streaming.
            </CardContent>
          </Card>

          <Card className="border-white/10 bg-white/5 opacity-70">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>🖥 GPU</CardTitle>
                <Badge variant="secondary">
                  Coming Soon
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="text-sm text-white/70">
              GPU utilization, CUDA status and memory monitoring.
            </CardContent>
          </Card>

          <Card className="border-white/10 bg-white/5 opacity-70">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>⚙ System</CardTitle>
                <Badge variant="secondary">
                  Coming Soon
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="text-sm text-white/70">
              Platform configuration and diagnostics.
            </CardContent>
          </Card>

        </div>
      </div>
    </div>
  );
}