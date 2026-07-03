"use client";

import { useEffect, useState } from "react";

export function usePolling<T>(
  fetcher: () => Promise<T>,
  interval = 2000
) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let mounted = true;

    async function load() {
      try {
        const result = await fetcher();

        if (!mounted) return;

        setData(result);
        setError(null);
      } catch (err) {
        if (!mounted) return;

        setError(err);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    load();

    const timer = setInterval(load, interval);

    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [fetcher, interval]);

  return {
    data,
    loading,
    error,
  };
}