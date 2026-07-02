export async function transcribeAudio(
  audio: Blob,
  language: string
): Promise<string> {
  const formData = new FormData();

  formData.append("audio", audio, "audio.webm");
  formData.append("language", language);

  const response = await fetch("/api/transcribe", {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error("Speech Engine unavailable.");
  }

  const result = await response.json();

  return result.data.transcript ?? "";
}