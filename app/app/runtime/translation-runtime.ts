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

  const response = await translate({

    text: request.text,

    source_language:
      request.sourceLanguage,

    target_languages:
      request.targetLanguages,

  });

  return {

    translations:
      response.data.translations,

    processingMs:
      response.data.processing_ms,

  };

}