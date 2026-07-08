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
              ? "bg-violet-600 text-white"
              : "border bg-white hover:bg-slate-50"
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
              ? "bg-violet-600 text-white"
              : "border bg-white hover:bg-slate-50"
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