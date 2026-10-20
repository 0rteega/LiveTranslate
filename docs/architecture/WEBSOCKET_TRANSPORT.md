# WebSocket transport

Start the app with `cd app && npm run dev` (HTTPS with the existing certificates), or `npm run build && npm start`. Production TLS can use `TLS_CERT` and `TLS_KEY`, or a reverse proxy that forwards WebSocket upgrades. The Next.js custom server is required; `next dev`, `next start`, and standalone/serverless deployment bypass this transport.

Restart the Python services after installing their updated requirements. Each service exposes `/ws`. Services must remain on a private network, as their existing HTTP and WebSocket operations have no service authentication. Direct browser WebSocket access is rejected; the app gateway authenticates service requests.

Browser requests share a same-origin `/ws` connection. Messages carry a request ID, method, path, content type, and a base64 body. Responses carry the same ID, status, headers, and a base64 body. This preserves multipart uploads and generated audio without opening a new network request for each chunk. Requests time out after three minutes; connection failures reject outstanding work and reconnect on the next request. Mutations are never replayed automatically. Listener connections use `/ws/sessions/:id/listen` and retain the existing reconnect policy.

The gateway executes existing Next.js routes through a private ephemeral loopback HTTP server, preserving authentication and the shared session store. It bridges the internal listener SSE stream to WebSocket messages. These are internal compatibility adapters; the browser uses WebSockets. The Python transport dispatches directly through ASGI, preserving validation, logs, metrics, and inference behavior without service-to-service loopback HTTP.

Translation sends one target language per request, and TTS sends one synthesis request per language. Runtime array helpers preserve ordering but do not call batch inference endpoints. The legacy `speakBatch` helper also dispatches scalar requests. Existing model inference still processes completed speech chunks and produces completed audio files; this migration does not make Whisper or TTS generate token/audio samples incrementally.

NextAuth login/session cookies and signup retain HTTP, as do third-party SGLang/OpenAI-compatible provider calls and email delivery. Pages and static assets also use HTTP. Monitoring uses its existing sampling intervals over the shared socket. Browser clients reach configured AI services through an authenticated allowlist rather than connecting to service hosts directly.

Limits: 16 concurrent requests per connection, 32 MiB app WebSocket payloads, 24 MiB decoded Python payloads, and an 8 MiB gateway send buffer. Slow listeners are disconnected. Multi-process deployment still needs an external shared session/pubsub store, as the existing session store is process-local.

Verification:

- `cd app && npx tsc --noEmit --incremental false`
- `cd app && npm run build`
- `cd app && node --import tsx --test tests/websocket-transport.test.ts`
- With the app running: `cd app && node --test tests/websocket-gateway.test.cjs`
- `ai-services/speech/.venv/bin/python -m unittest discover -s ai-services/shared/tests -v`
