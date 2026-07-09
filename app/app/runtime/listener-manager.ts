/**
 * --------------------------------------------------------
 * LiveTranslate Runtime
 * Listener Manager
 * --------------------------------------------------------
 *
 * Responsible for:
 *
 * - Connected listeners
 * - Selected language
 * - Active listener count
 * - Active languages
 *
 * This module is intentionally independent from
 * WebSockets, SignalR or any transport layer.
 *
 * --------------------------------------------------------
 */

import {
  getLanguage,
  RuntimeLanguage,
} from "./language-registry";

/* --------------------------------------------------------
 * Types
 * ------------------------------------------------------ */

export interface ConferenceListener {

  /**
   * Unique listener id
   */
  id: string;

  /**
   * Display name
   */
  name: string;

  /**
   * Selected language
   */
  language: string;

  /**
   * Connected?
   */
  connected: boolean;

}

/* --------------------------------------------------------
 * Runtime state
 * ------------------------------------------------------ */

const listeners = new Map<
  string,
  ConferenceListener
>();

/* --------------------------------------------------------
 * Registration
 * ------------------------------------------------------ */

export function registerListener(
  listener: ConferenceListener
) {

  listeners.set(
    listener.id,
    listener
  );

}

export function removeListener(
  id: string
) {

  listeners.delete(id);

}

/* --------------------------------------------------------
 * Updates
 * ------------------------------------------------------ */

export function updateLanguage(
  id: string,
  language: string
) {

  const listener =
    listeners.get(id);

  if (!listener) {
    return;
  }

  listener.language = language;

}

export function setConnectionStatus(
  id: string,
  connected: boolean
) {

  const listener =
    listeners.get(id);

  if (!listener) {
    return;
  }

  listener.connected =
    connected;

}

/* --------------------------------------------------------
 * Queries
 * ------------------------------------------------------ */

export function getListeners() {

  return Array.from(
    listeners.values()
  );

}

export function getConnectedListeners() {

  return getListeners().filter(
    (listener) =>
      listener.connected
  );

}

export function getListener(
  id: string
) {

  return listeners.get(id);

}

export function getListenerCount() {

  return getConnectedListeners()
    .length;

}

/* --------------------------------------------------------
 * Languages
 * ------------------------------------------------------ */

export function getActiveLanguages(): RuntimeLanguage[] {

  const languageCodes =
    new Set<string>();

  getConnectedListeners().forEach(
    (listener) => {

      languageCodes.add(
        listener.language
      );

    }
  );

  return Array.from(languageCodes)
    .map(getLanguage)
    .filter(
      (
        language
      ): language is RuntimeLanguage =>
        language !== undefined
    );

}

export function getActiveLanguageCodes() {

  return getActiveLanguages().map(
    (language) => language.code
  );

}

/* --------------------------------------------------------
 * Statistics
 * ------------------------------------------------------ */

export function getLanguageUsage() {

  const usage =
    new Map<
      string,
      number
    >();

  getConnectedListeners().forEach(
    (listener) => {

      usage.set(

        listener.language,

        (usage.get(
          listener.language
        ) ?? 0) + 1

      );

    }
  );

  return Array.from(
    usage.entries()
  ).map(
    ([language, listeners]) => ({

      language,

      listeners,

    })
  );

}

/* --------------------------------------------------------
 * Runtime
 * ------------------------------------------------------ */

export function clearListeners() {

  listeners.clear();

}