import { api } from "./api";
import { API } from "./config";


export interface LogEntryModel {
  id: string;

  timestamp: string;

  service: string;

  level: string;

  message: string;

  sessionId?: string;

  sessionName?: string;

  runId?: string;

  sequence?: number;

  durationMs?: number;

  metadata?: Record<
    string,
    unknown
  >;
}


export async function getSpeechLogs(): Promise<LogEntryModel[]> {
  const response =
    await api.get(
      `${API.speech}/logs`,
    );

  return response.data.data as LogEntryModel[];
}


export async function getTranslationLogs(): Promise<LogEntryModel[]> {
  const response =
    await api.get(
      `${API.translation}/logs`,
    );

  return response.data.data as LogEntryModel[];
}


export async function getAllLogs(): Promise<LogEntryModel[]> {
  const [
    speechLogs,
    translationLogs,
  ] = await Promise.all([
    getSpeechLogs(),
    getTranslationLogs(),
  ]);

  return [
    ...speechLogs,
    ...translationLogs,
  ].sort(
    (a, b) =>
      b.timestamp.localeCompare(
        a.timestamp,
      ),
  );
}


export async function clearSpeechLogs(): Promise<void> {
  await api.delete(
    `${API.speech}/logs`,
  );
}


export async function clearTranslationLogs(): Promise<void> {
  await api.delete(
    `${API.translation}/logs`,
  );
}


export async function clearAllLogs(): Promise<void> {
  await Promise.all([
    clearSpeechLogs(),
    clearTranslationLogs(),
  ]);
}