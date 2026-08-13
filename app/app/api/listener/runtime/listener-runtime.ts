/*
|--------------------------------------------------------------------------
| Listener Runtime
|--------------------------------------------------------------------------
|
| Central coordinator for the Listener.
|
| Responsibilities
| ----------------
|
| • Own the audio queue
| • Coordinate playback
| • Emit runtime events
| • Own runtime state
|
| Not responsible for:
|
| • React
| • UI
| • EventSource
| • HTML rendering
|
*/

import {
  ListenerAudioPlayer,
} from "./audio-player";

import {
  ListenerAudioQueue,
} from "./audio-queue";

import {
  ConnectionManager,
} from "./connection-manager";

import type {
  RuntimeLanguage,
} from "@/app/runtime/language-registry";

import {
  LANGUAGES,
} from "@/app/runtime/language-registry";

import {
  ConnectionEventType,
  type ConnectionEvent,
} from "./connection-events";

import type {
  QueuedAudio,
} from "../types/audio";

import type {
  TranslationMessage,
} from "../types/messages";

import {
  logListener,
} from "../services/logger";

/* -------------------------------------------------------------------------- */
/* Runtime State                                                              */
/* -------------------------------------------------------------------------- */

export enum ListenerRuntimeState {
  Idle = "idle",

  Ready = "ready",

  Playing = "playing",

  Stopped = "stopped",

  Destroyed = "destroyed",
}

/* -------------------------------------------------------------------------- */
/* Options                                                                     */
/* -------------------------------------------------------------------------- */

export interface ListenerRuntimeOptions {
  onQueueChanged?(
    queueLength: number,
  ): void;

  onPlaybackStarted?(
    audio: QueuedAudio,
  ): void;

  onPlaybackFinished?(
    audio: QueuedAudio,
  ): void;

  onPlaybackError?(
    audio: QueuedAudio,
    error: unknown,
  ): void;

  onTranslation?(
    message: TranslationMessage,
  ): void;

  onSessionEnded?(): void;
}

export interface ListenerConnectionOptions {
    sessionId: string;

    languageCode: string;

    voiceEnabled: boolean;
}

export interface ListenerRuntimeSnapshot {
  state: ListenerRuntimeState;

  audioEnabled: boolean;

  playing: boolean;

  queueLength: number;
}

/* -------------------------------------------------------------------------- */
/* Listener Runtime                                                            */
/* -------------------------------------------------------------------------- */

export class ListenerRuntime {
  private readonly queue =
    new ListenerAudioQueue();

  private readonly player =
    new ListenerAudioPlayer();

  private connection?:
    ConnectionManager;

  private connectionOptions?:
    ListenerConnectionOptions;

  private readonly audioReceivedAt =
    new Map<string, number>();

  private readonly playbackStartedAt =
    new Map<string, number>();

  private firstTranslationReceived =
    false;

  private state =
    ListenerRuntimeState.Idle;

  private audioEnabled = true;

  private audioUnlockPending =
    false;

  private readonly subscribers =
    new Set<() => void>();

  constructor(
    private readonly options:
      ListenerRuntimeOptions = {},
  ) {
    this.player.onFinished =
      this.handlePlaybackFinished;

    this.player.onError =
      this.handlePlaybackError;
  }

/* ---------------------------------------------------------------------- */
/* Subscriptions                                                          */
/* ---------------------------------------------------------------------- */

subscribe(
  listener: () => void,
): () => void {
  this.subscribers.add(
    listener,
  );

  return () => {
    this.subscribers.delete(
      listener,
    );
  };
}

private notify(): void {
  for (const listener of this.subscribers) {
    listener();
  }
}

/* ---------------------------------------------------------------------- */

connect(
  options: ListenerConnectionOptions,
): void {
  const language =
    LANGUAGES.find(
      (language) =>
        language.code ===
        options.languageCode,
    );

  if (!language) {
    throw new Error(
      `Unknown language: ${options.languageCode}`,
    );
  }

  this.connectionOptions = {
    ...options,
  };

  this.firstTranslationReceived =
    false;

  this.connection?.destroy();

  this.connection =
    new ConnectionManager({
      sessionId:
        options.sessionId,

      language,

      voiceEnabled:
        options.voiceEnabled,
    });

  this.connection.subscribe(
    this.handleConnectionEvent,
  );

  this.connection.connect();


  this.logConnectionEvent(
    "connection_created",
    {
      eventSourceCreatedAtMs:
        this.connection
          .getEventSourceCreatedAtMs(),
    },
  );
}

/* ---------------------------------------------------------------------- */

disconnect(): void {
  this.connection?.disconnect();
}

  /* ---------------------------------------------------------------------- */

  receiveAudio(
  audio: QueuedAudio,
): void {
  if (!this.audioEnabled) {
    return;
  }

  const audioKey =
    this.getAudioKey(audio);

  const receivedAtMs =
    Date.now();

  this.audioReceivedAt.set(
    audioKey,
    receivedAtMs,
  );

  this.logAudioEvent(
    "audio_received",
    audio,
    {
      queueLengthBefore:
        this.queue.length(),

      provider:
        audio.provider,

      model:
        audio.model,

      ttsProcessingMs:
        audio.processingMs,
    },
  );

  this.queue.enqueue(audio);

  this.logAudioEvent(
    "audio_queued",
    audio,
    {
      queueLengthAfter:
        this.queue.length(),
    },
  );

  this.options
    .onQueueChanged?.(
      this.queue.length(),
    );

  this.processQueue();

  this.notify();
}

  /* ---------------------------------------------------------------------- */

enableAudio(): void {
  if (this.audioEnabled) {
    return;
  }

  this.audioEnabled = true;

  this.notify();

  this.processQueue();
}

/* ---------------------------------------------------------------------- */

disableAudio(): void {
  if (!this.audioEnabled) {
    return;
  }

  this.audioEnabled = false;

  this.player.stop();

  this.queue.clear();

  this.state =
    ListenerRuntimeState.Stopped;

  this.notify();
}

/* ---------------------------------------------------------------------- */

isAudioEnabled(): boolean {
  return this.audioEnabled;
}

/* ---------------------------------------------------------------------- */

async unlockAudio(): Promise<boolean> {
  if (this.audioUnlockPending) {
    return false;
  }

  this.audioUnlockPending =
    true;

  try {
    return await this.player.unlock();
  } finally {
    this.audioUnlockPending =
      false;

    this.processQueue();

    this.notify();
  }
}
  

  /* ---------------------------------------------------------------------- */

clear(): void {
  this.queue.clear();

  this.audioReceivedAt.clear();

  this.playbackStartedAt.clear();

  this.options
    .onQueueChanged?.(
      0,
    );

  this.notify();
}

  /* ---------------------------------------------------------------------- */

stop(): void {
  this.player.stop();

  this.clear();

  this.state =
    ListenerRuntimeState.Stopped;

  this.notify();
}

  /* ---------------------------------------------------------------------- */

destroy(): void {
  this.connection?.destroy();

  this.stop();

  this.player.destroy();

  this.state =
    ListenerRuntimeState.Destroyed;

  this.notify();
}
  /* ---------------------------------------------------------------------- */

  isPlaying(): boolean {
    return this.player.isPlaying();
  }

  /* ---------------------------------------------------------------------- */

  queueLength(): number {
    return this.queue.length();
  }

  /* ---------------------------------------------------------------------- */

  getState(): ListenerRuntimeState {
    return this.state;
  }
  snapshot(): ListenerRuntimeSnapshot {
  return {
    state: this.state,

    audioEnabled:
      this.audioEnabled,

    playing:
      this.player.isPlaying(),

    queueLength:
      this.queue.length(),
  };
}



  /* ---------------------------------------------------------------------- */
  /* Private                                                                 */
  /* ---------------------------------------------------------------------- */

  /* ---------------------------------------------------------------------- */

  private handleConnectionEvent = (
    event: ConnectionEvent,
  ): void => {
    switch (event.type) {
      case ConnectionEventType.Connected:
        this.state =
          ListenerRuntimeState.Ready;


        const createdAtMs =
          this.connection
            ?.getEventSourceCreatedAtMs();

        const openedAtMs =
          this.connection
            ?.getEventSourceOpenedAtMs();

        this.logConnectionEvent(
          "connection_open",
          {
            eventSourceCreatedAtMs:
              createdAtMs,

            eventSourceOpenedAtMs:
              openedAtMs,

            connectionOpenDelayMs:
              createdAtMs === undefined ||
              openedAtMs === undefined
                ? undefined
                : openedAtMs -
                  createdAtMs,
          },
        );

        this.notify();

        break;

      case ConnectionEventType.Disconnected:
        this.state =
          ListenerRuntimeState.Stopped;

        this.logConnectionEvent(
          "connection_disconnected",
        );

        this.notify();

        break;

      case ConnectionEventType.Error:
        console.error(
          "[Listener Runtime] Connection error:",
          event.payload,
        );

        this.logConnectionEvent(
          "connection_error",
          {
            error:
              this.serializeError(
                event.payload,
              ),
          },
        );

        break;

      case ConnectionEventType.Message:
        this.handleServerMessage(
          event.payload,
        );

        break;
    }
  };

  /* ---------------------------------------------------------------------- */

  private handleServerMessage = (
    message: unknown,
  ): void => {
    if (
      !message ||
      typeof message !== "object"
    ) {
      return;
    }

    const event =
      message as Record<
        string,
        unknown
      >;

    switch (event.type) {
      case "connected":
        this.logMessageEvent(
          "connection_ready_message",
          event,
          {
            listenerId:
              String(
                event.listenerId ??
                "",
              ),
          },
        );

        break;

      case "translation":
      this.handleTranslation(
        event as unknown as TranslationMessage,
      );

        break;

      case "tts_audio":
        this.handleAudio(
          event,
        );

        break;

      case "session_ended":
        this.logMessageEvent(
          "session_ended",
          event,
        );

        this.options
          .onSessionEnded?.();

        this.stop();

        break;

      default:
        console.warn(
          "[Listener Runtime] Unknown server event:",
          event.type,
        );
    }
  };

  /* ---------------------------------------------------------------------- */

  private handleAudio = (
    message: Record<string, unknown>,
  ): void => {
    this.receiveAudio({
      audio:
        String(message.audio ?? ""),

      format:
        String(message.format ?? "wav"),

      sessionId:
        String(message.sessionId ?? ""),

      sessionName:
        String(message.sessionName ?? ""),

      runId:
        String(message.runId ?? ""),

      chunkSequence:
        Number(message.chunkSequence ?? 0),

      language:
        String(message.language ?? ""),

      provider:
        String(message.provider ?? ""),

      model:
        String(message.model ?? ""),

      processingMs:
        Number(message.processingMs ?? 0),
    });
  };

  /* ---------------------------------------------------------------------- */

  private handleTranslation = (
    message: TranslationMessage,
  ): void => {
    const record =
      message as unknown as Record<string, unknown>;

    this.logMessageEvent(
      "translation_received",
      record,
    );

    if (!this.firstTranslationReceived) {
      this.firstTranslationReceived =
        true;

      this.logMessageEvent(
        "first_translation_received",
        record,
      );
    }

    this.options
      .onTranslation?.(
        message,
      );
  };

  private processQueue = (): void => {
    if (
      this.audioUnlockPending ||
      this.player.isPlaying() ||
      this.queue.isEmpty()
    ) {
      return;
    }

    const next =
      this.queue.dequeue();

    if (!next) {
      return;
    }

    this.options
      .onQueueChanged?.(
        this.queue.length(),
      );

    this.state =
      ListenerRuntimeState.Playing;
      
    this.notify();

    const audioKey =
      this.getAudioKey(next);

    const startedAtMs =
      Date.now();

    this.playbackStartedAt.set(
      audioKey,
      startedAtMs,
    );

    const receivedAtMs =
      this.audioReceivedAt.get(
        audioKey,
      );

    this.logAudioEvent(
      "playback_started",
      next,
      {
        queueLengthRemaining:
          this.queue.length(),

        queueWaitMs:
          receivedAtMs === undefined
            ? undefined
            : startedAtMs -
              receivedAtMs,
      },
    );

    this.options
      .onPlaybackStarted?.(
        next,
      );

    this.player.play(
      next,
      this.queue.length(),
    );
  };

  /* ---------------------------------------------------------------------- */

  private handlePlaybackFinished = (
    audio: QueuedAudio,
  ): void => {
    const audioKey =
      this.getAudioKey(audio);

    const finishedAtMs =
      Date.now();

    const startedAtMs =
      this.playbackStartedAt.get(
        audioKey,
      );

    this.logAudioEvent(
      "playback_finished",
      audio,
      {
        queueLengthRemaining:
          this.queue.length(),

        playbackDurationMs:
          startedAtMs === undefined
            ? undefined
            : finishedAtMs -
              startedAtMs,
      },
    );

    this.audioReceivedAt.delete(
      audioKey,
    );

    this.playbackStartedAt.delete(
      audioKey,
    );

    this.options
      .onPlaybackFinished?.(
        audio,
      );

    if (
      this.queue.isEmpty()
    ) {
      this.state =
        ListenerRuntimeState.Ready;
    }
    this.notify();

    this.processQueue();
  };

  /* ---------------------------------------------------------------------- */

  private handlePlaybackError = (
    audio: QueuedAudio,
    error: unknown,
  ): void => {
    const audioKey =
      this.getAudioKey(audio);

    this.logAudioEvent(
      "playback_error",
      audio,
      {
        queueLengthRemaining:
          this.queue.length(),

        error:
          this.serializeError(
            error,
          ),
      },
    );

    this.audioReceivedAt.delete(
      audioKey,
    );

    this.playbackStartedAt.delete(
      audioKey,
    );

    this.options
      .onPlaybackError?.(
        audio,
        error,
      );
    this.notify();
    
    this.processQueue();
  };

  /* ---------------------------------------------------------------------- */

  private getAudioKey(
    audio: QueuedAudio,
  ): string {
    return [
      audio.sessionId,
      audio.runId,
      audio.chunkSequence,
      audio.language,
    ].join(":");
  }

  /* ---------------------------------------------------------------------- */

  private logAudioEvent(
    event: string,
    audio: QueuedAudio,
    data?: Record<string, unknown>,
  ): void {
    void logListener({
      sessionId:
        audio.sessionId,

      sessionName:
        audio.sessionName,

      runId:
        audio.runId,

      chunkSequence:
        audio.chunkSequence,

      language:
        audio.language,

      event,

      data,
    });
  }

  /* ---------------------------------------------------------------------- */

  private logConnectionEvent(
    event: string,
    data?: Record<string, unknown>,
  ): void {
    void logListener({
      sessionId:
        this.connectionOptions
          ?.sessionId,

      language:
        this.connectionOptions
          ?.languageCode,

      event,

      data: {
        voiceEnabled:
          this.connectionOptions
            ?.voiceEnabled,

        ...data,
      },
    });
  }

  /* ---------------------------------------------------------------------- */

  private logMessageEvent(
    event: string,
    message: Record<string, unknown>,
    extraData?: Record<string, unknown>,
  ): void {
    void logListener({
      sessionId:
        String(
          message.sessionId ??
          this.connectionOptions
            ?.sessionId ??
          "",
        ),

      sessionName:
        String(
          message.sessionName ??
          "",
        ),

      runId:
        String(
          message.runId ??
          "",
        ),

      chunkSequence:
        Number(
          message.chunkSequence ??
          0,
        ),

      language:
        String(
          message.language ??
          this.connectionOptions
            ?.languageCode ??
          "",
        ),

      event,

      data: {
        queueLength:
          this.queue.length(),

        ...extraData,
      },
    });
  }

  /* ---------------------------------------------------------------------- */

  private serializeError(
    error: unknown,
  ): string {
    if (error instanceof Error) {
      return error.message;
    }

    if (typeof error === "string") {
      return error;
    }

    try {
      return JSON.stringify(error);
    } catch {
      return String(error);
    }
  }

}