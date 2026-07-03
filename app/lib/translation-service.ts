const TRANSLATION_API = "http://localhost:8001";

/* --------------------------------------------------------
 * Types
 * ------------------------------------------------------ */

export interface TranslationHealth {
  success: boolean;
  data: {
    status: string;
    service: string;
  };
}

export interface TranslationConfig {
  success: boolean;
  data: {
    model: string;
    provider: string;
    endpoint: string;
  };
}

export interface TranslationMetrics {
  success: boolean;
  data: {
    requests: number;
    last_processing_ms: number;
    average_processing_ms: number;
    fastest_ms: number | null;
    slowest_ms: number;
  };
}

/* --------------------------------------------------------
 * Health
 * ------------------------------------------------------ */

export async function getTranslationHealth(): Promise<TranslationHealth> {

  const response = await fetch(`${TRANSLATION_API}/health`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Translation Engine unavailable.");
  }

  return response.json();
}

/* --------------------------------------------------------
 * Configuration
 * ------------------------------------------------------ */

export async function getTranslationConfig(): Promise<TranslationConfig> {

  const response = await fetch(`${TRANSLATION_API}/config`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Unable to retrieve Translation Engine configuration.");
  }

  return response.json();
}

/* --------------------------------------------------------
 * Metrics
 * ------------------------------------------------------ */

export async function getTranslationMetrics(): Promise<TranslationMetrics> {

  const response = await fetch(`${TRANSLATION_API}/metrics`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Unable to retrieve Translation Engine metrics.");
  }

  return response.json();
}