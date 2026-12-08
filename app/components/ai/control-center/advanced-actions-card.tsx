"use client";

export default function AdvancedActionsCard() {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">

      {/* Header */}

      <div className="mb-8">

        <h2 className="text-xl font-semibold">
          Advanced Actions
        </h2>

        <p className="mt-2 text-sm text-white/50">
          Administrative tools for managing AI services.
        </p>

      </div>

      {/* Actions */}

      <div className="grid gap-4">

        <button
          disabled
          className="flex items-center justify-between rounded-lg border p-4 text-left transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <div>

            <p className="font-semibold">
              Reload Speech Model
            </p>

            <p className="mt-1 text-sm text-white/50">
              Reload the Faster Whisper model without restarting the platform.
            </p>

          </div>

          <span className="text-sm font-medium text-white/40">
            Coming Soon
          </span>

        </button>

        <button
          disabled
          className="flex items-center justify-between rounded-lg border p-4 text-left transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <div>

            <p className="font-semibold">
              Reload Translation Model
            </p>

            <p className="mt-1 text-sm text-white/50">
              Reload the translation model.
            </p>

          </div>

          <span className="text-sm font-medium text-white/40">
            Coming Soon
          </span>

        </button>

        <button
          disabled
          className="flex items-center justify-between rounded-lg border p-4 text-left transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <div>

            <p className="font-semibold">
              Restart AI Services
            </p>

            <p className="mt-1 text-sm text-white/50">
              Restart all local AI services without restarting the application.
            </p>

          </div>

          <span className="text-sm font-medium text-white/40">
            Coming Soon
          </span>

        </button>

        <button
          disabled
          className="flex items-center justify-between rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-left transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <div>

            <p className="font-semibold text-red-400">
              Restore Default Configuration
            </p>

            <p className="mt-1 text-sm text-red-400">
              Restore all AI services to their default configuration.
            </p>

          </div>

          <span className="text-sm font-medium text-red-400">
            Coming Soon
          </span>

        </button>

      </div>

      {/* Footer */}

      <div className="mt-8 rounded-lg border border-dashed p-4">

        <p className="text-sm text-white/50">
          Future versions will also support:
        </p>

        <ul className="mt-3 space-y-2 text-sm text-white/70">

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