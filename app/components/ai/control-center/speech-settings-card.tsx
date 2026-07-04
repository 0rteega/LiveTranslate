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
    <div className="rounded-xl border bg-white p-6 shadow-sm">

      {/* Header */}

      <div className="mb-8">

        <h2 className="text-2xl font-semibold">
          🎙 Speech Engine
        </h2>

        <p className="mt-2 text-sm text-gray-500">
          Configure the local Faster Whisper speech recognition engine.
        </p>

      </div>

      {/* Settings */}

      <div className="grid grid-cols-2 gap-x-12 gap-y-6">

        <div>

          <p className="text-xs uppercase tracking-wide text-gray-500">
            Model
          </p>

          <p className="mt-1 text-lg font-semibold">
            {model}
          </p>

        </div>

        <div>

          <p className="text-xs uppercase tracking-wide text-gray-500">
            Compute Type
          </p>

          <p className="mt-1 text-lg font-semibold">
            {computeType}
          </p>

        </div>

        <div>

          <p className="text-xs uppercase tracking-wide text-gray-500">
            Beam Size
          </p>

          <p className="mt-1 text-lg font-semibold">
            {beamSize}
          </p>

        </div>

        <div>

          <p className="text-xs uppercase tracking-wide text-gray-500">
            Temperature
          </p>

          <p className="mt-1 text-lg font-semibold">
            {temperature}
          </p>

        </div>

        <div>

          <p className="text-xs uppercase tracking-wide text-gray-500">
            Voice Activity Detection
          </p>

          <p className="mt-1 text-lg font-semibold">
            {vadEnabled ? "Enabled" : "Disabled"}
          </p>

        </div>

        <div>

          <p className="text-xs uppercase tracking-wide text-gray-500">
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
          className="cursor-not-allowed rounded-lg bg-indigo-600 px-5 py-2 font-medium text-white opacity-50"
        >
          Save Configuration
        </button>

      </div>

    </div>
  );
}