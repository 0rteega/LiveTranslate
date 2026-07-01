// In-memory store for active SSE connections and translation broadcasts
// This is per-process; in production with a single server it works fine.

type Listener = {
  id: string;
  language: string;
  controller: ReadableStreamDefaultController;
  closed: boolean;
};

class SessionStore {
  private listeners: Map<string, Listener[]> = new Map();

  addListener(sessionId: string, listener: Listener) {
    const existing = this.listeners.get(sessionId) ?? [];
    existing.push(listener);
    this.listeners.set(sessionId, existing);
  }

  removeListener(sessionId: string, listenerId: string) {
    const existing = this.listeners.get(sessionId) ?? [];
    const updated = existing.filter((l: Listener) => l.id !== listenerId);
    this.listeners.set(sessionId, updated);
  }

  getListeners(sessionId: string): Listener[] {
    return this.listeners.get(sessionId) ?? [];
  }

  getListenerCount(sessionId: string): number {
    return (this.listeners.get(sessionId) ?? []).filter((l: Listener) => !l.closed).length;
  }

  broadcast(sessionId: string, language: string, data: any) {
    const listeners = this.listeners.get(sessionId) ?? [];
    const encoder = new TextEncoder();
    const payload = `data: ${JSON.stringify(data)}\n\n`;
    listeners.forEach((l: Listener) => {
      if (l.language === language && !l.closed) {
        try {
          l.controller.enqueue(encoder.encode(payload));
        } catch (e: any) {
          l.closed = true;
        }
      }
    });
  }

  broadcastAll(sessionId: string, dataByLanguage: Record<string, any>) {
    Object.entries(dataByLanguage).forEach(([lang, data]: [string, any]) => {
      this.broadcast(sessionId, lang, data);
    });
  }

  broadcastToAll(sessionId: string, data: any) {
    const listeners = this.listeners.get(sessionId) ?? [];
    const encoder = new TextEncoder();
    const payload = `data: ${JSON.stringify(data)}\n\n`;
    listeners.forEach((l: Listener) => {
      if (!l.closed) {
        try {
          l.controller.enqueue(encoder.encode(payload));
        } catch (e: any) {
          l.closed = true;
        }
      }
    });
  }

  endSession(sessionId: string) {
    this.broadcastToAll(sessionId, { type: 'session_ended' });
    const listeners = this.listeners.get(sessionId) ?? [];
    listeners.forEach((l: Listener) => {
      if (!l.closed) {
        try {
          l.controller.close();
        } catch (e: any) { /* already closed */ }
        l.closed = true;
      }
    });
    this.listeners.delete(sessionId);
  }
}

const globalForStore = globalThis as unknown as { sessionStore: SessionStore | undefined };
export const sessionStore = globalForStore.sessionStore ?? new SessionStore();
if (process.env.NODE_ENV !== 'production') globalForStore.sessionStore = sessionStore;
