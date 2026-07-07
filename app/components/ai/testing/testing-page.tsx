"use client";

import { useEffect, useState } from "react";

import {
  getSpeechHealth,
  getSpeechConfig,
  loadSpeechModel,
} from "@/lib/speech-service";

import SpeechEngineCard from "./speech-test-card";
import AudioTestCard from "./audio-test-card";
import LiveMicrophoneCard from "./live-microphone-card";
import TranslationTestCard from "./translation-test-card";

export default function TestingPage() {
  const [health, setHealth] = useState<any>(null);
  const [config, setConfig] = useState<any>(null);

  async function loadData() {
    try {
      const [healthResult, configResult] = await Promise.all([
        getSpeechHealth(),
        getSpeechConfig(),
      ]);

      setHealth(healthResult.data);
      setConfig(configResult.data);
    } catch (error) {
      console.error(error);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleLoadModel() {
    await loadSpeechModel();
    await loadData();
  }

  if (!health || !config) {
    return (
      <div className="mx-auto max-w-7xl p-8">
        Loading AI Testing...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-8">

      {/* Header */}

      <div>

        <h1 className="text-4xl font-bold">
          AI Testing
        </h1>

        <p className="mt-2 text-muted-foreground">
          Validate, test and troubleshoot the AI services.
        </p>

      </div>

      {/* Speech Engine */}

      <SpeechEngineCard
        status={health.status}
        device={health.device}
        modelLoaded={health.model_loaded}
        model={config.model}
        computeType={config.compute_type}
        beamSize={config.beam_size}
        temperature={config.temperature}
        vadEnabled={config.vad_enabled}
        onLoadModel={handleLoadModel}
      />

      {/* Audio Upload */}

      <AudioTestCard />

      {/* Live Microphone */}

      <LiveMicrophoneCard />

      {/* Translation */}

      <TranslationTestCard />

    </div>
  );
}