# LiveTranslate

LiveTranslate is a local-first platform for translating live speech at conferences, churches, classrooms, and other events. An operator starts a session, captures speech, and makes translated text and synthesized audio available to listeners in their selected languages.

![LiveTranslate home page with a Start a Session button](docs/screenshots/home.png)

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

## App screenshots

**Operator console** for starting a translation session and managing recent sessions.

![Operator console showing New Session and recent sessions](docs/screenshots/operator-sessions.png)

**Live session** for preparing the conference, monitoring the microphone, and sharing the listener QR code.

![Live session showing Prepare Conference, audio capture, and translation languages](docs/screenshots/operator-live-session.png)

**Listener view** for choosing a translation language after joining a session.

<img src="docs/screenshots/listener-language-picker.jpg" alt="Mobile listener view with Spanish, French, German, and Italian options" width="360">

**AI Control Center** for editing speech and translation settings and reloading the AI services.

![AI Control Center showing Speech, Translation, and OmniVoice settings](docs/screenshots/control-center.png)

**AI Testing** for trying OmniVoice with sample text before a session.

![OmniVoice text-to-speech test with English selected and sample text entered](docs/screenshots/tts-testing.png)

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

## CPU and GPU performance

LiveTranslate can run entirely on a CPU. The bundled speech, translation, and voice services try CUDA independently at startup and fall back to CPU if CUDA is unavailable or initialization fails. A compatible NVIDIA GPU is recommended for live events because it generally speeds up preparation and reduces transcription, translation, and speech synthesis latency. CPU-only performance depends on the processor, available RAM, and the number of target languages and voices.

## Installation

### Windows 10 and Windows 11

The installer targets x64 Windows 10 version 2004 (build 19041) or later and Windows 11. It requires WSL 2 support and virtualization enabled. It attempts to provision CUDA dependencies when it detects an NVIDIA GPU and uses CPU dependencies otherwise. The bundled FlashInfer profile targets compute capability **12.0** when the OmniVoice FlashInfer integration is present. Allow several gigabytes of free space and internet access for the Ubuntu image, dependencies, and models.

1. Download `LiveTranslate-Setup.exe` from the project's releases and run it. If using the ZIP distribution, extract the entire archive and run `Install.cmd` from the extracted folder.
2. Follow Setup. If Windows requests a restart to enable WSL 2, restart and run the installer again. Setup creates a dedicated Ubuntu 24.04 distribution named `LiveTranslate`, provisions PostgreSQL, applies database migrations, and installs the AI services and models.
3. For attendees on phones or tablets, enter the Windows PC's local IPv4 address. They must be on the same network and able to reach the PC. In the EXE wizard, create your first administrator with a password of at least 12 characters. On upgrades, Setup retains the existing administrator. If the ZIP installer leaves first-time account setup pending, open `/setup` in the desktop app and use the one-time setup code it displays.
4. Choose **Open LiveTranslate** at the end of Setup or launch **Start LiveTranslate** from the Windows Start menu. Closing the desktop window stops the app and its services.

For packaging, troubleshooting, and data locations, see the [Windows installer guide](installer/README.md).

[Download LiveTranslate-Setup.exe](../LiveTranslate-Setup.exe)

### Linux

These commands target Ubuntu 24.04 with Node.js 22, Python 3.12 with `venv`, Git, OpenSSL, Docker Compose, and the `libsndfile1` system package. The GPU commands use the project's CUDA 13.0 and NVIDIA compute capability 12.0 profile. For a CPU-only setup, skip the speech CUDA library steps, use the `https://download.pytorch.org/whl/cpu` index for PyTorch and TorchAudio, and install OmniVoice from `requirements.txt` without the CUDA exports. Run the commands from the repository root unless a block changes directory.

Set `LIVETRANSLATE_DEVICE=cpu` in the service environment to force CPU mode. The services report their active device through `/health`.

1. Fetch the pinned OmniVoice fork and start PostgreSQL:

   ```bash
   git submodule update --init --recursive
   docker compose up -d
   ```

   Compose starts PostgreSQL only. The sample database credentials below match the included local Compose setup. For an existing PostgreSQL server, create a database and set `DATABASE_URL` to that server instead.

2. Create `app/.env` with these settings. Generate your own `NEXTAUTH_SECRET` with `openssl rand -hex 32`. If upgrading an existing installation, keep its database URL and authentication secret.

   ```dotenv
   DATABASE_URL="postgresql://livetranslate:livetranslate@127.0.0.1:5432/livetranslate?schema=public"
   NEXTAUTH_SECRET="<generated secret>"
   NEXTAUTH_URL="https://localhost:3000"
   APP_URL="https://localhost:3000"
   TRANSLATION_SERVICE_URL="http://127.0.0.1:8009"
   NEXT_PUBLIC_TRANSLATION_SERVICE_URL="http://127.0.0.1:8009"
   NEXT_PUBLIC_TRANSLATION_API="http://127.0.0.1:8009"
   ```

3. Install app dependencies, apply migrations, and generate a local HTTPS certificate if you do not already have one. Run this from the repository root:

   ```bash
   (
     cd app
     npm ci --legacy-peer-deps &&
       npx prisma generate &&
       npx prisma migrate deploy
   )
   ```

   ```bash
   mkdir -p app/certificates
   (umask 077; openssl req -x509 -newkey rsa:3072 -sha256 -nodes -days 825 \
     -keyout app/certificates/livetranslate-key.pem \
     -out app/certificates/livetranslate-cert.pem \
     -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1')
   ```

4. Install and start each AI service in a separate terminal. Start each block from the repository root. Once installed, reuse the service's virtual environment for subsequent launches.

   **Speech**

   ```bash
   cd ai-services/speech
   python3.12 -m venv .venv
   source .venv/bin/activate
   python -m pip install -r requirements.txt faster-whisper==1.2.1 ctranslate2==4.8.1
   python -m pip install --target .venv/ctranslate2-cuda12 nvidia-cublas-cu12 'nvidia-cudnn-cu12==9.*'
   speech_cuda="$PWD/.venv/ctranslate2-cuda12/nvidia"
   export LD_LIBRARY_PATH="$speech_cuda/cublas/lib:$speech_cuda/cudnn/lib:${LD_LIBRARY_PATH:-}"
   python -m uvicorn app:app --host 127.0.0.1 --port 8000
   ```

   Faster Whisper fetches its model when first loaded.

   **Translation**

   ```bash
   cd ai-services/translation-hymt
   python3.12 -m venv .venv
   source .venv/bin/activate
   python -m pip install torch==2.11.0 --index-url https://download.pytorch.org/whl/cu130
   python -m pip install -r requirements.txt
   python download_model.py
   python app.py
   ```

   **OmniVoice**

   ```bash
   cd ai-services/omnivoice
   python3.12 -m venv .venv
   source .venv/bin/activate
   python -m pip install torch==2.11.0 torchaudio==2.11.0 --index-url https://download.pytorch.org/whl/cu130
   python -m pip install -r requirements-gpu.txt \
     --extra-index-url https://download.pytorch.org/whl/cu130 \
     --extra-index-url https://flashinfer.ai/whl \
     --extra-index-url https://flashinfer.ai/whl/cu130
   export CUDA_HOME=/usr/local/cuda-13.0
   export PATH="$CUDA_HOME/bin:$PATH"
   export LD_LIBRARY_PATH="$CUDA_HOME/lib64:${LD_LIBRARY_PATH:-}"
   export TORCH_CUDA_ARCH_LIST="12.0"
   export FLASHINFER_CUDA_ARCH_LIST="12.0f"
   export OMNIVOICE_ENABLE_FLASHINFER=true
   export OMNIVOICE_ENABLE_CUDA_GRAPH=true
   python -m uvicorn app:app --host 127.0.0.1 --port 8004
   ```

5. In another terminal, open `app/` and start the custom server:

   ```bash
   cd app
   npm run dev
   ```

   Open `https://localhost:3000/setup` and enter the one-time code printed in the terminal. Create your administrator, then sign in. On upgrades, apply the migrations before starting the app and use your existing account. For a production build, run `npm run build` followed by `TLS_KEY=./certificates/livetranslate-key.pem TLS_CERT=./certificates/livetranslate-cert.pem npm start`. See the [transport documentation](docs/architecture/WEBSOCKET_TRANSPORT.md).

### Connect attendee devices

For phones and tablets, use **AI Console → App Settings → Change Network** to set the host's local IPv4 address. Restart LiveTranslate, then share a fresh session QR code. Allow inbound TCP port `3000` on your local network and make sure attendee devices trust the HTTPS certificate. The generated certificate is self-signed.

## Session data and cleanup

For newly generated session data, audio is grouped by session ID and runtime/listener logs use the session ID in their filenames. **Clear data** removes these files and the saved transcript while retaining the session. **Delete session** performs the same file cleanup and removes the session record. Stop ongoing recording before using either action so in-flight work does not create new files afterward.

OmniVoice must be reachable for cleanup. If cleanup fails, the app reports an error and retains the session for retry; some files may already have been removed. Older audio or logs created before session-based storage may not be identifiable by this cleanup mechanism.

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
