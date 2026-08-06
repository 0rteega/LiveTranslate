"use client";

import SpeechEngineCard from "../testing/speech-test-card";
import PerformanceCard from "./performance-card";

import {
  usePolling,
} from "@/hooks/usePolling";

import {
  getSpeechHealth,
  getSpeechConfig,
  getSpeechMetrics,
} from "@/lib/speech-service";

import {
  getTranslationHealth,
  getTranslationConfig,
  getTranslationMetrics,
} from "@/lib/translation-service";


export default function MonitoringPage() {
  /* ----------------------------------------
   * Speech
   * -------------------------------------- */

  const speechHealth =
    usePolling(
      getSpeechHealth,
      10000,
    );

  const speechConfig =
    usePolling(
      getSpeechConfig,
      60000,
    );

  const speechMetrics =
    usePolling(
      getSpeechMetrics,
      2000,
    );

  /* ----------------------------------------
   * Translation
   * -------------------------------------- */

  const translationHealth =
    usePolling(
      getTranslationHealth,
      10000,
    );

  const translationConfig =
    usePolling(
      getTranslationConfig,
      60000,
    );

  const translationMetrics =
    usePolling(
      getTranslationMetrics,
      2000,
    );

  const loading =
    speechHealth.loading ||
    speechConfig.loading ||
    speechMetrics.loading ||
    translationHealth.loading ||
    translationConfig.loading ||
    translationMetrics.loading;

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl p-8">
        Loading AI Monitoring...
      </div>
    );
  }

  const translationEndpoint =
    translationConfig.data
      ? `http://${translationConfig.data.host}:${translationConfig.data.port}`
      : "-";

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-8">
      {/* Header */}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-4xl font-bold">
            AI Monitoring
          </h1>

          <p className="mt-2 text-muted-foreground">
            Live monitoring of all AI services.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-full border px-4 py-2">
          <div className="h-3 w-3 animate-pulse rounded-full bg-green-500" />

          <span className="text-sm font-medium">
            LIVE • Refreshing every 2s
          </span>
        </div>
      </div>

      {/* =====================================
          AI SERVICES
      ===================================== */}

      <section className="space-y-4">
        <h2 className="text-xl font-semibold uppercase tracking-wide text-muted-foreground">
          AI Services
        </h2>

        <div className="grid gap-6 lg:grid-cols-2">
          <SpeechEngineCard
            status={
              speechHealth.data?.data.status ??
              "offline"
            }
            device={
              speechHealth.data?.data.device ??
              "-"
            }
            modelLoaded={
              speechHealth.data?.data.model_loaded ??
              false
            }
            model={
              speechConfig.data?.data.model ??
              "-"
            }
            computeType={
              speechConfig.data?.data.compute_type ??
              "-"
            }
            beamSize={
              speechConfig.data?.data.beam_size ??
              0
            }
            temperature={
              speechConfig.data?.data.temperature ??
              0
            }
            vadEnabled={
              speechConfig.data?.data.vad_enabled ??
              false
            }
          />

          {/* Translation */}

          <div className="min-h-[320px] rounded-xl border bg-white p-6 shadow-sm">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-2xl font-semibold">
                🌍 Translation Engine
              </h2>

              <span
                className={`rounded-full px-3 py-1 text-sm font-medium ${
                  translationHealth.data?.status ===
                  "healthy"
                    ? "bg-green-100 text-green-700"
                    : "bg-red-100 text-red-700"
                }`}
              >
                {translationHealth.data?.status ===
                "healthy"
                  ? "🟢 Healthy"
                  : "🔴 Offline"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-x-8 gap-y-5">
              <div>
                <p className="text-xs uppercase tracking-wide text-gray-500">
                  Provider
                </p>

                <p className="mt-1 text-lg font-medium">
                  {translationConfig.data?.provider ??
                    "-"}
                </p>
              </div>

              <div>
                <p className="text-xs uppercase tracking-wide text-gray-500">
                  Model
                </p>

                <p className="mt-1 text-lg font-medium">
                  {translationConfig.data?.model ??
                    "-"}
                </p>
              </div>

              <div className="col-span-2">
                <p className="text-xs uppercase tracking-wide text-gray-500">
                  Endpoint
                </p>

                <p className="mt-1 break-all text-lg font-medium">
                  {translationEndpoint}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================
          PERFORMANCE
      ===================================== */}

      <section className="space-y-4">
        <h2 className="text-xl font-semibold uppercase tracking-wide text-muted-foreground">
          Service Performance
        </h2>

        <div className="grid gap-6 lg:grid-cols-2">
          <PerformanceCard
            title="Speech Engine"
            icon="🎙"
            requests={
              speechMetrics.data?.data.requests ??
              0
            }
            last={
              speechMetrics.data?.data.last_processing_ms ??
              0
            }
            average={
              speechMetrics.data?.data.average_processing_ms ??
              0
            }
            fastest={
              speechMetrics.data?.data.fastest_ms ??
              null
            }
            slowest={
              speechMetrics.data?.data.slowest_ms ??
              0
            }
          />

          <PerformanceCard
            title="Translation Engine"
            icon="🌍"
            requests={
              translationMetrics.data?.requests ??
              0
            }
            last={
              translationMetrics.data?.last_processing_ms ??
              0
            }
            average={
              translationMetrics.data?.average_processing_ms ??
              0
            }
            fastest={
              translationMetrics.data?.fastest_ms ??
              null
            }
            slowest={
              translationMetrics.data?.slowest_ms ??
              0
            }
          />
        </div>
      </section>

      {/* =====================================
          HOST SYSTEM
      ===================================== */}

      <section className="space-y-4">
        <h2 className="text-xl font-semibold uppercase tracking-wide text-muted-foreground">
          Host System
        </h2>

        <div className="rounded-xl border border-dashed p-6">
          <p className="text-muted-foreground">
            GPU, CUDA, VRAM, CPU and Memory monitoring coming soon.
          </p>
        </div>
      </section>
    </div>
  );
}