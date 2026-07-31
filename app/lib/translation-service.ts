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
  success: boolean;
  data: {
    translations: Record<string, string>;
    processing_ms: number;
    total_ms?: number;
    session_id?: string;
    session_name?: string;
    run_id?: string;
    chunk_sequence?: number;
    timings?: {
      processing_ms: number;
      measured_processing_ms: number;
      total_ms: number;
    };
  };
};

export type TranslationHealthResponse = {
  success: boolean;
  data: {
    status: string;
    service: string;
  };
};

export type TranslationConfigResponse = {
  success: boolean;
  data: {
    provider: string;
    model: string;
    endpoint: string;
  };
};

export type TranslationMetricsResponse = {
  success: boolean;
  data: {
    requests: number;
    last_processing_ms: number;
    average_processing_ms: number;
    fastest_ms: number | null;
    slowest_ms: number;
  };
};

const TRANSLATION_SERVICE_URL =
  process.env.NEXT_PUBLIC_TRANSLATION_SERVICE_URL ??
  process.env.TRANSLATION_SERVICE_URL ??
  "http://localhost:8001";


async function requestJson<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const response = await fetch(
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
      context.chunkSequence >= 1
        ? context.chunkSequence
        : undefined,
  };
}


export async function translate(
  request: TranslateRequest
): Promise<TranslateResponse> {
  if (!request.text.trim()) {
    throw new Error(
      "Translation text cannot be empty."
    );
  }

  if (!request.source_language.trim()) {
    throw new Error(
      "Source language cannot be empty."
    );
  }

  const targetLanguages = Array.from(
    new Set(
      request.target_languages
        .map((language) => language.trim())
        .filter((language) => language.length > 0)
    )
  );

  if (targetLanguages.length === 0) {
    return {
      success: true,
      data: {
        translations: {},
        processing_ms: 0,
        total_ms: 0,
        session_id: request.session_id,
        session_name: request.session_name,
        run_id: request.run_id,
        chunk_sequence: request.chunk_sequence,
        timings: {
          processing_ms: 0,
          measured_processing_ms: 0,
          total_ms: 0,
        },
      },
    };
  }

  const normalizedRequest: TranslateRequest = {
    ...request,
    text: request.text.trim(),
    source_language:
      request.source_language.trim(),
    target_languages: targetLanguages,
  };

  return requestJson<TranslateResponse>(
    "/translate",
    {
      method: "POST",
      body: JSON.stringify(normalizedRequest),
    }
  );
}


export async function translateBatch(
  text: string,
  sourceLanguage: string,
  targetLanguages: TargetLanguage[],
  context?: TranslationContext
): Promise<Record<string, string>> {
  const response = await translate({
    text,
    source_language: sourceLanguage,
    target_languages: targetLanguages.map(
      (language) => language.code
    ),
    ...normalizeContext(context),
  });

  return response.data.translations;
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