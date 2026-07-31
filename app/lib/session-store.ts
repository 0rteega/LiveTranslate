// In-memory store for active SSE connections and translation broadcasts.
// This is per-process and is suitable for the current single-server runtime.

type Listener = {
  id: string;
  language: string;
  controller: ReadableStreamDefaultController;
  closed: boolean;
};

class SessionStore {
  private listeners: Map<string, Listener[]> = new Map();

  addListener(sessionId: string, listener: Listener): void {
    const existing = this.listeners.get(sessionId) ?? [];

    existing.push(listener);

    this.listeners.set(sessionId, existing);
  }

  removeListener(
    sessionId: string,
    listenerId: string
  ): void {
    const existing = this.listeners.get(sessionId) ?? [];

    const updated = existing.filter(
      (listener: Listener) => listener.id !== listenerId
    );

    if (updated.length === 0) {
      this.listeners.delete(sessionId);
      return;
    }

    this.listeners.set(sessionId, updated);
  }

  getListeners(sessionId: string): Listener[] {
    return this.listeners.get(sessionId) ?? [];
  }

  getActiveListeners(sessionId: string): Listener[] {
    return this.getListeners(sessionId).filter(
      (listener: Listener) => !listener.closed
    );
  }

  getListenerCount(sessionId: string): number {
    return this.getActiveListeners(sessionId).length;
  }

  getActiveListenerLanguages(sessionId: string): string[] {
    const languages = this.getActiveListeners(sessionId)
      .map((listener: Listener) => listener.language.trim())
      .filter((language: string) => language.length > 0);

    return Array.from(new Set(languages));
  }

  getListenerCountByLanguage(
    sessionId: string
  ): Record<string, number> {
    return this.getActiveListeners(sessionId).reduce(
      (
        counts: Record<string, number>,
        listener: Listener
      ) => {
        const language = listener.language.trim();

        if (!language) {
          return counts;
        }

        counts[language] = (counts[language] ?? 0) + 1;

        return counts;
      },
      {}
    );
  }

  broadcast(
    sessionId: string,
    language: string,
    data: unknown
  ): void {
    const listeners = this.listeners.get(sessionId) ?? [];
    const encoder = new TextEncoder();
    const payload = `data: ${JSON.stringify(data)}\n\n`;

    listeners.forEach((listener: Listener) => {
      if (
        listener.language === language &&
        !listener.closed
      ) {
        try {
          listener.controller.enqueue(
            encoder.encode(payload)
          );
        } catch {
          listener.closed = true;
        }
      }
    });

    this.removeClosedListeners(sessionId);
  }

  broadcastAll(
    sessionId: string,
    dataByLanguage: Record<string, unknown>
  ): void {
    Object.entries(dataByLanguage).forEach(
      ([language, data]: [string, unknown]) => {
        this.broadcast(
          sessionId,
          language,
          data
        );
      }
    );
  }

  broadcastToAll(
    sessionId: string,
    data: unknown
  ): void {
    const listeners = this.listeners.get(sessionId) ?? [];
    const encoder = new TextEncoder();
    const payload = `data: ${JSON.stringify(data)}\n\n`;

    listeners.forEach((listener: Listener) => {
      if (!listener.closed) {
        try {
          listener.controller.enqueue(
            encoder.encode(payload)
          );
        } catch {
          listener.closed = true;
        }
      }
    });

    this.removeClosedListeners(sessionId);
  }

  endSession(sessionId: string): void {
    this.broadcastToAll(
      sessionId,
      {
        type: "session_ended",
      }
    );

    const listeners = this.listeners.get(sessionId) ?? [];

    listeners.forEach((listener: Listener) => {
      if (!listener.closed) {
        try {
          listener.controller.close();
        } catch {
          // The stream may already have been closed.
        }

        listener.closed = true;
      }
    });

    this.listeners.delete(sessionId);
  }

  private removeClosedListeners(
    sessionId: string
  ): void {
    const listeners = this.listeners.get(sessionId) ?? [];

    const activeListeners = listeners.filter(
      (listener: Listener) => !listener.closed
    );

    if (activeListeners.length === 0) {
      this.listeners.delete(sessionId);
      return;
    }

    if (activeListeners.length !== listeners.length) {
      this.listeners.set(
        sessionId,
        activeListeners
      );
    }
  }
}

const globalForStore = globalThis as unknown as {
  sessionStore: SessionStore | undefined;
};

export const sessionStore =
  globalForStore.sessionStore ?? new SessionStore();

if (process.env.NODE_ENV !== "production") {
  globalForStore.sessionStore = sessionStore;
}