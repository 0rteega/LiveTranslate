import { test } from "node:test";
import assert from "node:assert/strict";
import { WebSocketServer } from "ws";
import { websocketFetch } from "../lib/websocket/transport";

test("persistent transport correlates concurrent responses and preserves bytes", async () => {
  const server = new WebSocketServer({ port: 0, host: "127.0.0.1", perMessageDeflate: true });
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing address");
  let connections = 0;
  server.on("connection", socket => {
    connections++;
    socket.on("message", raw => {
      const message = JSON.parse(raw.toString());
      setTimeout(() => socket.send(JSON.stringify({ id: message.id, status: 200,
        headers: { "content-type": "application/octet-stream" }, body: message.body })), message.path === "/slow" ? 50 : 0);
    });
  });
  try {
    const url = `http://127.0.0.1:${address.port}`;
    const bytes = Uint8Array.from({ length: 16384 }, (_, index) => index % 256);
    const [slow, fast] = await Promise.all([
      websocketFetch(url + "/slow", { method: "POST", body: bytes }),
      websocketFetch(url + "/fast", { method: "POST", body: "hello" }),
    ]);
    assert.deepEqual(new Uint8Array(await slow.arrayBuffer()), bytes);
    assert.equal(await fast.text(), "hello");
    assert.equal(connections, 1);
  } finally {
    for (const socket of server.clients) socket.close();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
