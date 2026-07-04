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
    <div className="rounded-xl border bg-white p-6 shadow-sm">

      {/* Header */}

      <div className="mb-8">

        <h2 className="text-2xl font-semibold">
          🌍 Translation Engine
        </h2>

        <p className="mt-2 text-sm text-gray-500">
          Configure the local AI translation engine powered by Ollama.
        </p>

      </div>

      {/* Settings */}

      <div className="grid grid-cols-2 gap-x-12 gap-y-6">

        <div>

          <p className="text-xs uppercase tracking-wide text-gray-500">
            Provider
          </p>

          <p className="mt-1 text-lg font-semibold">
            {provider}
          </p>

        </div>

        <div>

          <p className="text-xs uppercase tracking-wide text-gray-500">
            Model
          </p>

          <p className="mt-1 text-lg font-semibold">
            {model}
          </p>

        </div>

        <div className="col-span-2">

          <p className="text-xs uppercase tracking-wide text-gray-500">
            Endpoint
          </p>

          <p className="mt-1 break-all text-lg font-semibold">
            {endpoint}
          </p>

        </div>

        <div>

          <p className="text-xs uppercase tracking-wide text-gray-500">
            Temperature
          </p>

          <p className="mt-1 text-lg font-semibold">
            0.2
          </p>

        </div>

        <div>

          <p className="text-xs uppercase tracking-wide text-gray-500">
            Max Tokens
          </p>

          <p className="mt-1 text-lg font-semibold">
            Auto
          </p>

        </div>

        <div className="col-span-2">

          <p className="text-xs uppercase tracking-wide text-gray-500">
            System Prompt
          </p>

          <div className="mt-2 rounded-lg border bg-gray-50 p-4 text-sm text-gray-600">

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
          className="cursor-not-allowed rounded-lg bg-indigo-600 px-5 py-2 font-medium text-white opacity-50"
        >
          Save Configuration
        </button>

      </div>

    </div>
  );
}