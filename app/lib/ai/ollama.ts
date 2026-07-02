const TRANSLATION_API = "http://localhost:8001";

export async function translateBatch(
  text: string,
  sourceLanguage: string,
  targetLanguages: { code: string; name: string }[]
): Promise<Record<string, string>> {

  const response = await fetch(
    `${TRANSLATION_API}/translate`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text,
        source_language: sourceLanguage,
        target_languages: targetLanguages,
      }),
    }
  );

  if (!response.ok) {

    const error = await response.text();

    throw new Error(
      `Translation Service error: ${error}`
    );

  }

  const data = await response.json();

  return data.translations;
}