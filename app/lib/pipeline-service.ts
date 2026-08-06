import { transcribeAudio } from "./speech-service";
import { translate } from "./translation-service";
import { speak } from "./tts-service";

export interface PipelineRequest {
  file: File;

  sourceLanguage: string;

  targetLanguage: string;

  tts: {
    provider: string;

    model: string;

    voice: string;
  };
}

export interface PipelineResult {
  speech: {
    transcript: string;

    processing_ms: number;
  };

  translation: {
    text: string;

    processing_ms: number;
  };

  tts: {
    audio_url: string;

    processing_ms: number;
  };

  total_processing_ms: number;
}

export async function runPipeline(
  request: PipelineRequest,
): Promise<PipelineResult> {
  const pipelineStart =
    performance.now();

  /* ------------------------------------------
   * Speech
   * ---------------------------------------- */

  const speechResult =
    await transcribeAudio({
      file:
        request.file,

      language:
        request.sourceLanguage,
    });

  const transcript =
    speechResult.data.text;

  const speechTime =
    speechResult.data.processing_ms;

  /* ------------------------------------------
   * Translation
   * ---------------------------------------- */

  const translationResult =
    await translate({
      text:
        transcript,

      source_language:
        request.sourceLanguage,

      target_languages: [
        request.targetLanguage,
      ],
    });

  const translatedText =
    translationResult.translations[
      request.targetLanguage
    ];

  if (!translatedText) {
    throw new Error(
      `Translation Service did not return a translation for ${request.targetLanguage}.`,
    );
  }

  const translationTime =
    translationResult.processing_ms;

  /* ------------------------------------------
   * Text-to-Speech
   * ---------------------------------------- */

  const ttsResult =
    await speak({
      text:
        translatedText,

      language:
        request.targetLanguage,

      provider:
        request.tts.provider,

      model:
        request.tts.model,

      voice:
        request.tts.voice,
    });

  const pipelineEnd =
    performance.now();

  return {
    speech: {
      transcript,

      processing_ms:
        speechTime,
    },

    translation: {
      text:
        translatedText,

      processing_ms:
        translationTime,
    },

    tts: {
      audio_url:
        ttsResult.data.audio_url,

      processing_ms:
        ttsResult.data.processing_ms,
    },

    total_processing_ms:
      Math.round(
        pipelineEnd -
        pipelineStart,
      ),
  };
}