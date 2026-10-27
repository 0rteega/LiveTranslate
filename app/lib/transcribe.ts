import { websocketFetch } from "@/lib/websocket/transport";
export type TranscriptionContext = {
  sessionId?: string;
  sessionName?: string;
  runId?: string;
  chunkSequence?: number;

  /**
   * Domain-specific vocabulary hints for Faster-Whisper.
   *
   * Example:
   * "Ezequiel, Epístola, João, Jerusalém, Gaza, Leviatã"
   */
  hotwords?: string;

  /**
   * Optional recent transcript context.
   *
   * We are not using this yet in the first hotword test,
   * but keeping the field here means the transport layer
   * is ready when we decide to enable it.
   */
  initialPrompt?: string;
};

export async function transcribeAudio(
  audio: Blob,
  language?: string,
  context?: TranscriptionContext
): Promise<{ transcript: string; language?: string }> {
  const formData =
    new FormData();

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
      language.trim()
    );
  }

  if (
    context?.sessionId?.trim()
  ) {
    formData.append(
      "session_id",
      context.sessionId.trim()
    );
  }

  if (
    context?.sessionName?.trim()
  ) {
    formData.append(
      "session_name",
      context.sessionName.trim()
    );
  }

  if (
    context?.runId?.trim()
  ) {
    formData.append(
      "run_id",
      context.runId.trim()
    );
  }

  if (
    typeof context?.chunkSequence === "number" &&
    Number.isInteger(
      context.chunkSequence
    ) &&
    context.chunkSequence >= 1
  ) {
    formData.append(
      "chunk_sequence",
      String(
        context.chunkSequence
      )
    );
  }

  /*
   * Faster-Whisper hotwords.
   *
   * These are supplied by the conference/runtime layer.
   * This helper stays domain-agnostic and simply forwards
   * whatever vocabulary the caller provides.
   */
  if (
    context?.hotwords?.trim()
  ) {
    formData.append(
      "hotwords",
      context.hotwords.trim()
    );
  }

  /*
   * Optional previous-transcript context.
   *
   * Not enabled by default. It is only forwarded when the
   * caller explicitly provides it.
   */
  if (
    context?.initialPrompt?.trim()
  ) {
    formData.append(
      "initial_prompt",
      context.initialPrompt.trim()
    );
  }

  const response =
    await websocketFetch(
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
        errorMessage =
          String(
            payload.detail
          );
      }
    } catch {
      // Preserve default message.
    }

    throw new Error(
      errorMessage
    );
  }

  const result =
    await response.json();

  return {
    transcript: result.data?.transcript ?? "",
    language: result.data?.language,
  };
}