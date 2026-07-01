export async function translateBatch(
  text: string,
  sourceLanguage: string,
  targetLanguages: { code: string; name: string }[]
): Promise<Record<string, string>> {

  const response = await fetch("http://localhost:11434/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "qwen3:14b",
      stream: false,
      format: "json",
      messages: [
        {
          role: "system",
          content: `You are a professional real-time conference interpreter.

Translate the user's text into ALL requested languages.

Rules:
- Return ONLY valid JSON.
- Do not wrap the JSON in markdown.
- Do not explain your answer.
- Remove filler words like "uh", "um", "er", "ah", "éh", etc.
- Keep translations natural, fluent and suitable for live conferences.
- Preserve names, brands and technical terms.
- If a word should not be translated, keep it unchanged.`,
        },
        {
          role: "user",
          content: `Translate this text from ${sourceLanguage}.

Target languages:

${targetLanguages
  .map((lang) => `${lang.code} (${lang.name})`)
  .join("\n")}

Text:

${text}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "Unknown error");
    throw new Error(`Ollama request failed: ${response.status} - ${errorText}`);
  }

  const data = await response.json();

  const content = data?.message?.content?.trim() ?? "{}";

  try {
    return JSON.parse(content);
  } catch (err) {
    console.error("Failed to parse Ollama response:");
    console.error(content);
    console.error(err);

    return {};
  }
}