"use client";

import { useEffect, useState } from "react";

import {
  getSpeechHealth,
  getSpeechConfig,
  loadSpeechModel,
} from "@/lib/speech-service";

import IndividualTesting from "./tabs/individual-testing";
import PipelineTesting from "./tabs/pipeline-testing";

type TestingTab =
  | "individual"
  | "pipeline";

export default function TestingPage() {
  const [health, setHealth] = useState<any>(null);
  const [config, setConfig] = useState<any>(null);

  const [selectedTab, setSelectedTab] =
    useState<TestingTab>("individual");

  async function loadData() {
    try {
      const [healthResult, configResult] =
        await Promise.all([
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
      <div className="py-8 text-white/60">
        Loading AI Testing...
      </div>
    );
  }

  return (
    <div className="space-y-8">

      {/* Header */}

      <div>

        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
          AI Testing
        </h1>

        <p className="mt-2 text-muted-foreground">
          Validate, test and troubleshoot the AI platform.
        </p>

      </div>

      {/* Tabs */}

      <div className="flex gap-3">

        <button
          onClick={() =>
            setSelectedTab("individual")
          }
          className={`rounded-lg px-5 py-2 font-medium transition ${
            selectedTab === "individual"
              ? "bg-teal-800 text-white"
              : "border border-white/10 bg-white/5 text-white/70 hover:bg-white/10"
          }`}
        >
          Individual Services
        </button>

        <button
          onClick={() =>
            setSelectedTab("pipeline")
          }
          className={`rounded-lg px-5 py-2 font-medium transition ${
            selectedTab === "pipeline"
              ? "bg-teal-800 text-white"
              : "border border-white/10 bg-white/5 text-white/70 hover:bg-white/10"
          }`}
        >
          End-to-End Pipeline
        </button>

      </div>

      {/* Content */}

      {selectedTab === "individual" ? (

        <IndividualTesting
          health={health}
          config={config}
          onLoadModel={handleLoadModel}
        />

      ) : (

        <PipelineTesting />

      )}

    </div>
  );
}