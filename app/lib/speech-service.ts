const SPEECH_API = "http://localhost:8000";

/* --------------------------------------------------------
 * Types
 * ------------------------------------------------------ */

export interface SpeechHealth {
  success: boolean;
  data: {
    status: string;
    device: string;
    model_loaded: boolean;
  };
}

export interface SpeechConfig {
  success: boolean;
  data: {
    model: string;
    device: string;
    compute_type: string;
    beam_size: number;
    temperature: number;
    vad_enabled: boolean;
  };
}

/* --------------------------------------------------------
 * Health
 * ------------------------------------------------------ */

export async function getSpeechHealth(): Promise<SpeechHealth> {

  const response = await fetch(`${SPEECH_API}/health`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Speech Engine unavailable.");
  }

  return response.json();
}

/* --------------------------------------------------------
 * Configuration
 * ------------------------------------------------------ */

export async function getSpeechConfig(): Promise<SpeechConfig> {

  const response = await fetch(`${SPEECH_API}/config`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Unable to retrieve Speech Engine configuration.");
  }

  return response.json();
}

/* --------------------------------------------------------
 * Load Model
 * ------------------------------------------------------ */

export async function loadSpeechModel() {

  const response = await fetch(`${SPEECH_API}/load`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Unable to load Whisper model.");
  }

  return response.json();
}
export async function transcribeAudio(file: File) {
  const formData = new FormData();

  formData.append("audio", file);
  formData.append("language", "pt");

  const response = await fetch(`${SPEECH_API}/transcribe`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error("Transcription failed.");
  }

  return response.json();
}