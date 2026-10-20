import { websocketFetch } from "@/lib/websocket/transport";
import {
  getTranslationCode,
} from "@/app/runtime/language-registry";

type TargetLanguage = {
  code: string;
  name: string;
};

export type TranslationContext = {
  sessionId?: string;
  sessionName?: string;
  runId?: string;
  chunkSequence?: number;
};

export type TranslateRequest = {
  text: string;
  source_language: string;
  target_languages: string[];
  session_id?: string;
  session_name?: string;
  run_id?: string;
  chunk_sequence?: number;
};

export type TranslateResponse = {
  translations: Record<string, string>;
  processing_ms: number;
  provider: string;
  model: string;
  precision: string;
  device: string;
  workers_used: number[];
  worker_assignments: Record<string, number>;
  language_processing_ms: Record<string, number>;
  language_inference_ms: Record<string, number>;
  language_tokenization_ms: Record<string, number>;
};

export type TranslationHealthResponse = {
  status: string;
  service: string;
  ready: boolean;
  provider: string;
  model: string;
  precision: string;
  device: string;
  configured_workers: number;
  loaded_workers: number;
  pool_load_seconds: number | null;
};

export type TranslationConfigResponse = {
  service: string;
  provider: string;
  model: string;
  precision: string;
  device: string;
  host: string;
  port: number;
  configured_workers: number;
  available_cpu_threads: number;
  threads_per_worker: number;
  max_new_tokens: number;
  num_beams: number;
  openvino_config: Record<string, string>;
};

export type TranslationMetricsResponse = {
  requests: number;
  last_processing_ms: number;
  average_processing_ms: number;
  fastest_ms: number | null;
  slowest_ms: number;
};

const TRANSLATION_SERVICE_URL =
  process.env.TRANSLATION_SERVICE_URL ??
  process.env.NEXT_PUBLIC_TRANSLATION_SERVICE_URL ??
  "http://127.0.0.1:8007";

async function requestJson<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const response = await websocketFetch(
    `${TRANSLATION_SERVICE_URL}${path}`,
    {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
      cache: "no-store",
    }
  );

  let payload: unknown;

  try {
    payload = await response.json();
  } catch {
    throw new Error(
      `Translation Service returned an invalid response (${response.status})`
    );
  }

  if (!response.ok) {
    const errorMessage =
      typeof payload === "object" &&
      payload !== null &&
      "detail" in payload
        ? String(payload.detail)
        : `Translation Service request failed (${response.status})`;

    throw new Error(errorMessage);
  }

  return payload as T;
}

function normalizeContext(
  context?: TranslationContext
): Pick<
  TranslateRequest,
  | "session_id"
  | "session_name"
  | "run_id"
  | "chunk_sequence"
> {
  return {
    session_id:
      context?.sessionId?.trim() || undefined,

    session_name:
      context?.sessionName?.trim() || undefined,

    run_id:
      context?.runId?.trim() || undefined,

    chunk_sequence:
      typeof context?.chunkSequence === "number" &&
      Number.isInteger(context.chunkSequence) &&
      context.chunkSequence >= 0
        ? context.chunkSequence
        : undefined,
  };
}

export async function translate(
  request: TranslateRequest
): Promise<TranslateResponse> {
  const text = request.text.trim();
  const sourceLanguage =
    request.source_language.trim().toLowerCase();

  if (!text) {
    throw new Error(
      "Translation text cannot be empty."
    );
  }

  if (!sourceLanguage) {
    throw new Error(
      "Source language cannot be empty."
    );
  }

  const targetLanguages = Array.from(
    new Set(
      request.target_languages
        .map((language) =>
          language.trim().toLowerCase()
        )
        .filter(
          (language) =>
            language.length > 0
        )
    )
  );

  if (targetLanguages.length === 0) {
    return {
      translations: {},
      processing_ms: 0,
      provider: "opus",
      model:
        "Helsinki-NLP/opus-mt-tc-bible-big-mul-deu_eng_fra_por_spa",
      precision: "openvino",
      device: "CPU",
      workers_used: [],
      worker_assignments: {},
      language_processing_ms: {},
      language_inference_ms: {},
      language_tokenization_ms: {},
    };
  }

  const normalizedRequest: TranslateRequest = {
    ...request,
    text,
    source_language: sourceLanguage,
    target_languages: targetLanguages,
  };

  const responses = await Promise.all(targetLanguages.map(language =>
    requestJson<TranslateResponse>("/translate", {
      method: "POST",
      body: JSON.stringify({ ...normalizedRequest, target_languages: [language] }),
    })
  ));
  return {
    ...responses[0],
    translations: Object.assign({}, ...responses.map(result => result.translations)),
    processing_ms: Math.max(...responses.map(result => result.processing_ms)),
    workers_used: Array.from(new Set(responses.flatMap(result => result.workers_used ?? []))),
    worker_assignments: Object.assign({}, ...responses.map(result => result.worker_assignments)),
    language_processing_ms: Object.assign({}, ...responses.map(result => result.language_processing_ms)),
    language_inference_ms: Object.assign({}, ...responses.map(result => result.language_inference_ms)),
    language_tokenization_ms: Object.assign({}, ...responses.map(result => result.language_tokenization_ms)),
  };
}

export async function translateForLanguages(
  text: string,
  sourceLanguage: string,
  targetLanguages: TargetLanguage[],
  context?: TranslationContext
): Promise<Record<string, string>> {
  const response = await translate({
    text,
    source_language: sourceLanguage,
    target_languages:
      Array.from(
        new Set(
          targetLanguages.map(
            (language) =>
              getTranslationCode(
                language.code,
              ),
          ),
        ),
      ),
    ...normalizeContext(context),
  });

  return response.translations;
}

export async function getTranslationHealth():
Promise<TranslationHealthResponse> {
  return requestJson<TranslationHealthResponse>(
    "/health"
  );
}

export async function getTranslationConfig():
Promise<TranslationConfigResponse> {
  return requestJson<TranslationConfigResponse>(
    "/config"
  );
}

export async function getTranslationMetrics():
Promise<TranslationMetricsResponse> {
  return requestJson<TranslationMetricsResponse>(
    "/metrics"
  );
}