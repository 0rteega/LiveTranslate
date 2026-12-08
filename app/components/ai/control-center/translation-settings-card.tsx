"use client";

type Props = {
  provider: string;
  model: string;
  endpoint: string;
};

export default function TranslationSettingsCard({
  provider,
  model,
  endpoint,
}: Props) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">

      {/* Header */}

      <div className="mb-8">

        <h2 className="text-xl font-semibold">
          Translation Engine
        </h2>

        <p className="mt-2 text-sm text-white/50">
          Configure the local AI translation engine.
        </p>

      </div>

      {/* Settings */}

      <div className="grid grid-cols-2 gap-x-12 gap-y-6">

        <div>

          <p className="text-xs text-white/50">
            Provider
          </p>

          <p className="mt-1 text-lg font-semibold">
            {provider}
          </p>

        </div>

        <div>

          <p className="text-xs text-white/50">
            Model
          </p>

          <p className="mt-1 text-lg font-semibold">
            {model}
          </p>

        </div>

        <div className="col-span-2">

          <p className="text-xs text-white/50">
            Endpoint
          </p>

          <p className="mt-1 break-all text-lg font-semibold">
            {endpoint}
          </p>

        </div>

        <div>

          <p className="text-xs text-white/50">
            Temperature
          </p>

          <p className="mt-1 text-lg font-semibold">
            0.2
          </p>

        </div>

        <div>

          <p className="text-xs text-white/50">
            Max Tokens
          </p>

          <p className="mt-1 text-lg font-semibold">
            Auto
          </p>

        </div>

        <div className="col-span-2">

          <p className="text-xs text-white/50">
            System Prompt
          </p>

          <div className="mt-2 rounded-lg border bg-white/5 p-4 text-sm text-white/70">

            Professional real-time conference interpreter.

            <br />
            <br />

            Returns JSON translations while preserving names,
            technical terminology and natural conference speech.

          </div>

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