import {
  translate,
} from "@/lib/translation-service";

export interface TranslationRuntimeRequest {
  /**
   * Text to translate.
   */
  text: string;

  /**
   * Source language.
   */
  sourceLanguage: string;

  /**
   * Target language codes.
   */
  targetLanguages: string[];

  /**
   * Conference session identifier.
   */
  sessionId?: string;

  /**
   * Human-readable session name.
   */
  sessionName?: string;

  /**
   * Identifier shared by one pipeline run.
   */
  runId?: string;

  /**
   * Sequence number of the current audio chunk.
   */
  chunkSequence?: number;
}

export interface TranslationRuntimeResult {
  /**
   * Translated text keyed by language code.
   */
  translations: Record<string, string>;

  /**
   * Translation processing time.
   */
  processingMs: number;
}

export async function translateText(
  request: TranslationRuntimeRequest
): Promise<TranslationRuntimeResult> {
  const response =
    await translate({
      text:
        request.text,

      source_language:
        request.sourceLanguage,

      target_languages:
        request.targetLanguages,

      session_id:
        request.sessionId,

      session_name:
        request.sessionName,

      run_id:
        request.runId,

      chunk_sequence:
        request.chunkSequence,
    });

  return {
    translations:
      response.data.translations,

    processingMs:
      response.data.processing_ms,
  };
}