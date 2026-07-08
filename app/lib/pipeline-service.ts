import { transcribeAudio } from "./speech-service";
import { translate } from "./translation-service";
import { speak } from "./tts-service";

export interface PipelineRequest {
  file: File;
  sourceLanguage: string;
  targetLanguage: string;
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
  request: PipelineRequest
): Promise<PipelineResult> {

  const pipelineStart = performance.now();

  /* ------------------------------------------
   * Speech
   * ---------------------------------------- */

  const speechResult = await transcribeAudio(
    request.file
  );

  const transcript =
    speechResult.data.text;

  const speechTime =
    speechResult.data.processing_ms;

  /* ------------------------------------------
   * Translation
   * ---------------------------------------- */

  const translationResult = await translate({

    text: transcript,

    source_language: request.sourceLanguage,

    target_languages: [
      {
        code: request.targetLanguage,
        name: request.targetLanguage,
      },
    ],

  });

    const translatedText =
    translationResult.data.translations[
    request.targetLanguage
    ];

    const translationTime =
    translationResult.data.processing_ms;

  /* ------------------------------------------
   * Text-to-Speech
   * ---------------------------------------- */

  const ttsResult = await speak({

    text: translatedText,

    language: request.targetLanguage,

  });

  const pipelineEnd = performance.now();

  return {

    speech: {
      transcript,
      processing_ms: speechTime,
    },

    translation: {
      text: translatedText,
      processing_ms: translationTime,
    },

    tts: {
      audio_url: ttsResult.data.audio_url,
      processing_ms: ttsResult.data.processing_ms,
    },

    total_processing_ms:
      Math.round(pipelineEnd - pipelineStart),

  };

}