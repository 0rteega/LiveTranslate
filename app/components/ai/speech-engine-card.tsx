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
}: Props) {
  const healthy =
    status.toLowerCase() === "healthy" ||
    status.toLowerCase() === "running";

  return (
    <div className="rounded-xl border bg-white p-6 shadow-sm">

      {/* Header */}

      <div className="mb-6 flex items-center justify-between">

        <h2 className="text-2xl font-semibold">
          🎙 Speech Engine
        </h2>

        <span
          className={`rounded-full px-3 py-1 text-sm font-medium ${
            healthy
              ? "bg-green-100 text-green-700"
              : "bg-red-100 text-red-700"
          }`}
        >
          {healthy ? "🟢 Healthy" : "🔴 Offline"}
        </span>

      </div>

      {/* Information */}

      <div className="grid grid-cols-2 gap-x-8 gap-y-5">

        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">
            Device
          </p>

          <p className="mt-1 text-lg font-medium">
            {device}
          </p>
        </div>

        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">
            Model
          </p>

          <p className="mt-1 text-lg font-medium">
            {model}
          </p>
        </div>

        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">
            Compute Type
          </p>

          <p className="mt-1 text-lg font-medium">
            {computeType}
          </p>
        </div>

        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">
            Beam Size
          </p>

          <p className="mt-1 text-lg font-medium">
            {beamSize}
          </p>
        </div>

        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">
            Temperature
          </p>

          <p className="mt-1 text-lg font-medium">
            {temperature}
          </p>
        </div>

        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">
            Voice Activity Detection
          </p>

          <p className="mt-1 text-lg font-medium">
            {vadEnabled ? "Enabled" : "Disabled"}
          </p>
        </div>

        <div className="col-span-2">
          <p className="text-xs uppercase tracking-wide text-gray-500">
            Model Status
          </p>

          <p className="mt-1 text-lg font-medium">
            {modelLoaded ? "✅ Loaded" : "❌ Not Loaded"}
          </p>
        </div>

      </div>

    </div>
  );
}