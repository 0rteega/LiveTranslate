"use client";

type Props = {
  status: string;
  device: string;
  modelLoaded: boolean;

  model: string;
  computeType: string;
  beamSize: number;
  temperature: number;
  vadEnabled: boolean;

  onLoadModel?: () => void;
};

export default function SpeechEngineCard({
  status,
  device,
  modelLoaded,
  model,
  computeType,
  beamSize,
  temperature,
  vadEnabled,
  onLoadModel,
}: Props) {
  return (
    <div className="rounded-xl border bg-white p-6 shadow-sm">
      <h2 className="mb-6 text-2xl font-semibold">
        Speech Engine
      </h2>

      <div className="grid grid-cols-2 gap-y-4">
        <span>Status</span>
        <span>{status}</span>

        <span>Device</span>
        <span>{device}</span>

        <span>Model</span>
        <span>{model}</span>

        <span>Compute</span>
        <span>{computeType}</span>

        <span>Beam Size</span>
        <span>{beamSize}</span>

        <span>Temperature</span>
        <span>{temperature}</span>

        <span>VAD</span>
        <span>
          {vadEnabled ? "Enabled" : "Disabled"}
        </span>

        <span>Model Loaded</span>
        <span>
          {modelLoaded
            ? "✅ Loaded"
            : "❌ Not Loaded"}
        </span>
      </div>

      {onLoadModel && (
        <div className="mt-8 flex justify-end">
          <button
            type="button"
            onClick={onLoadModel}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-white transition hover:bg-indigo-700"
          >
            Load Model
          </button>
        </div>
      )}
    </div>
  );
}