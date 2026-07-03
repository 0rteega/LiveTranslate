"use client";

type Props = {
  title: string;
  icon: string;

  requests: number;
  last: number;
  average: number;
  fastest: number | null;
  slowest: number;
};

export default function PerformanceCard({
  title,
  icon,
  requests,
  last,
  average,
  fastest,
  slowest,
}: Props) {
  return (
    <div className="rounded-xl border bg-white p-6 shadow-sm min-h-[260px]">

      <h3 className="mb-6 text-2xl font-semibold">
        {icon} {title}
      </h3>

      <div className="grid grid-cols-2 gap-x-8 gap-y-5">

        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">
            Requests
          </p>

          <p className="mt-1 text-2xl font-semibold">
            {requests}
          </p>
        </div>

        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">
            Last
          </p>

          <p className="mt-1 text-2xl font-semibold">
            {last} ms
          </p>
        </div>

        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">
            Average
          </p>

          <p className="mt-1 text-2xl font-semibold">
            {average} ms
          </p>
        </div>

        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">
            Fastest
          </p>

          <p className="mt-1 text-2xl font-semibold">
            {fastest !== null ? `${fastest} ms` : "-"}
          </p>
        </div>

        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">
            Slowest
          </p>

          <p className="mt-1 text-2xl font-semibold">
            {slowest} ms
          </p>
        </div>

      </div>

    </div>
  );
}