import "dotenv/config";
import next from "next";
import { createServer as httpServer } from "node:http";
import { createServer as httpsServer } from "node:https";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { WebSocketServer, WebSocket } from "ws";
import { networkCertificateDirectory, networkOrigin, readNetworkProfile } from "./lib/network-settings";

async function main() {
const dev = process.argv.includes("--dev");
// A fresh code is held in memory and becomes invalid on restart.
process.env.LIVETRANSLATE_SETUP_CODE = randomBytes(24).toString("base64url");
const port = Number(process.env.PORT ?? 3000);
const network = readNetworkProfile();
if (network) {
  const directory = networkCertificateDirectory(network.id);
  process.env.APP_URL = networkOrigin(network.address);
  process.env.NEXTAUTH_URL = process.env.APP_URL;
  process.env.TLS_KEY = join(directory, "key.pem");
  process.env.TLS_CERT = join(directory, "cert.pem");
}
// Keep Next's lazy upgrade listener off the public application socket server.
const internal = httpServer();
const app = next({ dev, hostname: "0.0.0.0", port, httpServer: internal });
await app.prepare();
const handler = app.getRequestHandler();
// Route execution stays on a private loopback server, preserving NextAuth cookies and middleware.
internal.on("request", handler);
await new Promise<void>(resolve => internal.listen(0, "127.0.0.1", resolve));
const address = internal.address();
if (!address || typeof address === "string") throw new Error("Missing internal address");
const base = `http://127.0.0.1:${address.port}`;
const tls = dev || process.env.TLS_CERT;
const server = tls ? httpsServer({
  key: readFileSync(process.env.TLS_KEY ?? "./certificates/livetranslate-key.pem"),
  cert: readFileSync(process.env.TLS_CERT ?? "./certificates/livetranslate-cert.pem"),
}, handler) : httpServer(handler);
const wss = new WebSocketServer({ noServer: true, maxPayload: 32 * 1024 * 1024 });
const services = new Set([
  process.env.SPEECH_SERVICE_URL ?? "http://localhost:8000",
  process.env.TRANSLATION_SERVICE_URL ?? process.env.NEXT_PUBLIC_TRANSLATION_SERVICE_URL ?? "http://127.0.0.1:8007",
  process.env.NEXT_PUBLIC_SPEECH_API ?? "http://127.0.0.1:8000",
  process.env.NEXT_PUBLIC_TRANSLATION_API ?? "http://127.0.0.1:8007",
  "http://localhost:8002", "http://localhost:8004",
].map(value => new URL(value).origin));
server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname !== "/ws" && !/^\/ws\/sessions\/[^/]+\/listen$/.test(url.pathname)) {
    if (dev && url.pathname === "/_next/webpack-hmr") {
      void (async () => {
        // Initialize Next's lazy listener even if HMR is the first request.
        if (internal.listenerCount("upgrade") === 0) await fetch(base + "/favicon.svg");
        if (!socket.destroyed) internal.emit("upgrade", req, socket, head);
      })().catch(() => socket.destroy());
    }
    else socket.destroy();
    return;
  }
  try {
    if (!req.headers.origin || new URL(req.headers.origin).host !== req.headers.host) { socket.destroy(); return; }
  } catch { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, ws => {
    const abort = new AbortController();
    ws.on("error", () => abort.abort());
    ws.on("close", () => abort.abort());
    const send = (payload: unknown) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      if (ws.bufferedAmount > 8 * 1024 * 1024) { ws.close(1013, "Slow consumer"); return; }
      ws.send(JSON.stringify(payload));
    };
    if (url.pathname !== "/ws") {
      void (async () => {
        try {
          const response = await fetch(base + url.pathname.replace(/^\/ws\//, "/api/") + url.search, { signal: abort.signal });
          if (!response.ok || !response.body) throw new Error("Listener unavailable");
          const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
          let buffer = "";
          while (!abort.signal.aborted) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += value;
            let end: number;
            while ((end = buffer.indexOf("\n\n")) !== -1) {
              const frame = buffer.slice(0, end); buffer = buffer.slice(end + 2);
              if (frame.startsWith("data: ")) send(JSON.parse(frame.slice(6)));
            }
          }
        } catch { /* Closing the socket activates the listener's reconnect policy. */ }
        finally { ws.close(); }
      })();
      return;
    }
    let active = 0;
    ws.on("message", raw => {
      void (async () => {
        let id: string | undefined;
        try {
          const message = JSON.parse(raw.toString());
          id = message.id;
          if (typeof id !== "string" || typeof message.path !== "string" || !message.path.startsWith("/") || message.path.startsWith("//")) throw new Error("Invalid request");
          if (active >= 16) throw new Error("Too many pending requests");
          const target = new URL(message.path, base);
          const service = target.searchParams.get("_service");
          target.searchParams.delete("_service");
          const method = message.method ?? "GET";
          if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)) throw new Error("Invalid method");
          if (service) {
            if (!services.has(service)) throw new Error("Unknown service");
            // Service operations require the same authenticated session as console routes.
            const auth = await fetch(base + "/api/auth/session", { headers: { cookie: req.headers.cookie ?? "" }, signal: abort.signal });
            const session = await auth.json();
            if (!session?.user) throw new Error("Authentication required");
            const { websocketFetch } = await import("./lib/websocket/transport");
            active++;
            try {
              const response = await websocketFetch(service + target.pathname + target.search, { method, headers: message.headers, body: method === "GET" ? undefined : Buffer.from(message.body ?? "", "base64"), signal: abort.signal });
              send({ id, status: response.status, headers: Object.fromEntries(response.headers), body: Buffer.from(await response.arrayBuffer()).toString("base64") });
            } finally { active--; }
          } else {
            if (target.origin !== base || !target.pathname.startsWith("/api/") || target.pathname.startsWith("/api/auth/") && target.pathname !== "/api/auth/change-password") throw new Error("Unsupported API path");
            const headers = new Headers();
            if (message.headers?.["content-type"]) headers.set("content-type", message.headers["content-type"]);
            headers.set("cookie", req.headers.cookie ?? "");
            headers.set("origin", req.headers.origin!);
            active++;
            try {
              const response = await fetch(target, { method, headers, redirect: "manual", body: method === "GET" ? undefined : Buffer.from(message.body ?? "", "base64"), signal: abort.signal });
              send({ id, status: response.status, headers: { "content-type": response.headers.get("content-type") ?? "application/octet-stream" }, body: Buffer.from(await response.arrayBuffer()).toString("base64") });
            } finally { active--; }
          }
        } catch (error) { send({ id, error: error instanceof Error ? error.message : "Request failed" }); }
      })();
    });
  });
});
const heartbeat = setInterval(() => { for (const ws of wss.clients) ws.ping(); }, 15000);
server.listen(port, "0.0.0.0", async () => {
  console.info(`LiveTranslate listening on ${tls ? "https" : "http"}://0.0.0.0:${port}`);
  try {
    const { prisma } = await import("./lib/db");
    const administrators = await prisma.user.count({ where: { role: "admin" } });
    const completed = await prisma.installation.findUnique({ where: { id: "initial" } });
    if (!administrators && !completed) console.info(`First-time setup: open /setup and enter this one-time code: ${process.env.LIVETRANSLATE_SETUP_CODE}`);
  } catch {
    console.error("Could not check first-time setup. Ensure PostgreSQL is running and database migrations are applied.");
  }
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => {
  clearInterval(heartbeat);
  for (const ws of wss.clients) ws.close(1001, "Server shutting down");
  server.close(); internal.close();
  void app.close().then(() => process.exit(0));
});

}
void main().catch(error => { console.error(error); process.exit(1); });
