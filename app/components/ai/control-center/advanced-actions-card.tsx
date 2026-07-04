"use client";

export default function AdvancedActionsCard() {
  return (
    <div className="rounded-xl border bg-white p-6 shadow-sm">

      {/* Header */}

      <div className="mb-8">

        <h2 className="text-2xl font-semibold">
          ⚙ Advanced Actions
        </h2>

        <p className="mt-2 text-sm text-gray-500">
          Administrative tools for managing AI services.
        </p>

      </div>

      {/* Actions */}

      <div className="grid gap-4">

        <button
          disabled
          className="flex items-center justify-between rounded-lg border p-4 text-left transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <div>

            <p className="font-semibold">
              🔄 Reload Speech Model
            </p>

            <p className="mt-1 text-sm text-gray-500">
              Reload the Faster Whisper model without restarting the platform.
            </p>

          </div>

          <span className="text-sm font-medium text-gray-400">
            Coming Soon
          </span>

        </button>

        <button
          disabled
          className="flex items-center justify-between rounded-lg border p-4 text-left transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <div>

            <p className="font-semibold">
              🌍 Reload Translation Model
            </p>

            <p className="mt-1 text-sm text-gray-500">
              Reload the Ollama translation model.
            </p>

          </div>

          <span className="text-sm font-medium text-gray-400">
            Coming Soon
          </span>

        </button>

        <button
          disabled
          className="flex items-center justify-between rounded-lg border p-4 text-left transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <div>

            <p className="font-semibold">
              🚀 Restart AI Services
            </p>

            <p className="mt-1 text-sm text-gray-500">
              Restart all local AI services without restarting the application.
            </p>

          </div>

          <span className="text-sm font-medium text-gray-400">
            Coming Soon
          </span>

        </button>

        <button
          disabled
          className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4 text-left transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <div>

            <p className="font-semibold text-red-700">
              ♻ Restore Default Configuration
            </p>

            <p className="mt-1 text-sm text-red-600">
              Restore all AI services to their default configuration.
            </p>

          </div>

          <span className="text-sm font-medium text-red-500">
            Coming Soon
          </span>

        </button>

      </div>

      {/* Footer */}

      <div className="mt-8 rounded-lg border border-dashed p-4">

        <p className="text-sm text-gray-500">
          Future versions will also support:
        </p>

        <ul className="mt-3 space-y-2 text-sm text-gray-600">

          <li>• Download AI models</li>

          <li>• GPU benchmark</li>

          <li>• Clear AI cache</li>

          <li>• Export diagnostics</li>

          <li>• System health check</li>

        </ul>

      </div>

    </div>
  );
}