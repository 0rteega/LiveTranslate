"use client";

import SpeechEngineCard from "../speech-test-card";
import AudioTestCard from "../audio-test-card";
import LiveMicrophoneCard from "../live-microphone-card";
import TranslationTestCard from "../translation-test-card";

type Props = {
  health: any;
  config: any;
  onLoadModel: () => Promise<void>;
};

export default function IndividualTesting({
  health,
  config,
  onLoadModel,
}: Props) {
  return (
    <div className="space-y-8">

      <SpeechEngineCard
        status={health.status}
        device={health.device}
        modelLoaded={health.model_loaded}
        model={config.model}
        computeType={config.compute_type}
        beamSize={config.beam_size}
        temperature={config.temperature}
        vadEnabled={config.vad_enabled}
        onLoadModel={onLoadModel}
      />

      <AudioTestCard />

      <LiveMicrophoneCard />

      <TranslationTestCard />

    </div>
  );
}