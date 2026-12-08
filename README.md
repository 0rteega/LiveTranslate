# LiveTranslate

LiveTranslate is a local-first platform for translating live speech at conferences, churches, classrooms, and other events. An operator starts a session, captures speech, and makes translated text and synthesized audio available to listeners in their selected languages.

## Current capabilities

- Authenticated operator console for creating, resuming, ending, and deleting sessions.
- Microphone capture with voice activity detection and speech chunks sent for transcription.
- Faster Whisper speech recognition, with CUDA when available.
- Translation through a configurable service, including the local Hy-MT2 service in this repository.
- OmniVoice text-to-speech with language and voice selection managed by the runtime.
- QR-code access for listeners, manual language selection, text and audio playback, an audio queue, and automatic reconnection.
- AI service health, testing, metrics, and logs in the AI console, plus per-chunk runtime and listener logs.
- A session **Clear data** action that removes its session-associated audio, logs, and saved transcript while keeping the session. Deleting a session also attempts to remove that data.

Processing is continuous at the session level but **chunk-based**: transcription and translation operate on completed speech chunks, and TTS produces completed audio files. The current pipeline is not incremental token or audio-sample streaming. Latency and listener synchronization still need validation under real event conditions.

## Architecture

```text
Operator browser (microphone)
       │  voice activity detection and speech chunks
       ▼
Next.js app / conference runtime
       ├── Speech service: Faster Whisper
       ├── Configured translation service: e.g. Hy-MT2
       └── OmniVoice TTS service
                    │
                    ▼
       Translated text and audio chunks
                    │
                    ▼
       Listener browser: language selection, queue, playback
```

The app has runtime components for speech, translation, TTS, language mapping, and benchmarking. Browser traffic uses the app's same-origin WebSocket gateway; the custom Next.js server routes requests and listener events. The Python services also expose a shared WebSocket transport. See [WebSocket transport](docs/architecture/WEBSOCKET_TRANSPORT.md) for the transport, limits, and deployment requirements.

Session records and saved transcripts are stored in PostgreSQL. Runtime and listener JSONL logs are stored under `app/logs/`, and OmniVoice stores generated audio in its configured generated-audio directory.

## Services

| Component | Purpose | Default address or location |
| --- | --- | --- |
| App | Operator and listener interfaces, session API, and runtime | Port `3000` |
| PostgreSQL | Users, sessions, and saved transcripts | Port `5432` in Compose |
| Speech | Faster Whisper transcription | Port `8000` |
| Translation | Configured translation endpoint | App default `127.0.0.1:8007` |
| Hy-MT2 | Optional local translation service, `tencent/Hy-MT2-1.8B` | `127.0.0.1:8009` |
| OmniVoice | Text-to-speech | `127.0.0.1:8004` |

The translation endpoint must point to a compatible service that is actually running; the app's default address does not itself start one. The repository also contains a translation service with SGLang/Ollama provider code. See [Hy-MT2 setup](ai-services/translation-hymt/README.md) for its installation, model provisioning, configuration, and tests, and [OmniVoice environment](ai-services/omnivoice/README.md) for its tested GPU environment. Model availability, language support, and latency depend on the selected service and hardware.

## Windows installer

An initial WSL-based Windows installer is available in [installer/README.md](installer/README.md). It provisions PostgreSQL and the AI services in an isolated distribution. Test it on a clean supported machine before use at an event; listener LAN access and certificate trust need additional setup.

## Getting started

The app, database, and AI services are separate processes. The included Docker Compose file starts **PostgreSQL only**; it does not start the app or AI services.

1. Start PostgreSQL from the repository root:

   ```bash
   docker compose up -d
   ```

2. Configure `app/.env` for your environment, including `DATABASE_URL`, authentication settings, and the URLs for the selected services. Keep credentials and secrets out of version control. To use Hy-MT2, configure the three translation URL variables described in its [setup guide](ai-services/translation-hymt/README.md#app-connection).

3. Install app dependencies and apply database migrations:

   ```bash
   cd app
   npm ci
   npx prisma migrate deploy
   ```

4. Provision and start the speech, translation, and OmniVoice services in their respective Python environments. Model weights and GPU dependencies must be installed separately; Hy-MT2 and OmniVoice details are linked above.

5. From `app/`, start the custom development server:

   ```bash
   npm run dev
   ```

   Development uses HTTPS and the configured certificate files. For a production build, use `npm run build` followed by `npm start`. The custom server is required for WebSocket transport; see the [transport documentation](docs/architecture/WEBSOCKET_TRANSPORT.md) for TLS configuration and deployment details.

6. On first startup, open `/setup` and enter the one-time setup code printed in the app server terminal. Create an administrator with your own email and password. On an existing installation, you can instead enter an approved account's email and current password to promote that account. The code changes on each server restart and setup closes once an administrator exists.

7. Sign in, create and prepare a session, select the listener languages, and start capturing speech. Listeners can join using the session's QR code and select a language. Administrators can create and remove operator accounts and approve account requests under **AI Console → Accounts**. Approval links from older versions no longer work.

Existing installations must apply the new database migration before starting this version. Setup does not delete or change other existing accounts; review any legacy seeded accounts and change their default passwords or remove them separately. The seed command no longer creates default users.

## Session data and cleanup

For newly generated session data, audio is grouped by session ID and runtime/listener logs use the session ID in their filenames. **Clear data** removes these files and the saved transcript while retaining the session. **Delete session** performs the same file cleanup and removes the session record. Stop ongoing recording before using either action so in-flight work does not create new files afterward.

OmniVoice must be reachable for cleanup. If cleanup fails, the app reports an error and retains the session for retry; some files may already have been removed. Older audio or logs created before session-based storage may not be identifiable by this cleanup mechanism.

## Roadmap

### Production readiness

- Support multi-process deployment with a shared session/pubsub store; the current session store is process-local.
- Improve production monitoring, deployment, and recovery procedures.
- Explore hardware detection, automated AI provisioning, and a Windows installer.
- Add recording and replay if required for the intended deployment.

These are directions for future work, not guarantees of completed features or a release schedule.

## Repository layout

```text
app/                       Next.js app, runtime, listener and operator interfaces
  app/runtime/             Speech, translation, TTS, and benchmark runtime code
  app/api/                 Session, listener, and service API routes
  lib/                     Shared app services and utilities
  prisma/                  PostgreSQL schema and migrations
ai-services/
  speech/                  Faster Whisper service
  translation/             Translation service and provider integrations
  translation-hymt/        Local Hy-MT2 translation service
  omnivoice/               OmniVoice service and reference voices
  shared/                  Shared Python WebSocket transport
docs/architecture/         Architecture and transport documentation
docs/decisions/            Architecture decisions
certificates/              Development certificate files
docker-compose.yml         PostgreSQL container
CHANGELOG.md               Historical release notes
```

AI services are private backends. Restrict their network access; their existing HTTP and WebSocket operations do not provide service authentication. The app gateway authenticates service requests. See [WebSocket transport](docs/architecture/WEBSOCKET_TRANSPORT.md) for details.
