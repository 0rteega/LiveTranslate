export type TranscriptionContext = {
  sessionId?: string;
  sessionName?: string;
  runId?: string;
  chunkSequence?: number;
};

export async function transcribeAudio(
  audio: Blob,
  language?: string,
  context?: TranscriptionContext
): Promise<string> {
  const formData = new FormData();

  formData.append(
    "audio",
    audio,
    "audio.webm"
  );

  /*
   * Automatic language detection.
   *
   * Faster-Whisper detects the language when no language
   * parameter is supplied.
   */
  if (
    language &&
    language.trim().length > 0 &&
    language.toLowerCase() !== "auto"
  ) {
    formData.append(
      "language",
      language
    );
  }

  if (context?.sessionId?.trim()) {
    formData.append(
      "session_id",
      context.sessionId.trim()
    );
  }

  if (context?.sessionName?.trim()) {
    formData.append(
      "session_name",
      context.sessionName.trim()
    );
  }

  if (context?.runId?.trim()) {
    formData.append(
      "run_id",
      context.runId.trim()
    );
  }

  if (
    typeof context?.chunkSequence === "number" &&
    Number.isInteger(context.chunkSequence) &&
    context.chunkSequence >= 1
  ) {
    formData.append(
      "chunk_sequence",
      String(context.chunkSequence)
    );
  }

  const response = await fetch(
    "/api/transcribe",
    {
      method: "POST",
      body: formData,
    }
  );

  if (!response.ok) {
    let errorMessage =
      "Speech Engine unavailable.";

    try {
      const payload =
        await response.json();

      if (
        typeof payload === "object" &&
        payload !== null &&
        "detail" in payload
      ) {
        errorMessage = String(
          payload.detail
        );
      }
    } catch {
      // Preserve default message.
    }

    throw new Error(errorMessage);
  }

  const result =
    await response.json();

  return (
    result.data?.transcript ?? ""
  );
}