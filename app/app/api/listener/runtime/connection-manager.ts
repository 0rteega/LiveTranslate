import { websocketUrl } from "@/lib/websocket/transport";
/*
|--------------------------------------------------------------------------
| Connection Manager
|--------------------------------------------------------------------------
|
| Owns the complete lifecycle of the listener connection.
|
| Responsibilities
| ----------------
|
| • EventSource lifecycle
| • Connection state
| • Automatic reconnect
| • Event subscriptions
| • JSON parsing
| • Generic event emission
|
| Does NOT know anything about:
|
| • React
| • Audio
| • Translation
| • Runtime
| • UI
|
*/

import type {
  RuntimeLanguage,
} from "@/app/runtime/language-registry";

import {
  ConnectionState,
} from "./connection-state";

import {
  ConnectionEventType,
  type ConnectionEvent,
} from "./connection-events";

/* -------------------------------------------------------------------------- */

export interface ConnectionManagerOptions {
  sessionId: string;

  language: RuntimeLanguage;

  voiceEnabled: boolean;

  maxReconnectAttempts?: number;

  reconnectDelayMs?: number;
}

/* -------------------------------------------------------------------------- */

export class ConnectionManager {
  private readonly options:
    ConnectionManagerOptions;

  private readonly subscribers =
    new Set<
      (
        event: ConnectionEvent,
      ) => void
    >();

  private eventSource:
    WebSocket | null =
    null;

  private reconnectTimer:
    ReturnType<
      typeof setTimeout
    > | null = null;

  private reconnectAttempts =
    0;

  private destroyed =
    false;

  private state =
    ConnectionState.Idle;

  private eventSourceCreatedAtMs:
    number | undefined;

  private eventSourceOpenedAtMs:
    number | undefined;

  constructor(
    options:
      ConnectionManagerOptions,
  ) {
    this.options =
      options;
  }

  /* ---------------------------------------------------------------------- */
  /* Public API                                                             */
  /* ---------------------------------------------------------------------- */

  connect(): void {
    if (
      this.destroyed
    ) {
      return;
    }

    this.clearReconnectTimer();

    this.closeEventSource();

    this.state =
      ConnectionState.Connecting;

    this.openEventSource();
  }

  /* ---------------------------------------------------------------------- */

  disconnect(): void {
    this.clearReconnectTimer();

    this.closeEventSource();

    this.state =
      ConnectionState.Disconnected;

    this.emit({
      type:
        ConnectionEventType.Disconnected,

      payload: null,
    });
  }

  /* ---------------------------------------------------------------------- */

  reconnect(): void {
    if (
      this.destroyed
    ) {
      return;
    }

    this.disconnect();

    this.connect();
  }

  /* ---------------------------------------------------------------------- */

  destroy(): void {
    this.destroyed =
      true;

    this.clearReconnectTimer();

    this.closeEventSource();

    this.subscribers.clear();

    this.state =
      ConnectionState.Closed;
  }

  /* ---------------------------------------------------------------------- */

  subscribe(
    listener: (
      event: ConnectionEvent,
    ) => void,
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

  /* ---------------------------------------------------------------------- */

  getState():
    ConnectionState {
    return this.state;
  }

  /* ---------------------------------------------------------------------- */

  isConnected():
    boolean {
    return (
      this.state ===
      ConnectionState.Connected
    );
  }

  /* ---------------------------------------------------------------------- */

  getEventSourceCreatedAtMs():
    number | undefined {
    return this
      .eventSourceCreatedAtMs;
  }

  /* ---------------------------------------------------------------------- */

  getEventSourceOpenedAtMs():
    number | undefined {
    return this
      .eventSourceOpenedAtMs;
  }

  /* ---------------------------------------------------------------------- */

  private emit(
    event: ConnectionEvent,
  ): void {
    for (const listener of this
      .subscribers) {
      listener(event);
    }
  }

  /* ---------------------------------------------------------------------- */
  /* EventSource                                                            */
  /* ---------------------------------------------------------------------- */

  private openEventSource(): void {
    const query =
      new URLSearchParams({
        lang:
          this.options
            .language
            .code,

        voice:
          this.options
            .voiceEnabled
            ? "true"
            : "false",
      });

    this.eventSourceCreatedAtMs =
      Date.now();

    this.eventSourceOpenedAtMs =
      undefined;

    this.eventSource =
      new WebSocket(
        websocketUrl(`/ws/sessions/${encodeURIComponent(this.options.sessionId)}/listen?${query.toString()}`),
      );

    this.eventSource.onopen =
      () => {
        this.eventSourceOpenedAtMs =
          Date.now();

        this.reconnectAttempts =
          0;

        this.state =
          ConnectionState.Connected;

        this.emit({
          type:
            ConnectionEventType.Connected,

          payload: null,
        });
      };

    this.eventSource.onmessage =
      (
        event,
      ) => {
        this.handleMessage(
          event,
        );
      };

    this.eventSource.onclose =
      () => {
        this.handleError();
      };
  }

  /* ---------------------------------------------------------------------- */
  /* Message Handling                                                       */
  /* ---------------------------------------------------------------------- */

  private handleMessage(
    event: MessageEvent,
  ): void {
    try {
      const payload =
        JSON.parse(
          event.data ?? "{}",
        );

      this.emit({
        type:
          ConnectionEventType.Message,

        payload,
      });
    } catch (error) {
      this.emit({
        type:
          ConnectionEventType.Error,

        payload:
          error,
      });
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Error Handling                                                         */
  /* ---------------------------------------------------------------------- */

  private handleError(): void {
    if (
      this.destroyed
    ) {
      return;
    }

    this.closeEventSource();

    this.state =
      ConnectionState.Error;

    this.emit({
      type:
        ConnectionEventType.Error,

      payload:
        new Error(
          "Listener connection lost.",
        ),
    });

    this.scheduleReconnect();
  }

  /* ---------------------------------------------------------------------- */
  /* Reconnect                                                              */
  /* ---------------------------------------------------------------------- */

  private scheduleReconnect(): void {
    const maxAttempts =
      this.options
        .maxReconnectAttempts ??
      5;

    if (
      this.reconnectAttempts >=
      maxAttempts
    ) {
      this.state =
        ConnectionState.Disconnected;

      this.emit({
        type:
          ConnectionEventType.Disconnected,

        payload: null,
      });

      return;
    }

    this.reconnectAttempts++;

    this.state =
      ConnectionState.Reconnecting;

    const baseDelay =
      this.options
        .reconnectDelayMs ??
      2000;

    const delay =
      Math.min(
        baseDelay *
          this
            .reconnectAttempts,
        10000,
      );

    this.reconnectTimer =
      setTimeout(
        () => {
          if (
            this.destroyed
          ) {
            return;
          }

          this.connect();
        },
        delay,
      );
  }

  /* ---------------------------------------------------------------------- */
  /* Helpers                                                                */
  /* ---------------------------------------------------------------------- */

  private closeEventSource(): void {
    if (
      this.eventSource
    ) {
      this.eventSource.onclose = null;
      this.eventSource.close();

      this.eventSource =
        null;
    }
  }

  /* ---------------------------------------------------------------------- */

  private clearReconnectTimer(): void {
    if (
      this.reconnectTimer
    ) {
      clearTimeout(
        this.reconnectTimer,
      );

      this.reconnectTimer =
        null;
    }
  }
}