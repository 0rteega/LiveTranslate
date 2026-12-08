"use client";

import SpeechEngineCard from "../speech-test-card";
import AudioTestCard from "../audio-test-card";
import LiveMicrophoneCard from "../live-microphone-card";
import TranslationTestCard from "../translation-test-card";
import TTSTestCard from "../tts-test-card";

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
    <div className="space-y-10">

      {/* ----------------------------- */}
      {/* Speech Service */}
      {/* ----------------------------- */}

      <section className="space-y-8">

        <div>

          <h2 className="text-xl font-semibold">
            Speech Service
          </h2>

          <p className="mt-2 text-muted-foreground">
            Validate speech recognition using Faster Whisper.
          </p>

        </div>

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

      </section>

      {/* ----------------------------- */}
      {/* Translation Service */}
      {/* ----------------------------- */}

      <section className="space-y-8">

        <div>

          <h2 className="text-xl font-semibold">
            Translation Service
          </h2>

          <p className="mt-2 text-muted-foreground">
            Validate multilingual translation using the active local translation provider.
          </p>

        </div>

        <TranslationTestCard />

      </section>

      {/* ----------------------------- */}
      {/* Text-to-Speech Service */}
      {/* ----------------------------- */}

      <section className="space-y-8">

        <div>

          <h2 className="text-xl font-semibold">
            Text-to-Speech Service
          </h2>

          <p className="mt-2 text-muted-foreground">
            Validate speech synthesis using the selected TTS provider.
          </p>

        </div>

        <TTSTestCard />

      </section>

    </div>
  );
}