// In-memory store for active SSE connections and translation broadcasts.
// This is per-process and is suitable for the current single-server runtime.

export type Listener = {
  id: string;
  language: string;

  /**
   * Whether this listener currently requires
   * generated neural TTS audio.
   *
   * Text-only listeners remain connected and
   * receive translations, but do not contribute
   * to the OmniVoice synthesis batch.
   */
  voiceEnabled: boolean;

  controller:
    ReadableStreamDefaultController;

  closed: boolean;
};


function normalizeLanguage(
  language: string,
): string {
  return language
    .trim()
    .replace(
      "_",
      "-",
    );
}


/* -------------------------------------------------------------------------- */
/* SSE transport instrumentation                                               */
/* -------------------------------------------------------------------------- */

function buildInstrumentedPayload(
  data: unknown,
): {
  encoded: Uint8Array;
  eventType?: string;
  chunkSequence?: number;
  serverEnqueuedAtMs: number;
  payloadBytes: number;
} {
  const serverEnqueuedAtMs =
    Date.now();

  const source =
    data &&
    typeof data === "object" &&
    !Array.isArray(data)
      ? data as Record<string, unknown>
      : {
          value: data,
        };

  const encoder =
    new TextEncoder();

  const payload =
    `data: ${JSON.stringify({
      ...source,

      serverEnqueuedAtMs,
    })}\n\n`;

  const encoded =
    encoder.encode(
      payload,
    );

  return {
    encoded,

    eventType:
      typeof source.type === "string"
        ? source.type
        : undefined,

    chunkSequence:
      typeof source.chunkSequence === "number"
        ? source.chunkSequence
        : undefined,

    serverEnqueuedAtMs,

    payloadBytes:
      encoded.byteLength,
  };
}


class SessionStore {
  private listeners:
    Map<string, Listener[]> =
      new Map();


  addListener(
    sessionId: string,
    listener: Listener,
  ): void {
    const normalizedSessionId =
      sessionId.trim();

    if (!normalizedSessionId) {
      throw new Error(
        "Session ID must not be empty.",
      );
    }

    const normalizedLanguage =
      normalizeLanguage(
        listener.language,
      );

    if (!normalizedLanguage) {
      throw new Error(
        "Listener language must not be empty.",
      );
    }

    const existing =
      this.listeners.get(
        normalizedSessionId,
      ) ?? [];

    /*
     * Avoid retaining two entries with the same
     * listener ID if a connection is recreated.
     */
    const withoutDuplicate =
      existing.filter(
        (existingListener) =>
          existingListener.id !==
          listener.id,
      );

    withoutDuplicate.push({
      ...listener,
      language:
        normalizedLanguage,
      voiceEnabled:
        listener.voiceEnabled === true,
    });

    this.listeners.set(
      normalizedSessionId,
      withoutDuplicate,
    );
  }


  removeListener(
    sessionId: string,
    listenerId: string,
  ): void {
    const normalizedSessionId =
      sessionId.trim();

    if (!normalizedSessionId) {
      return;
    }

    const existing =
      this.listeners.get(
        normalizedSessionId,
      ) ?? [];

    const updated =
      existing.filter(
        (listener) =>
          listener.id !== listenerId,
      );

    if (
      updated.length === 0
    ) {
      this.listeners.delete(
        normalizedSessionId,
      );

      return;
    }

    this.listeners.set(
      normalizedSessionId,
      updated,
    );
  }


  updateListenerVoiceEnabled(
    sessionId: string,
    listenerId: string,
    voiceEnabled: boolean,
  ): boolean {
    const listeners =
      this.listeners.get(
        sessionId,
      );

    if (!listeners) {
      return false;
    }

    const listener =
      listeners.find(
        (item) =>
          item.id === listenerId,
      );

    if (!listener) {
      return false;
    }

    listener.voiceEnabled =
      voiceEnabled;

    return true;
  }


  getListeners(
    sessionId: string,
  ): Listener[] {
    return (
      this.listeners.get(
        sessionId,
      ) ?? []
    );
  }


  getActiveListeners(
    sessionId: string,
  ): Listener[] {
    return this
      .getListeners(
        sessionId,
      )
      .filter(
        (listener) =>
          !listener.closed,
      );
  }


  getActiveVoiceListeners(
    sessionId: string,
  ): Listener[] {
    return this
      .getActiveListeners(
        sessionId,
      )
      .filter(
        (listener) =>
          listener.voiceEnabled,
      );
  }


  getListenerCount(
    sessionId: string,
  ): number {
    return this
      .getActiveListeners(
        sessionId,
      )
      .length;
  }


  getVoiceListenerCount(
    sessionId: string,
  ): number {
    return this
      .getActiveVoiceListeners(
        sessionId,
      )
      .length;
  }


  /**
   * Return every language with at least one
   * active listener.
   *
   * These languages determine which translations
   * are required.
   */
  getActiveListenerLanguages(
    sessionId: string,
  ): string[] {
    const languages =
      this
        .getActiveListeners(
          sessionId,
        )
        .map(
          (listener) =>
            normalizeLanguage(
              listener.language,
            ),
        )
        .filter(
          (language) =>
            language.length > 0,
        );

    return Array.from(
      new Set(
        languages,
      ),
    );
  }


  /**
   * Return every language with at least one
   * active voice-enabled listener.
   *
   * These languages determine which items belong
   * in the OmniVoice synthesis batch.
   */
  getActiveVoiceLanguages(
    sessionId: string,
  ): string[] {
    const languages =
      this
        .getActiveVoiceListeners(
          sessionId,
        )
        .map(
          (listener) =>
            normalizeLanguage(
              listener.language,
            ),
        )
        .filter(
          (language) =>
            language.length > 0,
        );

    return Array.from(
      new Set(
        languages,
      ),
    );
  }


  getListenerCountByLanguage(
    sessionId: string,
  ): Record<string, number> {
    return this
      .getActiveListeners(
        sessionId,
      )
      .reduce(
        (
          counts,
          listener,
        ) => {
          const language =
            normalizeLanguage(
              listener.language,
            );

          if (!language) {
            return counts;
          }

          counts[language] =
            (
              counts[
                language
              ] ?? 0
            ) + 1;

          return counts;
        },
        {} as Record<
          string,
          number
        >,
      );
  }


  getVoiceListenerCountByLanguage(
    sessionId: string,
  ): Record<string, number> {
    return this
      .getActiveVoiceListeners(
        sessionId,
      )
      .reduce(
        (
          counts,
          listener,
        ) => {
          const language =
            normalizeLanguage(
              listener.language,
            );

          if (!language) {
            return counts;
          }

          counts[language] =
            (
              counts[
                language
              ] ?? 0
            ) + 1;

          return counts;
        },
        {} as Record<
          string,
          number
        >,
      );
  }


  broadcast(
    sessionId: string,
    language: string,
    data: unknown,
  ): void {
    const normalizedLanguage =
      normalizeLanguage(
        language,
      );

    const listeners =
      this.listeners.get(
        sessionId,
      ) ?? [];

    const transport =
      buildInstrumentedPayload(
        data,
      );

    listeners.forEach(
      (listener) => {
        if (
          normalizeLanguage(
            listener.language,
          ) ===
            normalizedLanguage &&
          !listener.closed
        ) {
          const desiredSizeBefore =
            listener.controller
              .desiredSize;

          const enqueueStartedAt =
            performance.now();

          try {
            listener.controller.enqueue(
              transport.encoded,
            );

            const enqueueMs =
              Math.round(
                (
                  performance.now() -
                  enqueueStartedAt
                ) * 100,
              ) / 100;

            console.info(
              "[SSE Transport][Enqueue]",
              {
                sessionId,

                listenerId:
                  listener.id,

                language:
                  normalizedLanguage,

                eventType:
                  transport.eventType,

                chunkSequence:
                  transport.chunkSequence,

                payloadBytes:
                  transport.payloadBytes,

                serverEnqueuedAtMs:
                  transport.serverEnqueuedAtMs,

                desiredSizeBefore,

                desiredSizeAfter:
                  listener.controller
                    .desiredSize,

                enqueueMs,
              },
            );
          } catch {
            listener.closed =
              true;
          }
        }
      },
    );

    this.removeClosedListeners(
      sessionId,
    );
  }


  /**
   * Broadcast generated audio only to listeners
   * for the requested language that currently
   * have voice enabled.
   */
  broadcastVoice(
    sessionId: string,
    language: string,
    data: unknown,
  ): void {
    const normalizedLanguage =
      normalizeLanguage(
        language,
      );

    const listeners =
      this.listeners.get(
        sessionId,
      ) ?? [];

    const transport =
      buildInstrumentedPayload(
        data,
      );

    listeners.forEach(
      (listener) => {
        if (
          normalizeLanguage(
            listener.language,
          ) ===
            normalizedLanguage &&
          listener.voiceEnabled &&
          !listener.closed
        ) {
          const desiredSizeBefore =
            listener.controller
              .desiredSize;

          const enqueueStartedAt =
            performance.now();

          try {
            listener.controller.enqueue(
              transport.encoded,
            );

            const enqueueMs =
              Math.round(
                (
                  performance.now() -
                  enqueueStartedAt
                ) * 100,
              ) / 100;

            console.info(
              "[SSE Transport][Enqueue]",
              {
                sessionId,

                listenerId:
                  listener.id,

                language:
                  normalizedLanguage,

                eventType:
                  transport.eventType,

                chunkSequence:
                  transport.chunkSequence,

                payloadBytes:
                  transport.payloadBytes,

                serverEnqueuedAtMs:
                  transport.serverEnqueuedAtMs,

                desiredSizeBefore,

                desiredSizeAfter:
                  listener.controller
                    .desiredSize,

                enqueueMs,
              },
            );
          } catch {
            listener.closed =
              true;
          }
        }
      },
    );

    this.removeClosedListeners(
      sessionId,
    );
  }


  broadcastAll(
    sessionId: string,
    dataByLanguage:
      Record<string, unknown>,
  ): void {
    Object.entries(
      dataByLanguage,
    ).forEach(
      ([
        language,
        data,
      ]) => {
        this.broadcast(
          sessionId,
          language,
          data,
        );
      },
    );
  }


  broadcastVoiceAll(
    sessionId: string,
    dataByLanguage:
      Record<string, unknown>,
  ): void {
    Object.entries(
      dataByLanguage,
    ).forEach(
      ([
        language,
        data,
      ]) => {
        this.broadcastVoice(
          sessionId,
          language,
          data,
        );
      },
    );
  }


  broadcastToAll(
    sessionId: string,
    data: unknown,
  ): void {
    const listeners =
      this.listeners.get(
        sessionId,
      ) ?? [];

    const transport =
      buildInstrumentedPayload(
        data,
      );

    listeners.forEach(
      (listener) => {
        if (!listener.closed) {
          const desiredSizeBefore =
            listener.controller
              .desiredSize;

          const enqueueStartedAt =
            performance.now();

          try {
            listener.controller.enqueue(
              transport.encoded,
            );

            const enqueueMs =
              Math.round(
                (
                  performance.now() -
                  enqueueStartedAt
                ) * 100,
              ) / 100;

            console.info(
              "[SSE Transport][Enqueue]",
              {
                sessionId,

                listenerId:
                  listener.id,

                language:
                  listener.language,

                eventType:
                  transport.eventType,

                chunkSequence:
                  transport.chunkSequence,

                payloadBytes:
                  transport.payloadBytes,

                serverEnqueuedAtMs:
                  transport.serverEnqueuedAtMs,

                desiredSizeBefore,

                desiredSizeAfter:
                  listener.controller
                    .desiredSize,

                enqueueMs,
              },
            );
          } catch {
            listener.closed =
              true;
          }
        }
      },
    );

    this.removeClosedListeners(
      sessionId,
    );
  }


  endSession(
    sessionId: string,
  ): void {
    this.broadcastToAll(
      sessionId,
      {
        type:
          "session_ended",
      },
    );

    const listeners =
      this.listeners.get(
        sessionId,
      ) ?? [];

    listeners.forEach(
      (listener) => {
        if (!listener.closed) {
          try {
            listener.controller.close();
          } catch {
            // The stream may already
            // have been closed.
          }

          listener.closed =
            true;
        }
      },
    );

    this.listeners.delete(
      sessionId,
    );
  }


  private removeClosedListeners(
    sessionId: string,
  ): void {
    const listeners =
      this.listeners.get(
        sessionId,
      ) ?? [];

    const activeListeners =
      listeners.filter(
        (listener) =>
          !listener.closed,
      );

    if (
      activeListeners.length === 0
    ) {
      this.listeners.delete(
        sessionId,
      );

      return;
    }

    if (
      activeListeners.length !==
      listeners.length
    ) {
      this.listeners.set(
        sessionId,
        activeListeners,
      );
    }
  }
}


const globalForStore =
  globalThis as unknown as {
    sessionStore:
      | SessionStore
      | undefined;
  };


export const sessionStore =
  globalForStore.sessionStore ??
  new SessionStore();


if (
  process.env.NODE_ENV !==
  "production"
) {
  globalForStore.sessionStore =
    sessionStore;
}