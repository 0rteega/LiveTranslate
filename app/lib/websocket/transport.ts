/** Multiplexed requests. Failed connections reject work; mutations are never replayed. */
export function websocketUrl(url: string): string {
  const parsed = new URL(url, typeof window === "undefined" ? undefined : window.location.href);
  parsed.protocol = parsed.protocol === "https:" ? "wss:" : "ws:";
  return parsed.toString();
}

type Socket = Pick<WebSocket, "readyState" | "send" | "close" | "addEventListener">;
type Reply = { id: string; status?: number; headers?: Record<string, string>; body?: string; error?: string };
const connections = new Map<string, Promise<{ socket: Socket; pending: Map<string, (reply: Reply) => void> }>>();

async function connect(url: string) {
  let connection = connections.get(url);
  if (!connection) {
    connection = (async () => {
      const socket: Socket = typeof window !== "undefined"
        ? new WebSocket(url)
        : new (await import("ws")).default(url, { maxPayload: 32 * 1024 * 1024 }) as unknown as Socket;
      const pending = new Map<string, (reply: Reply) => void>();
      const fail = () => {
        connections.delete(url);
        for (const [id, resolve] of pending) resolve({ id, error: "WebSocket connection lost" });
        pending.clear();
      };
      socket.addEventListener("close", fail);
      socket.addEventListener("error", fail);
      socket.addEventListener("message", (event: any) => {
        try {
          const reply = JSON.parse(String(event.data)) as Reply;
          pending.get(reply.id)?.(reply);
        } catch { socket.close(); }
      });
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => { socket.close(); reject(new Error("WebSocket connection timed out")); }, 10000);
        socket.addEventListener("open", () => { clearTimeout(timer); resolve(); });
        socket.addEventListener("error", () => { clearTimeout(timer); reject(new Error("WebSocket connection failed")); });
      });
      return { socket, pending };
    })();
    connections.set(url, connection);
    connection.catch(() => connections.delete(url));
  }
  return connection;
}

function encode(bytes: Uint8Array): string {
  if (typeof window === "undefined") return Buffer.from(bytes).toString("base64");
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}
function decode(body: string): Uint8Array {
  return typeof window === "undefined" ? new Uint8Array(Buffer.from(body, "base64")) : Uint8Array.from(atob(body), c => c.charCodeAt(0));
}

export async function websocketFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  const browser = typeof window !== "undefined";
  const target = new URL(String(input), browser ? window.location.href : undefined);
  if (browser && target.origin !== window.location.origin) {
    // Service clients use the same-origin gateway; service addresses never reach the browser.
    target.searchParams.set("_service", target.origin);
  }
  const endpoint = browser ? websocketUrl("/ws") : websocketUrl(new URL("/ws", target).toString());
  const request = new Request(target, init);
  const body = encode(new Uint8Array(await request.arrayBuffer()));
  if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const { socket, pending } = await connect(endpoint);
  if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const id = crypto.randomUUID();
  return new Promise<Response>((resolve, reject) => {
    const cleanup = () => { clearTimeout(timer); pending.delete(id); init.signal?.removeEventListener("abort", abort); };
    const abort = () => { cleanup(); reject(new DOMException("Aborted", "AbortError")); };
    const timer = setTimeout(() => { cleanup(); reject(new Error("WebSocket request timed out")); }, 180000);
    init.signal?.addEventListener("abort", abort, { once: true });
    pending.set(id, reply => {
      cleanup();
      if (reply.error) return reject(new Error(reply.error));
      const status = reply.status ?? 500;
      resolve(new Response([204, 205, 304].includes(status) ? null : decode(reply.body ?? ""), { status, headers: reply.headers }));
    });
    try {
      socket.send(JSON.stringify({ id, path: target.pathname + target.search, method: request.method, headers: Object.fromEntries(request.headers), body }));
    } catch (error) { cleanup(); reject(error); }
  });
}
