type Props = {
  title: string;
  status: string;
  device: string;
  modelLoaded: boolean;
};

export default function ServiceStatusCard({
  title,
  status,
  device,
  modelLoaded,
}: Props) {
  return (
    <div className="rounded-xl border p-6 shadow-sm bg-white">

      <h2 className="text-xl font-semibold mb-4">
        {title}
      </h2>

      <div className="space-y-3">

        <div className="flex justify-between">
          <span>Status</span>
          <span>{status}</span>
        </div>

        <div className="flex justify-between">
          <span>Device</span>
          <span>{device}</span>
        </div>

        <div className="flex justify-between">
          <span>Model Loaded</span>
          <span>{modelLoaded ? "✅ Yes" : "❌ No"}</span>
        </div>

      </div>

    </div>
  );
}