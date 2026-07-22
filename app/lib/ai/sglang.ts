const SGLANG_API =
  process.env.SGLANG_TRANSLATION_API ??
  "http://localhost:8005";

const SGLANG_MODEL =
  process.env.SGLANG_TRANSLATION_MODEL ??
  "Qwen/Qwen3-4B-FP8";

interface TargetLanguage {
  code: string;
  name: string;
}

interface SGLangChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
      reasoning_content?: string | null;
    };
    finish_reason?: string | null;
  }>;
}

function buildSystemPrompt(
  sourceLanguage: string,
  targetLanguage: TargetLanguage
): string {
  return [
    "You are a professional real-time conference interpreter.",
    `Translate the user's message from ${sourceLanguage} into ${targetLanguage.name}.`,
    "Preserve the original meaning, tone, names, numbers, dates, and technical terminology.",
    "Return only the translated text.",
    "Do not explain, comment, summarize, add labels, or include the original text.",
  ].join(" ");
}

async function translateSingle(
  text: string,
  sourceLanguage: string,
  targetLanguage: TargetLanguage
): Promise<string> {
  const response = await fetch(
    `${SGLANG_API}/v1/chat/completions`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      body: JSON.stringify({
        model: SGLANG_MODEL,

        messages: [
          {
            role: "system",
            content: buildSystemPrompt(
              sourceLanguage,
              targetLanguage
            ),
          },
          {
            role: "user",
            content: text,
          },
        ],

        chat_template_kwargs: {
          enable_thinking: false,
        },

        temperature: 0.1,
        top_p: 0.8,
        top_k: 20,
        max_tokens: 256,
      }),

      cache: "no-store",
    }
  );

  if (!response.ok) {
    const error = await response.text();

    throw new Error(
      `SGLang translation failed for ${targetLanguage.code}: ${error}`
    );
  }

  const data =
    (await response.json()) as SGLangChatCompletionResponse;

  const translation =
    data.choices?.[0]?.message?.content?.trim();

  if (!translation) {
    throw new Error(
      `SGLang returned an empty translation for ${targetLanguage.code}.`
    );
  }

  return translation;
}

export async function translateBatch(
  text: string,
  sourceLanguage: string,
  targetLanguages: TargetLanguage[]
): Promise<Record<string, string>> {
  if (!text.trim()) {
    throw new Error(
      "Translation text cannot be empty."
    );
  }

  if (targetLanguages.length === 0) {
    return {};
  }

  const translations = await Promise.all(
    targetLanguages.map(async (targetLanguage) => {
      const translation = await translateSingle(
        text,
        sourceLanguage,
        targetLanguage
      );

      return [
        targetLanguage.code,
        translation,
      ] as const;
    })
  );

  return Object.fromEntries(translations);
}