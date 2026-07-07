import { api } from "./api";
import { API } from "./config";

import { LogEntryModel } from "@/components/ai/logs/log-entry";

export async function getSpeechLogs() {
  const response = await api.get(`${API.speech}/logs`);
  return response.data.data as LogEntryModel[];
}

export async function getTranslationLogs() {
  const response = await api.get(`${API.translation}/logs`);
  return response.data.data as LogEntryModel[];
}

export async function getAllLogs(): Promise<LogEntryModel[]> {
  const [speechLogs, translationLogs] = await Promise.all([
    getSpeechLogs(),
    getTranslationLogs(),
  ]);

  return [...speechLogs, ...translationLogs].sort((a, b) =>
    b.timestamp.localeCompare(a.timestamp)
  );
}

export async function clearSpeechLogs() {
  await api.delete(`${API.speech}/logs`);
}

export async function clearTranslationLogs() {
  await api.delete(`${API.translation}/logs`);
}

export async function clearAllLogs() {
  await Promise.all([
    clearSpeechLogs(),
    clearTranslationLogs(),
  ]);
}