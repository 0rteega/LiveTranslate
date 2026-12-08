"use client";

type Props = {
  model: string;
  computeType: string;
  beamSize: number;
  temperature: number;
  vadEnabled: boolean;
};

export default function SpeechSettingsCard({
  model,
  computeType,
  beamSize,
  temperature,
  vadEnabled,
}: Props) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">

      {/* Header */}

      <div className="mb-8">

        <h2 className="text-xl font-semibold">
          Speech Engine
        </h2>

        <p className="mt-2 text-sm text-white/50">
          Configure the local Faster Whisper speech recognition engine.
        </p>

      </div>

      {/* Settings */}

      <div className="grid grid-cols-2 gap-x-12 gap-y-6">

        <div>

          <p className="text-xs text-white/50">
            Model
          </p>

          <p className="mt-1 text-lg font-semibold">
            {model}
          </p>

        </div>

        <div>

          <p className="text-xs text-white/50">
            Compute Type
          </p>

          <p className="mt-1 text-lg font-semibold">
            {computeType}
          </p>

        </div>

        <div>

          <p className="text-xs text-white/50">
            Beam Size
          </p>

          <p className="mt-1 text-lg font-semibold">
            {beamSize}
          </p>

        </div>

        <div>

          <p className="text-xs text-white/50">
            Temperature
          </p>

          <p className="mt-1 text-lg font-semibold">
            {temperature}
          </p>

        </div>

        <div>

          <p className="text-xs text-white/50">
            Voice Activity Detection
          </p>

          <p className="mt-1 text-lg font-semibold">
            {vadEnabled ? "Enabled" : "Disabled"}
          </p>

        </div>

        <div>

          <p className="text-xs text-white/50">
            Chunk Duration
          </p>

          <p className="mt-1 text-lg font-semibold">
            5 seconds
          </p>

        </div>

      </div>

      {/* Footer */}

      <div className="mt-10 flex justify-end">

        <button
          disabled
          className="cursor-not-allowed rounded-lg bg-teal-800 px-5 py-2 font-medium text-white opacity-50"
        >
          Save Configuration
        </button>

      </div>

    </div>
  );
}