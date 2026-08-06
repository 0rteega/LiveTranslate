"use client";

import SpeechSettingsCard from "./speech-settings-card";
import TranslationSettingsCard from "./translation-settings-card";
import AdvancedActionsCard from "./advanced-actions-card";

import {
  usePolling,
} from "@/hooks/usePolling";

import {
  getSpeechConfig,
} from "@/lib/speech-service";

import {
  getTranslationConfig,
} from "@/lib/translation-service";


export default function ControlCenterPage() {
  /* ----------------------------------------
   * Load Configuration
   * -------------------------------------- */

  const speechConfig =
    usePolling(
      getSpeechConfig,
      60000,
    );

  const translationConfig =
    usePolling(
      getTranslationConfig,
      60000,
    );

  const loading =
    speechConfig.loading ||
    translationConfig.loading;

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl p-8">
        Loading AI Control Center...
      </div>
    );
  }

  const translationEndpoint =
    translationConfig.data
      ? `http://${translationConfig.data.host}:${translationConfig.data.port}`
      : "-";

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-8">
      {/* =====================================
          Header
      ===================================== */}

      <div>
        <h1 className="text-4xl font-bold">
          AI Control Center
        </h1>

        <p className="mt-2 text-muted-foreground">
          Configure and manage the LiveTranslate AI platform.
        </p>
      </div>

      {/* =====================================
          Speech
      ===================================== */}

      <SpeechSettingsCard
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

      {/* =====================================
          Translation
      ===================================== */}

      <TranslationSettingsCard
        provider={
          translationConfig.data?.provider ??
          "-"
        }
        model={
          translationConfig.data?.model ??
          "-"
        }
        endpoint={
          translationEndpoint
        }
      />

      {/* =====================================
          Advanced
      ===================================== */}

      <AdvancedActionsCard />
    </div>
  );
}