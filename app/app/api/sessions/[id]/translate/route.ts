import { websocketFetch } from "@/lib/websocket/transport";
export const dynamic =
  "force-dynamic";

export const runtime =
  "nodejs";

import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  SUPPORTED_LANGUAGES,
} from "@/lib/constants";

import {
  getLanguage,
  getTranslationCode,
} from "@/app/runtime/language-registry";

import {
  synthesizeMany,
  type RuntimeTTSResult,
} from "@/app/runtime/tts-runtime";

import {
  cleanFillers,
  isOnlyFillers,
} from "@/lib/text-cleanup";

import {
  getTTSProviderUrl,
} from "@/lib/tts-service";

import {
  sessionStore,
} from "@/lib/session-store";

import {
  translateForLanguages,
} from "@/lib/translation-service";

import {
  createBenchmark,
  markBenchmark,
  finishBenchmark,
  type PipelineBenchmark,
} from "@/app/runtime/pipeline-benchmark";

import {
  writeBenchmark,
} from "@/app/runtime/benchmark-writer";


type SupportedLanguage =
  (typeof SUPPORTED_LANGUAGES)[number];

type SupportedLanguageCode =
  SupportedLanguage["code"];

type TargetLanguage = {
  code: SupportedLanguageCode;

  name: SupportedLanguage["name"];
};

type TranslateRequestBody = {
  text?: unknown;

  sourceLanguage?: unknown;

  sessionName?: unknown;

  runId?: unknown;

  chunkSequence?: unknown;
};

type TranslationResult = {
  code: string;

  text: string;
};

type TTSJob = {
  text: string;

  language: string;

  voice: string;
};

type TTSBroadcastResult = {
  language: string;

  provider: string;

  model: string;

  voice: string;

  audioBytes: number;

  processingMs: number;
};

/* -------------------------------------------------------------------------- */
/* Benchmark helpers                                                          */
/* -------------------------------------------------------------------------- */

function countListeners(
  listeners: Record<string, number>,
): number {
  return Object.values(
    listeners,
  ).reduce(
    (total, count) => total + count,
    0,
  );
}

function initializeBenchmark(
  benchmark: PipelineBenchmark,
  {
    sessionId,
    sessionName,
    chunkSequence,
    sourceLanguage,
    listenerCounts,
    voiceListenerCounts,
    targetLanguages,
  }: {
    sessionId: string;
    sessionName?: string;
    chunkSequence?: number;
    sourceLanguage: string;
    listenerCounts: Record<string, number>;
    voiceListenerCounts: Record<string, number>;
    targetLanguages: TargetLanguage[];
  },
): void {

  benchmark.runtime.sessionId =
    sessionId;

  benchmark.runtime.sessionName =
    sessionName;

  benchmark.runtime.chunkSequence =
    chunkSequence;

  benchmark.runtime.sourceLanguage =
    sourceLanguage;

  benchmark.runtime.listenersByLanguage =
    listenerCounts;

  benchmark.runtime.voiceListenersByLanguage =
    voiceListenerCounts;

  benchmark.runtime.totalListeners =
    countListeners(
      listenerCounts,
    );

  benchmark.runtime.voiceListeners =
    countListeners(
      voiceListenerCounts,
    );

  benchmark.runtime.textListeners =
    Math.max(
      0,
      benchmark.runtime.totalListeners -
        benchmark.runtime.voiceListeners,
    );

  benchmark.runtime.translatedLanguages =
    targetLanguages.map(
      (language) => language.code,
    );

  benchmark.runtime.translatedLanguageCount =
    targetLanguages.length;
}

/* -------------------------------------------------------------------------- */
/* Request normalization                                                      */
/* -------------------------------------------------------------------------- */

function normalizeOptionalString(
  value: unknown,
): string | undefined {
  if (
    typeof value !==
    "string"
  ) {
    return undefined;
  }

  const normalized =
    value.trim();

  return normalized.length > 0
    ? normalized
    : undefined;
}


function normalizeChunkSequence(
  value: unknown,
): number | undefined {
  if (
    typeof value ===
      "number" &&
    Number.isInteger(
      value,
    ) &&
    value >= 1
  ) {
    return value;
  }

  return undefined;
}


function isSupportedLanguageCode(
  value: string,
): value is SupportedLanguageCode {
  return SUPPORTED_LANGUAGES.some(
    (language) =>
      language.code ===
      value,
  );
}


/* -------------------------------------------------------------------------- */
/* Translation targets                                                        */
/* -------------------------------------------------------------------------- */

function getTargetLanguages(
  sessionId: string,
  sourceLanguage: string,
): TargetLanguage[] {
  const activeLanguageCodes =
    sessionStore
      .getActiveListenerLanguages(
        sessionId,
      );

  const targetLanguages:
    TargetLanguage[] = [];

  for (
    const languageCode
    of activeLanguageCodes
  ) {
    if (
      languageCode ===
      sourceLanguage
    ) {
      continue;
    }

    if (
      !isSupportedLanguageCode(
        languageCode,
      )
    ) {
      console.warn(
        "[Runtime] Ignoring unsupported listener language.",
        {
          sessionId,
          languageCode,
        },
      );

      continue;
    }

    const language =
      SUPPORTED_LANGUAGES.find(
        (item) =>
          item.code ===
          languageCode,
      );

    if (!language) {
      continue;
    }

    targetLanguages.push({
      code:
        language.code,

      name:
        language.name,
    });
  }

  return targetLanguages;
}


/* -------------------------------------------------------------------------- */
/* Audio helpers                                                              */
/* -------------------------------------------------------------------------- */

function resolveAudioUrl(
  audioUrl: string,
  providerUrl: string,
): string {
  return new URL(
    audioUrl,
    `${providerUrl}/`,
  ).toString();
}


function resolveAudioFormat(
  audioUrl: string,
  contentType: string | null,
): string {
  const normalizedContentType =
    contentType
      ?.toLowerCase() ??
    "";

  if (
    normalizedContentType.includes(
      "mpeg",
    )
  ) {
    return "mp3";
  }

  if (
    normalizedContentType.includes(
      "ogg",
    )
  ) {
    return "ogg";
  }

  if (
    normalizedContentType.includes(
      "webm",
    )
  ) {
    return "webm";
  }

  if (
    normalizedContentType.includes(
      "wav",
    )
  ) {
    return "wav";
  }

  try {
    const pathname =
      new URL(
        audioUrl,
      ).pathname.toLowerCase();

    if (
      pathname.endsWith(
        ".mp3",
      )
    ) {
      return "mp3";
    }

    if (
      pathname.endsWith(
        ".ogg",
      )
    ) {
      return "ogg";
    }

    if (
      pathname.endsWith(
        ".webm",
      )
    ) {
      return "webm";
    }
  } catch {
    /*
     * Current local TTS providers
     * generate WAV audio by default.
     */
  }

  return "wav";
}


async function retrieveAudio(
  audioUrl: string,
  provider: string,
): Promise<{
  audioBase64: string;

  format: string;

  audioBytes: number;
}> {
  const providerUrl =
    getTTSProviderUrl(
      provider,
    );

  const resolvedAudioUrl =
    resolveAudioUrl(
      audioUrl,
      providerUrl,
    );

  const response =
    await websocketFetch(
      resolvedAudioUrl,
      {
        cache:
          "no-store",
      },
    );

  if (!response.ok) {
    const errorBody =
      await response
        .text()
        .catch(
          () => "",
        );

    throw new Error(
      "Unable to retrieve generated TTS audio " +
        `(${response.status}). ${errorBody}`,
    );
  }

  const audioBuffer =
    await response.arrayBuffer();

  if (
    audioBuffer.byteLength ===
    0
  ) {
    throw new Error(
      "Generated TTS audio was empty.",
    );
  }

  return {
    audioBase64:
      Buffer
        .from(
          audioBuffer,
        )
        .toString(
          "base64",
        ),

    format:
      resolveAudioFormat(
        resolvedAudioUrl,
        response.headers.get(
          "content-type",
        ),
      ),

    audioBytes:
      audioBuffer.byteLength,
  };
}


/* -------------------------------------------------------------------------- */
/* TTS job construction                                                      */
/* -------------------------------------------------------------------------- */

function buildTTSJobs(
  sessionId: string,
  textByLanguage:
    Record<string, string>,
): TTSJob[] {
  const activeVoiceLanguages =
    sessionStore
      .getActiveVoiceLanguages(
        sessionId,
      );

  const jobs: TTSJob[] = [];

  for (
    const languageCode
    of activeVoiceLanguages
  ) {
    const translatedText =
      textByLanguage[
        languageCode
      ];

    if (!translatedText) {
      continue;
    }

    const cleanedText =
      cleanFillers(
        translatedText,
      );

    if (
      !cleanedText ||
      isOnlyFillers(
        translatedText,
      )
    ) {
      continue;
    }

    const runtimeLanguage =
      getLanguage(
        languageCode,
      );

    if (
      !runtimeLanguage
    ) {
      console.warn(
        "[Runtime TTS] Unsupported voice language.",
        {
          sessionId,
          languageCode,
        },
      );

      continue;
    }

    if (
      !runtimeLanguage.voice
    ) {
      console.warn(
        "[Runtime TTS] No voice configured for language.",
        {
          sessionId,
          languageCode,

          provider:
            runtimeLanguage.provider,
        },
      );

      continue;
    }

    jobs.push({
      text:
        cleanedText,

      language:
        runtimeLanguage.code,

      voice:
        runtimeLanguage.voice,
    });
  }

  return jobs;
}


/* -------------------------------------------------------------------------- */
/* TTS broadcasting                                                          */
/* -------------------------------------------------------------------------- */

async function broadcastGeneratedAudio(
  {
    sessionId,
    sessionName,
    runId,
    chunkSequence,
    timestamp,
    text,
    fallbackVoice,
    result,
  }: {
    sessionId: string;

    sessionName?: string;

    runId?: string;

    chunkSequence?: number;

    timestamp: string;

    text: string;

    fallbackVoice: string;

    result: RuntimeTTSResult;
  },
): Promise<TTSBroadcastResult> {
const voice =
  result.voice ??
  fallbackVoice;

/* --------------------------------------------------------
 * Download generated audio
 * ------------------------------------------------------ */

const downloadStartedAt =
  performance.now();

const audio =
  await retrieveAudio(
    result.audio_url,
    result.provider,
  );

const downloadMs =
  Math.round(
    (
      performance.now() -
      downloadStartedAt
    ) * 100,
  ) / 100;

  const broadcastStartedAt =
  performance.now();

  sessionStore.broadcastVoice(
    sessionId,
    result.language,
    {
      type:
        "tts_audio",

      audio:
        audio.audioBase64,

      format:
        audio.format,

      text,

      language:
        result.language,

      provider:
        result.provider,

      model:
        result.model,

      voice,

      processingMs:
        result.processingMs,

      timestamp,

      sessionId,

      sessionName,

      runId,

      chunkSequence,
    },
  );

  const broadcastMs =
  Math.round(
    (
      performance.now() -
      broadcastStartedAt
    ) * 100,
  ) / 100;

  console.info(
  "[Runtime Benchmark][Broadcast]",
  {
    language:
      result.language,

    provider:
      result.provider,

    model:
      result.model,

    voice,

    downloadMs,

    broadcastMs,

    processingMs:
      result.processingMs,

    audioBytes:
      audio.audioBytes,
  },
);

  return {
    language:
      result.language,

    provider:
      result.provider,

    model:
      result.model,

    voice,

    audioBytes:
      audio.audioBytes,

    processingMs:
      result.processingMs,
  };
}


async function synthesizeAndBroadcastTTS(
  {
    sessionId,
    sessionName,
    runId,
    chunkSequence,
    timestamp,
    textByLanguage,
  }: {
    sessionId: string;

    sessionName?: string;

    runId?: string;

    chunkSequence?: number;

    timestamp: string;

    textByLanguage:
      Record<string, string>;
  },
): Promise<{
  requestedLanguages: string[];

  completed: TTSBroadcastResult[];

  totalMs: number;
}> {
const startedAt =
  performance.now();

/* --------------------------------------------------------
 * Build TTS jobs
 * ------------------------------------------------------ */

const buildJobsStartedAt =
  performance.now();

const jobs =
  buildTTSJobs(
    sessionId,
    textByLanguage,
  );

const buildJobsMs =
  Math.round(
    (performance.now() -
      buildJobsStartedAt) *
      100,
  ) / 100;

  if (
    jobs.length ===
    0
  ) {
    return {
      requestedLanguages: [],

      completed: [],

      totalMs: 0,
    };
  }

  /*
   * tts-runtime.ts now owns:
   *
   * - provider/model selection
   * - independent WebSocket requests
   * - preserving the original language order
   */
const synthesisStartedAt =
  performance.now();

const results =
  await synthesizeMany(
    jobs.map(
      (job) => ({
        text:
          job.text,

        language:
          job.language,

        sessionId,

        sessionName,

        runId,

        chunkSequence,
      }),
    ),
  );

const synthesisMs =
  Math.round(
    (performance.now() -
      synthesisStartedAt) *
      100,
  ) / 100;

  if (
    results.length !==
    jobs.length
  ) {
    throw new Error(
      `Runtime TTS result count mismatch: expected ${jobs.length}, received ${results.length}.`,
    );
  }

  /*
   * Audio files are independent after synthesis,
   * so downloading and broadcasting can run
   * concurrently for every listener language.
   */

  const broadcastStartedAt =
    performance.now();

  const completed =
    await Promise.all(
      results.map(
        (
          result,
          index,
        ) => {
          const job =
            jobs[index];

          if (!job) {
            throw new Error(
              `Unable to correlate TTS result at index ${index}.`,
            );
          }

          return broadcastGeneratedAudio({
            sessionId,

            sessionName,

            runId,

            chunkSequence,

            timestamp,

            text:
              job.text,

            fallbackVoice:
              job.voice,

            result,
          });
        },
      ),
    );

    const broadcastMs =
  Math.round(
    (performance.now() -
      broadcastStartedAt) *
      100,
  ) / 100;

  const totalAudioBytes =
  completed.reduce(
    (sum, item) =>
      sum + item.audioBytes,
    0,
  );

  console.info(
  "[Runtime Benchmark][TTS]",
  {
    sessionId,

    requestedLanguages:
      jobs.length,

    buildJobsMs,

    synthesisMs,

    broadcastMs,

    totalAudioBytes,

    totalMs:
      Math.round(
        (
          performance.now() -
          startedAt
        ) *
          100,
      ) / 100,
  },
);

  return {
    requestedLanguages:
      jobs.map(
        (job) =>
          job.language,
      ),

    completed,

    totalMs:
      Math.round(
        (
          performance.now() -
          startedAt
        ) *
          100,
      ) /
      100,
  };
}


/* -------------------------------------------------------------------------- */
/* Route                                                                      */
/* -------------------------------------------------------------------------- */

export async function POST(
  request: NextRequest,
  {
    params,
  }: {
    params: {
      id: string;
    };
  },
) {
  const requestStartedAt =
    performance.now();

    const benchmark =
  createBenchmark();

  markBenchmark(
    benchmark,
    "request_received",
  );

  try {
    const {
      requireAuth,
    } = await import(
      "@/lib/auth-guard"
    );

    const denied =
      await requireAuth();

    if (denied) {
      return denied;
    }

    const body =
      (
        await request.json()
      ) as TranslateRequestBody;

    const text =
      typeof body.text ===
        "string"
        ? body.text.trim()
        : "";

    const sourceLanguage =
      normalizeOptionalString(
        body.sourceLanguage,
      ) ??
      "en";

    if (sourceLanguage.toLowerCase() === "auto") {
      return NextResponse.json(
        {
          success: false,
          error: "A detected speech language is required for translation when automatic detection is selected.",
        },
        { status: 400 },
      );
    }

    const sessionName =
      normalizeOptionalString(
        body.sessionName,
      );

    const runId =
      normalizeOptionalString(
        body.runId,
      );

    const chunkSequence =
      normalizeChunkSequence(
        body.chunkSequence,
      );

    const sessionId =
      params.id;

    if (!text) {
      return NextResponse.json(
        {
          success:
            false,

          error:
            "No text provided",
        },
        {
          status:
            400,
        },
      );
    }

    const targetLanguages =
      getTargetLanguages(
        sessionId,
        sourceLanguage,
      );

    const activeListenerLanguages =
      sessionStore
        .getActiveListenerLanguages(
          sessionId,
        );

    const activeVoiceLanguages =
      sessionStore
        .getActiveVoiceLanguages(
          sessionId,
        );

    const listenerCounts =
      sessionStore
        .getListenerCountByLanguage(
          sessionId,
        );

    const voiceListenerCounts =
      sessionStore
        .getVoiceListenerCountByLanguage(
          sessionId,
        );

        initializeBenchmark(
          benchmark,
          {
            sessionId,
            sessionName,
            chunkSequence,
            sourceLanguage,
            listenerCounts,
            voiceListenerCounts,
            targetLanguages,
          },
        );        

    const timestamp =
      new Date()
        .toISOString();

    const textByLanguage:
      Record<string, string> = {
        [sourceLanguage]:
          text,
      };

    const results:
      TranslationResult[] = [];

    /*
     * Broadcast the original transcript immediately
     * to source-language listeners.
     */
    sessionStore.broadcast(
      sessionId,
      sourceLanguage,
      {
        type:
          "translation",

        text,

        originalText:
          text,

        language:
          sourceLanguage,

        timestamp,

        sessionId,

        sessionName,

        runId,

        chunkSequence,
      },
    );

    results.push({
      code:
        sourceLanguage,

      text,
    });

    let translationMs =
      0;

    if (
      targetLanguages.length >
      0
    ) {
      markBenchmark(
        benchmark,
        "translation_started",
      );
      const translationStartedAt =
        performance.now();

      const translations =
        await translateForLanguages(
          text,
          sourceLanguage,
          targetLanguages,
          {
            sessionId,

            sessionName,

            runId,

            chunkSequence,
          },
        );

      translationMs =
        Math.round(
          (
            performance.now() -
            translationStartedAt
          ) *
            100,
        ) /
        100;
          benchmark.translationMs =
    translationMs;

  markBenchmark(
    benchmark,
    "translation_finished",
  );

      for (
        const language
        of targetLanguages
      ) {
        const translatedText =
          translations[
            getTranslationCode(
              language.code,
            )
          ] ??
          text;

        textByLanguage[
          language.code
        ] =
          translatedText;

        sessionStore.broadcast(
          sessionId,
          language.code,
          {
            type:
              "translation",

            text:
              translatedText,

            originalText:
              text,

            language:
              language.code,

            timestamp,

            sessionId,

            sessionName,

            runId,

            chunkSequence,
          },
        );

        results.push({
          code:
            language.code,

          text:
            translatedText,
        });
      }
    }

    /*
     * Translation text has already been broadcast.
     * TTS generation now flows through tts-runtime.ts,
     * which sends independent WebSocket requests.
     */
    let ttsResult: {
      requestedLanguages: string[];

      completed: TTSBroadcastResult[];

      totalMs: number;
    };

    try {
      ttsResult =
        await synthesizeAndBroadcastTTS({
          sessionId,

          sessionName,

          runId,

          chunkSequence,

          timestamp,

          textByLanguage,
        });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "TTS generation failed.";

      console.error(
        "[Runtime TTS] Synthesis failed.",
        {
          sessionId,

          sessionName,

          runId,

          chunkSequence,

          activeVoiceLanguages,

          error:
            message,
        },
      );

      /*
       * Translation remains successful when
       * optional voice generation fails.
       */
      ttsResult = {
        requestedLanguages:
          activeVoiceLanguages,

        completed: [],

        totalMs: 0,
      };
    }

    const totalMs =
      Math.round(
        (
          performance.now() -
          requestStartedAt
        ) *
          100,
      ) /
      100;

      benchmark.runtime.synthesizedLanguages =
  ttsResult.requestedLanguages;

benchmark.runtime.synthesizedLanguageCount =
  ttsResult.requestedLanguages.length;

benchmark.tts =
  ttsResult.completed.map(
    (item) => ({
      language:
        item.language,

      provider:
        item.provider,

      model:
        item.model,

      voice:
        item.voice,

      processingMs:
        item.processingMs,
    }),
  );

finishBenchmark(
  benchmark,
);

    console.info(
      "[Runtime] Translation and TTS completed.",
      {
        sessionId,

        sessionName,

        runId,

        chunkSequence,

        sourceLanguage,

        activeListenerLanguages,

        activeVoiceLanguages,

        targetLanguages:
          targetLanguages.map(
            (language) =>
              language.code,
          ),

        listenerCounts,

        voiceListenerCounts,

        translationMs,

        ttsMs:
          ttsResult.totalMs,

        ttsLanguages:
          ttsResult
            .requestedLanguages,

        ttsCompleted:
          ttsResult
            .completed
            .map(
              (item) =>
                item.language,
            ),

        totalMs,
      },
    );

    await writeBenchmark(
  benchmark,
);

    return NextResponse.json({
      success:
        true,

      translations:
        results,

      runtime: {
        sessionId,

        sessionName,

        runId,

        chunkSequence,

        sourceLanguage,

        targetLanguages:
          targetLanguages.map(
            (language) =>
              language.code,
          ),

        activeListenerLanguages,

        activeVoiceLanguages,

        listenerCounts,

        voiceListenerCounts,

        translationSkipped:
          targetLanguages.length ===
          0,

        translationMs,

        tts: {
          requestedLanguages:
            ttsResult
              .requestedLanguages,

          completed:
            ttsResult
              .completed,

          totalMs:
            ttsResult
              .totalMs,
        },

        totalMs,
      },
    });
  } catch (error: unknown) {
    const totalMs =
      Math.round(
        (
          performance.now() -
          requestStartedAt
        ) *
          100,
      ) /
      100;

    const message =
      error instanceof Error
        ? error.message
        : "Translation failed";

    console.error(
      "[Runtime] Translation failed.",
      {
        error:
          message,

        totalMs,
      },
    );

    return NextResponse.json(
      {
        success:
          false,

        error:
          message,

        runtime: {
          totalMs,
        },
      },
      {
        status:
          500,
      },
    );
  }
}
