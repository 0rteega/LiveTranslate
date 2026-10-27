import { websocketFetch } from "@/lib/websocket/transport";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import fs from "node:fs/promises";
import path from "node:path";

import {
  NextRequest,
  NextResponse,
} from "next/server";

import { prisma } from "@/lib/db";
import { getTranslationCode } from "@/app/runtime/language-registry";


/* -------------------------------------------------------------------------- */
/* Service configuration                                                      */
/* -------------------------------------------------------------------------- */

const DEFAULT_TRANSLATION_SERVICE_BASE_URL =
  "http://127.0.0.1:8007";

const DEFAULT_OMNIVOICE_SERVICE_BASE_URL =
  "http://127.0.0.1:8004";

const DEFAULT_SPEECH_SERVICE_BASE_URL =
  "http://127.0.0.1:8000";

const TRANSLATION_WARMUP_RUNS = 2;
const OMNIVOICE_WARMUP_RUNS = 2;
const SPEECH_WARMUP_RUNS = 1;

const TRANSLATION_WARMUP_TEXT =
  "Guiados pelo Espírito Santo, demonstramos misericórdia, humildade e amor uns pelos outros.";
const TRANSLATION_WARMUP_SOURCE_LANGUAGE = "pt";

const OMNIVOICE_MODEL =
  "k2-fsa/OmniVoice";


function normalizeServiceBaseUrl(
  value: string | undefined,
  fallback: string,
  endpointSuffix?: string,
): string {
  let configuredValue =
    value?.trim() || fallback;

  configuredValue =
    configuredValue.replace(
      /\/+$/,
      "",
    );

  if (
    endpointSuffix &&
    configuredValue.endsWith(
      endpointSuffix,
    )
  ) {
    configuredValue =
      configuredValue.slice(
        0,
        -endpointSuffix.length,
      );
  }

  return configuredValue;
}


const TRANSLATION_SERVICE_BASE_URL =
  normalizeServiceBaseUrl(
    process.env.TRANSLATION_SERVICE_URL ??
      process.env
        .NEXT_PUBLIC_TRANSLATION_SERVICE_URL,
    DEFAULT_TRANSLATION_SERVICE_BASE_URL,
    "/translate",
  );

const OMNIVOICE_SERVICE_BASE_URL =
  normalizeServiceBaseUrl(
    process.env.OMNIVOICE_SERVICE_URL ??
      process.env
        .NEXT_PUBLIC_OMNIVOICE_SERVICE_URL,
    DEFAULT_OMNIVOICE_SERVICE_BASE_URL,
    "/speak",
  );

const SPEECH_SERVICE_BASE_URL =
  normalizeServiceBaseUrl(
    process.env.SPEECH_SERVICE_URL,
    DEFAULT_SPEECH_SERVICE_BASE_URL,
    "/transcribe",
  );


const TRANSLATION_HEALTH_URL =
  `${TRANSLATION_SERVICE_BASE_URL}/health`;

const TRANSLATION_TRANSLATE_URL =
  `${TRANSLATION_SERVICE_BASE_URL}/translate`;

const OMNIVOICE_HEALTH_URL =
  `${OMNIVOICE_SERVICE_BASE_URL}/health`;

const OMNIVOICE_SPEAK_URL =
  `${OMNIVOICE_SERVICE_BASE_URL}/speak`;

const SPEECH_HEALTH_URL =
  `${SPEECH_SERVICE_BASE_URL}/health`;

const SPEECH_TRANSCRIBE_URL =
  `${SPEECH_SERVICE_BASE_URL}/transcribe`;


/* -------------------------------------------------------------------------- */
/* Shared reference-audio folder                                              */
/* -------------------------------------------------------------------------- */

/**
 * Next.js runs from:
 *
 *   <repository>/app
 *
 * This resolves to:
 *
 *   <repository>/ai-services/omnivoice/audio/Default
 */
const REFERENCE_AUDIO_FOLDER =
  path.resolve(
    process.cwd(),
    "..",
    "ai-services",
    "omnivoice",
    "audio",
    "Default",
  );


/* -------------------------------------------------------------------------- */
/* Conference language preparation                                            */
/* -------------------------------------------------------------------------- */

type ConferenceLanguagePreparation = {
  runtimeLanguage: string;

  /**
   * Audio and language hint used by Faster-Whisper.
   */
  speechAudio: string;
  speechLanguage?: string;

  /**
   * Language identifier used by the Translation service.
   */
  translationLanguage: string;

  /**
   * OmniVoice voice profile and provider language.
   */
  ttsVoice: string;
  omnivoiceLanguage: string;
};


const LANGUAGE_PREPARATION: Record<
  string,
  ConferenceLanguagePreparation
> = {
  auto: {
    runtimeLanguage: "auto",
    speechAudio: "pt_pt_m1.wav",
    speechLanguage: undefined,
    translationLanguage: "auto",
    ttsVoice: "pt_pt_m1",
    omnivoiceLanguage: "pt",
  },

  en: {
    runtimeLanguage: "en",
    speechAudio: "en_f1.wav",
    speechLanguage: "en",
    translationLanguage: "en",
    ttsVoice: "en_f1",
    omnivoiceLanguage: "en",
  },

  es: {
    runtimeLanguage: "es",
    speechAudio: "es_m1.wav",
    speechLanguage: "es",
    translationLanguage: "es",
    ttsVoice: "es_m1",
    omnivoiceLanguage: "es",
  },

  fr: {
    runtimeLanguage: "fr",
    speechAudio: "fr_f1.wav",
    speechLanguage: "fr",
    translationLanguage: "fr",
    ttsVoice: "fr_f1",
    omnivoiceLanguage: "fr",
  },

  de: {
    runtimeLanguage: "de",
    speechAudio: "de_f1.wav",
    speechLanguage: "de",
    translationLanguage: "de",
    ttsVoice: "de_f1",
    omnivoiceLanguage: "de",
  },

  it: {
    runtimeLanguage: "it",
    speechAudio: "it_m1.wav",
    speechLanguage: "it",
    translationLanguage: "it",
    ttsVoice: "it_m1",
    omnivoiceLanguage: "it",
  },

  nl: {
    runtimeLanguage: "nl",
    speechAudio: "nl_m1.wav",
    speechLanguage: "nl",
    translationLanguage: "nl",
    ttsVoice: "nl_m1",
    omnivoiceLanguage: "nl",
  },

  pt: {
    runtimeLanguage: "pt",
    speechAudio: "pt_pt_m1.wav",
    speechLanguage: "pt",
    translationLanguage: "pt",
    ttsVoice: "pt_pt_m1",
    omnivoiceLanguage: "pt",
  },

  "pt-BR": {
    runtimeLanguage: "pt-BR",
    speechAudio: "pt_pt_m1.wav",
    speechLanguage: "pt",
    translationLanguage: "pt-BR",
    ttsVoice: "pt_br_f2",
    omnivoiceLanguage: "pt",
  },

  "pt-PT": {
    runtimeLanguage: "pt-PT",
    speechAudio: "pt_pt_m1.wav",
    speechLanguage: "pt",
    translationLanguage: "pt-PT",
    ttsVoice: "pt_pt_m1",
    omnivoiceLanguage: "pt",
  },

  ar: {
    runtimeLanguage: "ar",
    speechAudio: "ar_m1.wav",
    speechLanguage: "ar",
    translationLanguage: "ar",
    ttsVoice: "ar_m1",
    omnivoiceLanguage: "arb",
  },

  da: {
    runtimeLanguage: "da",
    speechAudio: "da_m1.wav",
    speechLanguage: "da",
    translationLanguage: "da",
    ttsVoice: "da_m1",
    omnivoiceLanguage: "da",
  },

  el: {
    runtimeLanguage: "el",
    speechAudio: "el_m1.wav",
    speechLanguage: "el",
    translationLanguage: "el",
    ttsVoice: "el_m1",
    omnivoiceLanguage: "el",
  },

  fi: {
    runtimeLanguage: "fi",
    speechAudio: "fi_m1.wav",
    speechLanguage: "fi",
    translationLanguage: "fi",
    ttsVoice: "fi_m1",
    omnivoiceLanguage: "fi",
  },

  he: {
    runtimeLanguage: "he",
    speechAudio: "he_m1.wav",
    speechLanguage: "he",
    translationLanguage: "he",
    ttsVoice: "he_m1",
    omnivoiceLanguage: "he",
  },

  hi: {
    runtimeLanguage: "hi",
    speechAudio: "hi_m1.wav",
    speechLanguage: "hi",
    translationLanguage: "hi",
    ttsVoice: "hi_m1",
    omnivoiceLanguage: "hi",
  },

  ja: {
    runtimeLanguage: "ja",
    speechAudio: "ja_f1.wav",
    speechLanguage: "ja",
    translationLanguage: "ja",
    ttsVoice: "ja_f1",
    omnivoiceLanguage: "ja",
  },

  ko: {
    runtimeLanguage: "ko",
    speechAudio: "ko_f1.wav",
    speechLanguage: "ko",
    translationLanguage: "ko",
    ttsVoice: "ko_f1",
    omnivoiceLanguage: "ko",
  },

  ms: {
    runtimeLanguage: "ms",
    speechAudio: "ms_f1.wav",
    speechLanguage: "ms",
    translationLanguage: "ms",
    ttsVoice: "ms_f1",
    omnivoiceLanguage: "ms",
  },

  no: {
    runtimeLanguage: "no",
    speechAudio: "no_f1.wav",
    speechLanguage: "no",
    translationLanguage: "no",
    ttsVoice: "no_f1",
    omnivoiceLanguage: "no",
  },

  pl: {
    runtimeLanguage: "pl",
    speechAudio: "pl_m1.wav",
    speechLanguage: "pl",
    translationLanguage: "pl",
    ttsVoice: "pl_m1",
    omnivoiceLanguage: "pl",
  },

  ru: {
    runtimeLanguage: "ru",
    speechAudio: "ru_m1.wav",
    speechLanguage: "ru",
    translationLanguage: "ru",
    ttsVoice: "ru_m1",
    omnivoiceLanguage: "ru",
  },

  sv: {
    runtimeLanguage: "sv",
    speechAudio: "sv_f1.wav",
    speechLanguage: "sv",
    translationLanguage: "sv",
    ttsVoice: "sv_f1",
    omnivoiceLanguage: "sv",
  },

  sw: {
    runtimeLanguage: "sw",
    speechAudio: "sw_m1.wav",
    speechLanguage: "sw",
    translationLanguage: "sw",
    ttsVoice: "sw_m1",
    omnivoiceLanguage: "sw",
  },

  tr: {
    runtimeLanguage: "tr",
    speechAudio: "tr_m1.wav",
    speechLanguage: "tr",
    translationLanguage: "tr",
    ttsVoice: "tr_m1",
    omnivoiceLanguage: "tr",
  },

  zh: {
    runtimeLanguage: "zh",
    speechAudio: "zh_f1.wav",
    speechLanguage: "zh",
    translationLanguage: "zh",
    ttsVoice: "zh_f1",
    omnivoiceLanguage: "zh",
  },
};


/* -------------------------------------------------------------------------- */
/* Shared helpers                                                             */
/* -------------------------------------------------------------------------- */

type ServiceHealthResult = {
  reachable: boolean;
  responseOk: boolean;
  statusCode?: number;
  ready: boolean;
  modelLoaded?: boolean;
  payload?: unknown;
  error?: string;
};


async function parseServiceResponse(
  response: Response,
): Promise<unknown> {
  const responseText =
    await response.text();

  if (!responseText) {
    return {};
  }

  try {
    return JSON.parse(
      responseText,
    ) as unknown;
  } catch {
    return {
      detail: responseText,
    };
  }
}


function asRecord(
  value: unknown,
): Record<string, unknown> | null {
  if (
    typeof value !== "object" ||
    value === null
  ) {
    return null;
  }

  return value as Record<
    string,
    unknown
  >;
}


function normalizeRuntimeLanguage(
  value: string,
): string {
  const normalized =
    value
      .trim()
      .replace("_", "-");

  if (!normalized) {
    return "auto";
  }

  const lowered =
    normalized.toLowerCase();

  if (
    lowered === "auto" ||
    lowered === "undefined" ||
    lowered === "null"
  ) {
    return "auto";
  }

  if (lowered === "pt-br") {
    return "pt-BR";
  }

  if (lowered === "pt-pt") {
    return "pt-PT";
  }

  return lowered;
}


function getLanguagePreparation(
  language: string,
): ConferenceLanguagePreparation {
  const normalized =
    normalizeRuntimeLanguage(
      language,
    );

  const configuration =
    LANGUAGE_PREPARATION[
      normalized
    ];

  if (!configuration) {
    throw new Error(
      "No preparation configuration exists for "
      + `language '${normalized}'.`,
    );
  }

  return configuration;
}


function uniqueLanguages(
  languages: string[],
): string[] {
  const unique = new Set<string>();

  for (const language of languages) {
    const normalized =
      normalizeRuntimeLanguage(
        language,
      );

    if (normalized !== "auto") {
      unique.add(normalized);
    }
  }

  return Array.from(unique);
}


/* -------------------------------------------------------------------------- */
/* Translation                                                                */
/* -------------------------------------------------------------------------- */

type TranslationResponse = {
  translations: Record<string, string>;
  processing_ms?: number;
  workers_used?: number[];
};


function readTranslationReady(
  payload: unknown,
): boolean {
  const root = asRecord(payload);

  if (!root) {
    return false;
  }

  if (root.ready === true) {
    return true;
  }

  const data =
    asRecord(root.data);

  return data?.ready === true;
}


async function checkTranslationHealth():
Promise<ServiceHealthResult> {
  try {
    const response =
      await websocketFetch(
        TRANSLATION_HEALTH_URL,
        {
          method: "GET",
          cache: "no-store",
          signal:
            AbortSignal.timeout(
              10_000,
            ),
        },
      );

    const payload =
      await parseServiceResponse(
        response,
      );

    return {
      reachable: true,
      responseOk: response.ok,
      statusCode:
        response.status,
      ready:
        response.ok &&
        readTranslationReady(
          payload,
        ),
      payload,
    };
  } catch (error: unknown) {
    const message = error instanceof Error
      ? error.message
      : "Translation service unavailable.";
    const connectionError = `Translation health check failed at ${TRANSLATION_HEALTH_URL}: ${message}`;
    console.error("[Conference preparation]", connectionError);
    return {
      reachable: false,
      responseOk: false,
      ready: false,
      error: connectionError,
    };
  }
}


async function warmTranslation(
  targetConfigurations:
    ConferenceLanguagePreparation[],
  session: {
    id: string;
    name: string;
  },
): Promise<{
  skipped: boolean;
  sourceLanguage: string;
  targetLanguages: string[];
  runs: Array<{
    run: number;
    processingMs: number;
    serviceProcessingMs: number | null;
    workersUsed: number[];
    translations: Record<string, string>;
  }>;
  translations: Record<string, string>;
  totalMs: number;
}> {
  // The fixed warm-up sample is Portuguese, regardless of the session's
  // source setting (which may be "auto" until speech detection runs).
  const sourceLanguage = TRANSLATION_WARMUP_SOURCE_LANGUAGE;

  const targetLanguages =
    Array.from(
      new Set(
        targetConfigurations
          .map(
            (configuration) =>
              getTranslationCode(configuration.translationLanguage),
          )
          .filter(
            (language) =>
              language !==
              sourceLanguage,
          ),
      ),
    );

  if (
    targetLanguages.length === 0
  ) {
    return {
      skipped: true,
      sourceLanguage,
      targetLanguages: [],
      runs: [],
      translations: {},
      totalMs: 0,
    };
  }

  const startedAt =
    performance.now();

  const runs: Array<{
    run: number;
    processingMs: number;
    serviceProcessingMs: number | null;
    workersUsed: number[];
    translations: Record<string, string>;
  }> = [];

  let latestTranslations:
    Record<string, string> = {};

  for (
    let run = 1;
    run <= TRANSLATION_WARMUP_RUNS;
    run += 1
  ) {
    const requestStartedAt =
      performance.now();

    const response =
      await websocketFetch(
        TRANSLATION_TRANSLATE_URL,
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify({
            text:
              TRANSLATION_WARMUP_TEXT,
            source_language:
              sourceLanguage,
            target_languages:
              targetLanguages,
            session_id:
              session.id,
            session_name:
              session.name,
            run_id:
              `prepare-${session.id}`,
            chunk_sequence:
              run,
          }),
          cache: "no-store",
          signal:
            AbortSignal.timeout(
              180_000,
            ),
        },
      );

    const payload =
      await parseServiceResponse(
        response,
      );

    const processingMs =
      Math.round(
        performance.now() -
        requestStartedAt,
      );

    if (!response.ok) {
      throw new Error(
        `Translation warm-up failed (${response.status}): `
        + JSON.stringify(
          payload,
        ),
      );
    }

    const root =
      asRecord(payload);

    const translations =
      asRecord(
        root?.translations,
      ) as Record<
        string,
        string
      > | null;

    latestTranslations =
      translations ?? {};

    const workersUsed =
      root?.workers_used;

    runs.push({
      run,

      processingMs,

      serviceProcessingMs:
        typeof root?.processing_ms ===
        "number"
          ? root.processing_ms
          : null,

      workersUsed:
        Array.isArray(
          workersUsed,
        )
          ? workersUsed.filter(
              (
                worker,
              ): worker is number =>
                typeof worker ===
                "number",
            )
          : [],

      translations:
        latestTranslations,
    });
  }

  return {
    skipped: false,
    sourceLanguage,
    targetLanguages,
    runs,
    translations:
      latestTranslations,
    totalMs:
      Math.round(
        performance.now() -
        startedAt,
      ),
  };
}


/* -------------------------------------------------------------------------- */
/* OmniVoice                                                                  */
/* -------------------------------------------------------------------------- */

function readOmniVoiceReady(
  payload: unknown,
): boolean {
  const root = asRecord(payload);

  if (!root) {
    return false;
  }

  if (
    root.ready === true ||
    root.status === "ready"
  ) {
    return true;
  }

  const data =
    asRecord(root.data);

  if (
    data?.ready === true ||
    data?.status === "ready" ||
    data?.status === "healthy"
  ) {
    return true;
  }

  /*
   * Some provider health endpoints return HTTP 200
   * without an explicit ready flag. Reachability plus
   * successful synthesis is verified separately.
   */
  return false;
}


async function checkOmniVoiceHealth():
Promise<ServiceHealthResult> {
  try {
    const response =
      await websocketFetch(
        OMNIVOICE_HEALTH_URL,
        {
          method: "GET",
          cache: "no-store",
          signal:
            AbortSignal.timeout(
              10_000,
            ),
        },
      );

    const payload =
      await parseServiceResponse(
        response,
      );

    return {
      reachable: true,
      responseOk: response.ok,
      statusCode:
        response.status,
      ready:
        response.ok &&
        (
          readOmniVoiceReady(
            payload,
          ) ||
          true
        ),
      payload,
    };
  } catch (error: unknown) {
    return {
      reachable: false,
      responseOk: false,
      ready: false,
      error:
        error instanceof Error
          ? error.message
          : "OmniVoice service unavailable.",
    };
  }
}


async function warmOmniVoice(
  targetConfigurations:
    ConferenceLanguagePreparation[],
  translatedWarmupText:
    Record<string, string>,
  sourceConfiguration:
    ConferenceLanguagePreparation,
  session: {
    id: string;
    name: string;
  },
): Promise<{
  skipped: boolean;
  voices: string[];
  languages: string[];
  runsPerVoice: number;
  requests: Array<{
    language: string;
    voice: string;
    run: number;
    processingMs: number;
    payload: unknown;
  }>;
  totalMs: number;
}> {
  const uniqueVoiceConfigurations =
    Array.from(
      new Map(
        targetConfigurations.map(
          (configuration) => [
            configuration.ttsVoice,
            configuration,
          ],
        ),
      ).values(),
    );

  if (
    uniqueVoiceConfigurations.length ===
    0
  ) {
    return {
      skipped: true,
      voices: [],
      languages: [],
      runsPerVoice:
        OMNIVOICE_WARMUP_RUNS,
      requests: [],
      totalMs: 0,
    };
  }

  const startedAt =
    performance.now();

  const requests: Array<{
    language: string;
    voice: string;
    run: number;
    processingMs: number;
    payload: unknown;
  }> = [];

  for (
    const configuration of
    uniqueVoiceConfigurations
  ) {
    const translatedText =
      translatedWarmupText[
        configuration
          .translationLanguage
      ];

    const warmupText =
      translatedText?.trim() ||
      (
        configuration
          .translationLanguage ===
        sourceConfiguration
          .translationLanguage
          ? TRANSLATION_WARMUP_TEXT
          : "LiveTranslate conference voice preparation."
      );

    for (
      let run = 1;
      run <= OMNIVOICE_WARMUP_RUNS;
      run += 1
    ) {
      const requestStartedAt =
        performance.now();

      const response =
        await websocketFetch(
          OMNIVOICE_SPEAK_URL,
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
            body: JSON.stringify({
              text: warmupText,
              language:
                configuration
                  .runtimeLanguage,
              provider:
                "omnivoice",
              model:
                OMNIVOICE_MODEL,
              voice:
                configuration.ttsVoice,
              session_id:
                session.id,
              session_name:
                session.name,
              run_id:
                `prepare-${session.id}`,
              chunk_sequence:
                run,
            }),
            cache: "no-store",
            signal:
              AbortSignal.timeout(
                180_000,
              ),
          },
        );

      const payload =
        await parseServiceResponse(
          response,
        );

      const processingMs =
        Math.round(
          performance.now() -
          requestStartedAt,
        );

      if (!response.ok) {
        throw new Error(
          `OmniVoice warm-up failed for voice '${configuration.ttsVoice}' `
          + `(${response.status}): `
          + JSON.stringify(
            payload,
          ),
        );
      }

      requests.push({
        language:
          configuration
            .runtimeLanguage,
        voice:
          configuration.ttsVoice,
        run,
        processingMs,
        payload,
      });
    }
  }

  return {
    skipped: false,
    voices:
      uniqueVoiceConfigurations.map(
        (configuration) =>
          configuration.ttsVoice,
      ),
    languages:
      uniqueVoiceConfigurations.map(
        (configuration) =>
          configuration
            .runtimeLanguage,
      ),
    runsPerVoice:
      OMNIVOICE_WARMUP_RUNS,
    requests,
    totalMs:
      Math.round(
        performance.now() -
        startedAt,
      ),
  };
}


/* -------------------------------------------------------------------------- */
/* Speech                                                                     */
/* -------------------------------------------------------------------------- */

function readSpeechModelLoaded(
  payload: unknown,
): boolean {
  const root = asRecord(payload);

  if (!root) {
    return false;
  }

  if (
    root.model_loaded === true ||
    root.modelLoaded === true
  ) {
    return true;
  }

  const data =
    asRecord(root.data);

  return (
    data?.model_loaded === true ||
    data?.modelLoaded === true
  );
}


async function checkSpeechHealth():
Promise<ServiceHealthResult> {
  try {
    const response =
      await websocketFetch(
        SPEECH_HEALTH_URL,
        {
          method: "GET",
          cache: "no-store",
          signal:
            AbortSignal.timeout(
              10_000,
            ),
        },
      );

    const payload =
      await parseServiceResponse(
        response,
      );

    const modelLoaded =
      readSpeechModelLoaded(
        payload,
      );

    return {
      reachable: true,
      responseOk: response.ok,
      statusCode:
        response.status,
      ready:
        response.ok &&
        modelLoaded,
      modelLoaded,
      payload,
    };
  } catch (error: unknown) {
    return {
      reachable: false,
      responseOk: false,
      ready: false,
      modelLoaded: false,
      error:
        error instanceof Error
          ? error.message
          : "Speech service unavailable.",
    };
  }
}


async function warmSpeech(
  configuration:
    ConferenceLanguagePreparation,
  session: {
    id: string;
    name: string;
  },
): Promise<{
  runs: Array<{
    run: number;
    processingMs: number;
    audioFile: string;
    speechLanguage: string | null;
    transcript?: string;
    payload: unknown;
  }>;
  totalMs: number;
}> {
  const audioPath =
    path.resolve(
      REFERENCE_AUDIO_FOLDER,
      configuration.speechAudio,
    );

  const relativePath =
    path.relative(
      REFERENCE_AUDIO_FOLDER,
      audioPath,
    );

  if (
    relativePath.startsWith("..") ||
    path.isAbsolute(
      relativePath,
    )
  ) {
    throw new Error(
      "Speech warm-up audio escaped "
      + "the configured reference folder.",
    );
  }

  let audioBuffer: Buffer;

  try {
    audioBuffer =
      await fs.readFile(
        audioPath,
      );
  } catch (error: unknown) {
    throw new Error(
      `Unable to read Speech warm-up audio '${audioPath}': `
      + (
        error instanceof Error
          ? error.message
          : "Unknown file error."
      ),
    );
  }

  if (audioBuffer.length === 0) {
    throw new Error(
      "Speech warm-up audio is empty: "
      + audioPath,
    );
  }

  const audioArrayBuffer =
    new ArrayBuffer(
      audioBuffer.byteLength,
    );

  const audioBytes =
    new Uint8Array(
      audioArrayBuffer,
    );

  audioBytes.set(
    audioBuffer,
  );

  const startedAt =
    performance.now();

  const runs: Array<{
    run: number;
    processingMs: number;
    audioFile: string;
    speechLanguage: string | null;
    transcript?: string;
    payload: unknown;
  }> = [];

  for (
    let run = 1;
    run <= SPEECH_WARMUP_RUNS;
    run += 1
  ) {
    const formData =
      new FormData();

    formData.append(
      "audio",
      new Blob(
        [audioArrayBuffer.slice(0)],
        {
          type: "audio/wav",
        },
      ),
      configuration.speechAudio,
    );

    if (
      configuration.speechLanguage
    ) {
      formData.append(
        "language",
        configuration.speechLanguage,
      );
    }

    formData.append(
      "session_id",
      session.id,
    );

    formData.append(
      "session_name",
      session.name,
    );

    formData.append(
      "run_id",
      `prepare-${session.id}`,
    );

    formData.append(
      "chunk_sequence",
      String(run),
    );

    const requestStartedAt =
      performance.now();

    const response =
      await websocketFetch(
        SPEECH_TRANSCRIBE_URL,
        {
          method: "POST",
          body: formData,
          cache: "no-store",
          signal:
            AbortSignal.timeout(
              180_000,
            ),
        },
      );

    const payload =
      await parseServiceResponse(
        response,
      );

    const processingMs =
      Math.round(
        performance.now() -
        requestStartedAt,
      );

    if (!response.ok) {
      throw new Error(
        `Speech warm-up failed (${response.status}): `
        + JSON.stringify(
          payload,
        ),
      );
    }

    const root =
      asRecord(payload);

    const data =
      asRecord(root?.data);

    runs.push({
      run,
      processingMs,
      audioFile:
        configuration.speechAudio,
      speechLanguage:
        configuration.speechLanguage ??
        null,
      transcript:
        typeof data?.transcript ===
        "string"
          ? data.transcript
          : undefined,
      payload,
    });
  }

  return {
    runs,
    totalMs:
      Math.round(
        performance.now() -
        startedAt,
      ),
  };
}


/* -------------------------------------------------------------------------- */
/* Prepare conference                                                         */
/* -------------------------------------------------------------------------- */

export async function POST(
  _request: NextRequest,
  {
    params,
  }: {
    params: {
      id: string;
    };
  },
) {
  const preparationStartedAt =
    performance.now();

  try {
    const { requireAuth } =
      await import(
        "@/lib/auth-guard"
      );

    const denied =
      await requireAuth();

    if (denied) {
      return denied;
    }

    const sessionId =
      params?.id?.trim();

    if (!sessionId) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Session ID is required.",
        },
        {
          status: 400,
        },
      );
    }

    const session =
      await prisma.session.findUnique({
        where: {
          id: sessionId,
        },
        select: {
          id: true,
          name: true,
          status: true,
          sourceLanguage: true,
          availableLanguages: true,
        },
      });

    if (!session) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Session was not found.",
        },
        {
          status: 404,
        },
      );
    }

    if (
      session.status !== "active"
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Only active sessions can be prepared.",
        },
        {
          status: 409,
        },
      );
    }

    const sourceConfiguration =
      getLanguagePreparation(
        session.sourceLanguage,
      );

    const listenerLanguages =
      uniqueLanguages(
        session.availableLanguages,
      );

    const targetConfigurations =
      listenerLanguages.map(
        getLanguagePreparation,
      );

    const runId =
      `prepare-${session.id}`;


    /* ---------------------------------------------------------------------- */
    /* 1. Translation                                                        */
    /* ---------------------------------------------------------------------- */

    const translationHealthBefore =
      await checkTranslationHealth();

    if (
      !translationHealthBefore.reachable
    ) {
      return NextResponse.json(
        {
          success: false,
          status:
            "translation_not_running",
          error:
            translationHealthBefore.error ??
            "Translation service is not running.",
          services: {
            translation: {
              status: "stopped",
              running: false,
              ready: false,
              warmed: false,
              endpoint:
                TRANSLATION_SERVICE_BASE_URL,
            },
          },
        },
        {
          status: 503,
        },
      );
    }

    if (
      !translationHealthBefore
        .responseOk ||
      !translationHealthBefore.ready
    ) {
      return NextResponse.json(
        {
          success: false,
          status:
            "translation_not_ready",
          services: {
            translation: {
              status: "not_ready",
              running: true,
              ready: false,
              warmed: false,
              endpoint:
                TRANSLATION_SERVICE_BASE_URL,
              health:
                translationHealthBefore
                  .payload,
            },
          },
        },
        {
          status: 503,
        },
      );
    }

    const translationWarmup =
      await warmTranslation(
        targetConfigurations,
        {
          id: session.id,
          name: session.name,
        },
      );

    const translationHealthAfter =
      await checkTranslationHealth();

    if (
      !translationHealthAfter
        .reachable ||
      !translationHealthAfter
        .responseOk ||
      !translationHealthAfter.ready
    ) {
      return NextResponse.json(
        {
          success: false,
          status:
            "translation_verification_failed",
          services: {
            translation: {
              status: "not_ready",
              running:
                translationHealthAfter
                  .reachable,
              ready: false,
              warmed: true,
              endpoint:
                TRANSLATION_SERVICE_BASE_URL,
              warmup:
                translationWarmup,
              healthBefore:
                translationHealthBefore
                  .payload,
              healthAfter:
                translationHealthAfter
                  .payload,
              error:
                translationHealthAfter
                  .error,
            },
          },
        },
        {
          status: 503,
        },
      );
    }


    /* ---------------------------------------------------------------------- */
    /* 2. OmniVoice                                                          */
    /* ---------------------------------------------------------------------- */

    const omnivoiceHealthBefore =
      await checkOmniVoiceHealth();

    if (
      !omnivoiceHealthBefore.reachable
    ) {
      return NextResponse.json(
        {
          success: false,
          status:
            "omnivoice_not_running",
          error:
            omnivoiceHealthBefore.error ??
            "OmniVoice service is not running.",
          services: {
            translation: {
              status: "ready",
              running: true,
              ready: true,
              warmed: true,
              warmup:
                translationWarmup,
            },
            omnivoice: {
              status: "stopped",
              running: false,
              ready: false,
              warmed: false,
              endpoint:
                OMNIVOICE_SERVICE_BASE_URL,
            },
          },
        },
        {
          status: 503,
        },
      );
    }

    if (
      !omnivoiceHealthBefore
        .responseOk
    ) {
      return NextResponse.json(
        {
          success: false,
          status:
            "omnivoice_not_ready",
          services: {
            translation: {
              status: "ready",
              running: true,
              ready: true,
              warmed: true,
              warmup:
                translationWarmup,
            },
            omnivoice: {
              status: "not_ready",
              running: true,
              ready: false,
              warmed: false,
              endpoint:
                OMNIVOICE_SERVICE_BASE_URL,
              health:
                omnivoiceHealthBefore
                  .payload,
            },
          },
        },
        {
          status: 503,
        },
      );
    }

    const omnivoiceWarmup =
      await warmOmniVoice(
        targetConfigurations,
        translationWarmup
          .translations,
        sourceConfiguration,
        {
          id: session.id,
          name: session.name,
        },
      );

    const omnivoiceHealthAfter =
      await checkOmniVoiceHealth();

    if (
      !omnivoiceHealthAfter
        .reachable ||
      !omnivoiceHealthAfter
        .responseOk
    ) {
      return NextResponse.json(
        {
          success: false,
          status:
            "omnivoice_verification_failed",
          services: {
            translation: {
              status: "ready",
              running: true,
              ready: true,
              warmed: true,
              warmup:
                translationWarmup,
            },
            omnivoice: {
              status: "not_ready",
              running:
                omnivoiceHealthAfter
                  .reachable,
              ready: false,
              warmed: true,
              endpoint:
                OMNIVOICE_SERVICE_BASE_URL,
              warmup:
                omnivoiceWarmup,
              healthBefore:
                omnivoiceHealthBefore
                  .payload,
              healthAfter:
                omnivoiceHealthAfter
                  .payload,
              error:
                omnivoiceHealthAfter
                  .error,
            },
          },
        },
        {
          status: 503,
        },
      );
    }


    /* ---------------------------------------------------------------------- */
    /* 3. Speech — intentionally last                                         */
    /* ---------------------------------------------------------------------- */

    const speechHealthBefore =
      await checkSpeechHealth();

    if (!speechHealthBefore.reachable) {
      return NextResponse.json(
        {
          success: false,
          status:
            "speech_not_running",
          error:
            speechHealthBefore.error ??
            "Speech service is not running.",
          services: {
            translation: {
              status: "ready",
              running: true,
              ready: true,
              warmed: true,
              warmup:
                translationWarmup,
            },
            omnivoice: {
              status: "ready",
              running: true,
              ready: true,
              warmed: true,
              warmup:
                omnivoiceWarmup,
            },
            speech: {
              status: "stopped",
              running: false,
              ready: false,
              warmed: false,
              endpoint:
                SPEECH_SERVICE_BASE_URL,
            },
          },
        },
        {
          status: 503,
        },
      );
    }

    if (!speechHealthBefore.responseOk) {
      return NextResponse.json(
        {
          success: false,
          status:
            "speech_not_ready",
          services: {
            translation: {
              status: "ready",
              running: true,
              ready: true,
              warmed: true,
              warmup:
                translationWarmup,
            },
            omnivoice: {
              status: "ready",
              running: true,
              ready: true,
              warmed: true,
              warmup:
                omnivoiceWarmup,
            },
            speech: {
              status: "not_ready",
              running: true,
              ready: false,
              warmed: false,
              endpoint:
                SPEECH_SERVICE_BASE_URL,
              health:
                speechHealthBefore
                  .payload,
            },
          },
        },
        {
          status: 503,
        },
      );
    }

    const speechWarmup =
      await warmSpeech(
        sourceConfiguration,
        {
          id: session.id,
          name: session.name,
        },
      );

    const speechHealthAfter =
      await checkSpeechHealth();

    if (
      !speechHealthAfter.reachable ||
      !speechHealthAfter.responseOk ||
      !speechHealthAfter.modelLoaded
    ) {
      return NextResponse.json(
        {
          success: false,
          status:
            "speech_verification_failed",
          services: {
            translation: {
              status: "ready",
              running: true,
              ready: true,
              warmed: true,
              warmup:
                translationWarmup,
            },
            omnivoice: {
              status: "ready",
              running: true,
              ready: true,
              warmed: true,
              warmup:
                omnivoiceWarmup,
            },
            speech: {
              status: "not_ready",
              running:
                speechHealthAfter
                  .reachable,
              ready: false,
              warmed: true,
              modelLoaded:
                speechHealthAfter
                  .modelLoaded ??
                false,
              endpoint:
                SPEECH_SERVICE_BASE_URL,
              warmup:
                speechWarmup,
              healthBefore:
                speechHealthBefore
                  .payload,
              healthAfter:
                speechHealthAfter
                  .payload,
              error:
                speechHealthAfter
                  .error,
            },
          },
        },
        {
          status: 503,
        },
      );
    }


    /* ---------------------------------------------------------------------- */
    /* Ready                                                                  */
    /* ---------------------------------------------------------------------- */

    const totalMs =
      Math.round(
        performance.now() -
        preparationStartedAt,
      );

    const translationLastRunMs =
      translationWarmup.runs.at(-1)?.processingMs ??
      null;

    const omnivoiceLastRunMsByVoice =
      Object.fromEntries(
        omnivoiceWarmup.voices.map(
          (voice) => {
            const lastRequest =
              [...omnivoiceWarmup.requests]
                .reverse()
                .find(
                  (request) =>
                    request.voice === voice,
                );

            return [
              voice,
              lastRequest?.processingMs ?? null,
            ];
          },
        ),
      ) as Record<string, number | null>;

    const omnivoiceHotLatencies =
      Object.values(
        omnivoiceLastRunMsByVoice,
      ).filter(
        (value): value is number =>
          typeof value === "number",
      );

    const omnivoiceAverageLastRunMs =
      omnivoiceHotLatencies.length > 0
        ? Math.round(
            omnivoiceHotLatencies.reduce(
              (total, value) => total + value,
              0,
            ) / omnivoiceHotLatencies.length,
          )
        : null;

    const speechLastRunMs =
      speechWarmup.runs.at(-1)?.processingMs ??
      null;

    return NextResponse.json({
      success: true,
      status: "ready",
      session: {
        id: session.id,
        name: session.name,
        sourceLanguage:
          sourceConfiguration
            .runtimeLanguage,
        availableLanguages:
          listenerLanguages,
      },
      runId,
      totalMs,
      performance: {
        translationLastRunMs,
        omnivoiceLastRunMsByVoice,
        omnivoiceAverageLastRunMs,
        speechLastRunMs,
      },
      services: {
        translation: {
          status: "ready",
          running: true,
          ready: true,
          warmed: true,
          lastRunMs:
            translationLastRunMs,
          endpoint:
            TRANSLATION_SERVICE_BASE_URL,
          configuration: {
            sourceLanguage:
              sourceConfiguration
                .translationLanguage,
            targetLanguages:
              translationWarmup
                .targetLanguages,
            warmupRuns:
              TRANSLATION_WARMUP_RUNS,
          },
          warmup:
            translationWarmup,
          healthBefore:
            translationHealthBefore
              .payload,
          healthAfter:
            translationHealthAfter
              .payload,
        },

        omnivoice: {
          status: "ready",
          running: true,
          ready: true,
          warmed: true,
          lastRunMsByVoice:
            omnivoiceLastRunMsByVoice,
          averageLastRunMs:
            omnivoiceAverageLastRunMs,
          endpoint:
            OMNIVOICE_SERVICE_BASE_URL,
          configuration: {
            languages:
              omnivoiceWarmup
                .languages,
            voices:
              omnivoiceWarmup
                .voices,
            warmupRunsPerVoice:
              OMNIVOICE_WARMUP_RUNS,
          },
          warmup:
            omnivoiceWarmup,
          healthBefore:
            omnivoiceHealthBefore
              .payload,
          healthAfter:
            omnivoiceHealthAfter
              .payload,
        },

        speech: {
          status: "ready",
          running: true,
          ready: true,
          warmed: true,
          lastRunMs:
            speechLastRunMs,
          wasModelLoaded:
            speechHealthBefore
              .modelLoaded ??
            false,
          modelLoaded:
            speechHealthAfter
              .modelLoaded ??
            false,
          endpoint:
            SPEECH_SERVICE_BASE_URL,
          configuration: {
            runtimeLanguage:
              sourceConfiguration
                .runtimeLanguage,
            speechAudio:
              sourceConfiguration
                .speechAudio,
            speechLanguage:
              sourceConfiguration
                .speechLanguage ??
              null,
            warmupRuns:
              SPEECH_WARMUP_RUNS,
          },
          warmup:
            speechWarmup,
          healthBefore:
            speechHealthBefore
              .payload,
          healthAfter:
            speechHealthAfter
              .payload,
        },
      },
    });
  } catch (error: unknown) {
    console.error(
      "Conference preparation failed:",
      error,
    );

    return NextResponse.json(
      {
        success: false,
        status: "failed",
        error:
          error instanceof Error
            ? error.message
            : "Conference preparation failed.",
      },
      {
        status: 500,
      },
    );
  }
}
