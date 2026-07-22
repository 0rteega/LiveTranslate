type TargetLanguage = {
  code: string;
  name: string;
};

export type TranslateRequest = {
  text: string;
  source_language: string;
  target_languages: string[];
};

export type TranslateResponse = {
  success: boolean;
  data: {
    translations: Record<string, string>;
    processing_ms: number;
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

export async function translate(
  request: TranslateRequest
): Promise<TranslateResponse> {
  if (!request.text.trim()) {
    throw new Error("Translation text cannot be empty.");
  }

  if (request.target_languages.length === 0) {
    return {
      success: true,
      data: {
        translations: {},
        processing_ms: 0,
      },
    };
  }

  return requestJson<TranslateResponse>(
    "/translate",
    {
      method: "POST",
      body: JSON.stringify(request),
    }
  );
}

export async function translateBatch(
  text: string,
  sourceLanguage: string,
  targetLanguages: TargetLanguage[]
): Promise<Record<string, string>> {
  const response = await translate({
    text,
    source_language: sourceLanguage,
    target_languages: targetLanguages.map(
      (language) => language.code
    ),
  });

  return response.data.translations;
}

export async function getTranslationHealth(): Promise<TranslationHealthResponse> {
  return requestJson<TranslationHealthResponse>(
    "/health"
  );
}

export async function getTranslationConfig(): Promise<TranslationConfigResponse> {
  return requestJson<TranslationConfigResponse>(
    "/config"
  );
}

export async function getTranslationMetrics(): Promise<TranslationMetricsResponse> {
  return requestJson<TranslationMetricsResponse>(
    "/metrics"
  );
}