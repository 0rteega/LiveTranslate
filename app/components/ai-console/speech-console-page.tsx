"use client";

import { useEffect, useState } from "react";

import {
  getSpeechHealth,
  getSpeechConfig,
  loadSpeechModel,
} from "@/lib/speech-service";

import SpeechEngineCard from "./speech-engine-card";
import AudioTestCard from "./audio-test-card";
import LiveMicrophoneCard from "./live-microphone-card";

export default function SpeechConsolePage() {
  const [health, setHealth] = useState<any>(null);
  const [config, setConfig] = useState<any>(null);

  const loadData = async () => {
    try {
      const [healthResult, configResult] = await Promise.all([
        getSpeechHealth(),
        getSpeechConfig(),
      ]);

      setHealth(healthResult.data);
      setConfig(configResult.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  async function handleLoadModel() {
    await loadSpeechModel();
    await loadData();
  }

  if (!health || !config) {
    return (
      <div className="max-w-5xl mx-auto p-8">
        Loading Speech Engine...
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-8">
      <h1 className="text-4xl font-bold mb-2">
        Speech Engine
      </h1>

      <p className="text-muted-foreground mb-8">
        Monitor and test the LiveTranslate Speech Engine.
      </p>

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

      <AudioTestCard />
      <LiveMicrophoneCard />
    </div>
  );
}