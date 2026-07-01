"use client";

import { useEffect, useState } from "react";

import {
  getSpeechHealth,
  getSpeechConfig,
  loadSpeechModel,
} from "@/lib/speech-service";

import SpeechEngineCard from "./speech-engine-card";

export default function SpeechDeveloperPage() {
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

      <h1 className="text-4xl font-bold mb-8">
        Developer Tools
      </h1>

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

    </div>
  );
}