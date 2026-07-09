/**
 * --------------------------------------------------------
 * LiveTranslate Runtime
 * Session Manager
 * --------------------------------------------------------
 *
 * Responsible for:
 *
 * - Current conference session
 * - Runtime state
 * - Source language
 * - Conference lifecycle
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

export type SessionStatus =
  | "stopped"
  | "starting"
  | "running"
  | "stopping";

export interface ConferenceSession {

  /**
   * Session id
   */
  id: string;

  /**
   * Conference name
   */
  name: string;

  /**
   * Speaker language
   */
  sourceLanguage: string;

  /**
   * Runtime status
   */
  status: SessionStatus;

  /**
   * Creation date
   */
  createdAt: Date;

  /**
   * Start date
   */
  startedAt?: Date;

  /**
   * Stop date
   */
  stoppedAt?: Date;

}

/* --------------------------------------------------------
 * Runtime state
 * ------------------------------------------------------ */

let currentSession:
  ConferenceSession | null = null;

/* --------------------------------------------------------
 * Session lifecycle
 * ------------------------------------------------------ */

export function createSession(

  id: string,

  name: string,

  sourceLanguage: string,

): ConferenceSession {

  currentSession = {

    id,

    name,

    sourceLanguage,

    status: "stopped",

    createdAt: new Date(),

  };

  return currentSession;

}

export function startSession() {

  if (!currentSession) {
    throw new Error(
      "No active session."
    );
  }

  currentSession.status =
    "running";

  currentSession.startedAt =
    new Date();

}

export function stopSession() {

  if (!currentSession) {
    return;
  }

  currentSession.status =
    "stopped";

  currentSession.stoppedAt =
    new Date();

}

export function clearSession() {

  currentSession = null;

}

/* --------------------------------------------------------
 * Queries
 * ------------------------------------------------------ */

export function getSession() {

  return currentSession;

}

export function hasSession() {

  return currentSession !== null;

}

export function isRunning() {

  return (
    currentSession?.status ===
    "running"
  );

}

export function getSourceLanguage() {

  return currentSession
    ?.sourceLanguage;

}

export function getSourceLanguageInfo():
  RuntimeLanguage | undefined {

  const language =
    getSourceLanguage();

  if (!language) {
    return;
  }

  return getLanguage(
    language
  );

}

/* --------------------------------------------------------
 * Updates
 * ------------------------------------------------------ */

export function setSourceLanguage(
  language: string
) {

  if (!currentSession) {
    return;
  }

  currentSession.sourceLanguage =
    language;

}

export function renameSession(
  name: string
) {

  if (!currentSession) {
    return;
  }

  currentSession.name = name;

}