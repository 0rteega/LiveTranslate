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
} from "@/app/runtime/language-registry";

import {
  cleanFillers,
  isOnlyFillers,
} from "@/lib/text-cleanup";

import {
  getTTSProviderUrl,
  speak,
  speakBatch,
  supportsTTSBatch,
  type TTSBatchSpeakItem,
} from "@/lib/tts-service";

import {
  sessionStore,
} from "@/lib/session-store";

import {
  translateBatch,
} from "@/lib/translation-service";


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
  provider: string;
  model: string;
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


const MAX_TTS_BATCH_SIZE = 4;


/* -------------------------------------------------------------------------- */
/* Request normalization                                                       */
/* -------------------------------------------------------------------------- */

function normalizeOptionalString(
  value: unknown,
): string | undefined {
  if (
    typeof value !== "string"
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
    typeof value === "number" &&
    Number.isInteger(value) &&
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
      language.code === value,
  );
}


/* -------------------------------------------------------------------------- */
/* Translation targets                                                         */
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
/* Audio helpers                                                               */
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
      ?.toLowerCase() ?? "";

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
    // Current local providers
    // generate WAV by default.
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
    await fetch(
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
    audioBuffer.byteLength === 0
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
/* TTS job construction                                                       */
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

      provider:
        runtimeLanguage.provider,

      model:
        runtimeLanguage.model,

      voice:
        runtimeLanguage.voice,
    });
  }

  return jobs;
}


/* -------------------------------------------------------------------------- */
/* TTS execution                                                              */
/* -------------------------------------------------------------------------- */

function chunkItems<T>(
  items: T[],
  size: number,
): T[][] {
  const chunks: T[][] = [];

  for (
    let index = 0;
    index < items.length;
    index += size
  ) {
    chunks.push(
      items.slice(
        index,
        index + size,
      ),
    );
  }

  return chunks;
}


async function broadcastGeneratedAudio(
  {
    sessionId,
    sessionName,
    runId,
    chunkSequence,
    timestamp,
    text,
    language,
    provider,
    model,
    voice,
    audioUrl,
    processingMs,
  }: {
    sessionId: string;
    sessionName?: string;
    runId?: string;
    chunkSequence?: number;
    timestamp: string;
    text: string;
    language: string;
    provider: string;
    model: string;
    voice: string;
    audioUrl: string;
    processingMs: number;
  },
): Promise<TTSBroadcastResult> {
  const audio =
    await retrieveAudio(
      audioUrl,
      provider,
    );

  sessionStore.broadcastVoice(
    sessionId,
    language,
    {
      type:
        "tts_audio",

      audio:
        audio.audioBase64,

      format:
        audio.format,

      text,

      language,

      provider,

      model,

      voice,

      processingMs,

      timestamp,

      sessionId,

      sessionName,

      runId,

      chunkSequence,
    },
  );

  return {
    language,
    provider,
    model,
    voice,
    audioBytes:
      audio.audioBytes,
    processingMs,
  };
}


async function executeBatchProviderJobs(
  {
    jobs,
    sessionId,
    sessionName,
    runId,
    chunkSequence,
    timestamp,
  }: {
    jobs: TTSJob[];
    sessionId: string;
    sessionName?: string;
    runId?: string;
    chunkSequence?: number;
    timestamp: string;
  },
): Promise<TTSBroadcastResult[]> {
  if (
    jobs.length === 0
  ) {
    return [];
  }

  const provider =
    jobs[0].provider;

  const model =
    jobs[0].model;

  const requestItems:
    TTSBatchSpeakItem[] =
      jobs.map(
        (job) => ({
          text:
            job.text,

          language:
            job.language,

          voice:
            job.voice,

          provider:
            job.provider,

          model:
            job.model,
        }),
      );

  const response =
    await speakBatch({
      provider,
      model,
      requests:
        requestItems,

      session_id:
        sessionId,

      session_name:
        sessionName,

      run_id:
        runId,

      chunk_sequence:
        chunkSequence,
    });

  return Promise.all(
    response.data.results.map(
      async (
        result,
        index,
      ) => {
        const job =
          jobs[index];

        if (!job) {
          throw new Error(
            "Unable to correlate OmniVoice batch result.",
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

          language:
            result.language,

          provider:
            result.provider,

          model:
            result.model,

          voice:
            result.voice,

          audioUrl:
            result.audio_url,

          processingMs:
            response.data
              .average_processing_ms,
        });
      },
    ),
  );
}


async function executeScalarProviderJob(
  {
    job,
    sessionId,
    sessionName,
    runId,
    chunkSequence,
    timestamp,
  }: {
    job: TTSJob;
    sessionId: string;
    sessionName?: string;
    runId?: string;
    chunkSequence?: number;
    timestamp: string;
  },
): Promise<TTSBroadcastResult> {
  const response =
    await speak({
      text:
        job.text,

      language:
        job.language,

      provider:
        job.provider,

      model:
        job.model,

      voice:
        job.voice,

      session_id:
        sessionId,

      session_name:
        sessionName,

      run_id:
        runId,

      chunk_sequence:
        chunkSequence,
    });

  return broadcastGeneratedAudio({
    sessionId,
    sessionName,
    runId,
    chunkSequence,
    timestamp,

    text:
      job.text,

    language:
      response.data.language,

    provider:
      response.data.provider,

    model:
      response.data.model,

    voice:
      response.data.voice ??
      job.voice,

    audioUrl:
      response.data.audio_url,

    processingMs:
      response.data.processing_ms,
  });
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

  const jobs =
    buildTTSJobs(
      sessionId,
      textByLanguage,
    );

  if (
    jobs.length === 0
  ) {
    return {
      requestedLanguages: [],
      completed: [],
      totalMs: 0,
    };
  }

  const jobsByProvider =
    new Map<
      string,
      TTSJob[]
    >();

  for (
    const job
    of jobs
  ) {
    const providerJobs =
      jobsByProvider.get(
        job.provider,
      ) ?? [];

    providerJobs.push(
      job,
    );

    jobsByProvider.set(
      job.provider,
      providerJobs,
    );
  }

  const completed:
    TTSBroadcastResult[] = [];

  for (
    const [
      provider,
      providerJobs,
    ]
    of jobsByProvider
  ) {
    if (
      supportsTTSBatch(
        provider,
      )
    ) {
      const modelGroups =
        new Map<
          string,
          TTSJob[]
        >();

      for (
        const job
        of providerJobs
      ) {
        const modelJobs =
          modelGroups.get(
            job.model,
          ) ?? [];

        modelJobs.push(
          job,
        );

        modelGroups.set(
          job.model,
          modelJobs,
        );
      }

      for (
        const modelJobs
        of modelGroups.values()
      ) {
        const batches =
          chunkItems(
            modelJobs,
            MAX_TTS_BATCH_SIZE,
          );

        for (
          const batch
          of batches
        ) {
          completed.push(
            ...await executeBatchProviderJobs({
              jobs:
                batch,

              sessionId,

              sessionName,

              runId,

              chunkSequence,

              timestamp,
            }),
          );
        }
      }

      continue;
    }

    for (
      const job
      of providerJobs
    ) {
      completed.push(
        await executeScalarProviderJob({
          job,
          sessionId,
          sessionName,
          runId,
          chunkSequence,
          timestamp,
        }),
      );
    }
  }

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
        ) * 100
      ) / 100,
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
      ) ?? "en";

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
     * Broadcast the original transcript
     * immediately to source-language listeners.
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

    let translationMs = 0;

    if (
      targetLanguages.length > 0
    ) {
      const translationStartedAt =
        performance.now();

      const translations =
        await translateBatch(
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
          ) * 100
        ) / 100;

      for (
        const language
        of targetLanguages
      ) {
        const translatedText =
          translations[
            language.code
          ] ?? text;

        textByLanguage[
          language.code
        ] = translatedText;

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
     * Translation text has already been sent.
     * TTS now runs server-side and broadcasts
     * generated audio only to voice-enabled
     * listeners for each language.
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
        "[Runtime TTS] Batch synthesis failed.",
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
       * Translation remains successful even
       * when optional voice generation fails.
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
        ) * 100
      ) / 100;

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
        ) * 100
      ) / 100;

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