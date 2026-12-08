"use client";

type Props = {
  title: string;

  requests: number;
  last: number;
  average: number;
  fastest: number | null;
  slowest: number;
};

export default function PerformanceCard({
  title,
  requests,
  last,
  average,
  fastest,
  slowest,
}: Props) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6 min-h-[260px]">

      <h3 className="mb-6 text-xl font-semibold">
        {title}
      </h3>

      <div className="grid grid-cols-2 gap-x-8 gap-y-5">

        <div>
          <p className="text-xs text-white/50">
            Requests
          </p>

          <p className="mt-1 text-xl font-semibold">
            {requests}
          </p>
        </div>

        <div>
          <p className="text-xs text-white/50">
            Last
          </p>

          <p className="mt-1 text-xl font-semibold">
            {last} ms
          </p>
        </div>

        <div>
          <p className="text-xs text-white/50">
            Average
          </p>

          <p className="mt-1 text-xl font-semibold">
            {average} ms
          </p>
        </div>

        <div>
          <p className="text-xs text-white/50">
            Fastest
          </p>

          <p className="mt-1 text-xl font-semibold">
            {fastest !== null ? `${fastest} ms` : "-"}
          </p>
        </div>

        <div>
          <p className="text-xs text-white/50">
            Slowest
          </p>

          <p className="mt-1 text-xl font-semibold">
            {slowest} ms
          </p>
        </div>

      </div>

    </div>
  );
}