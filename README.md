# LiveTranslate

> AI-powered real-time multilingual conference platform.

LiveTranslate is a local-first platform designed to provide high-quality, low-latency translation for conferences, churches, corporate events, classrooms, and live presentations.

The platform captures live speech, transcribes it using AI, translates it into multiple languages, synthesizes natural speech, and continuously delivers multilingual audio to attendees in near real time while remaining fully under the organizer's control.

---

# 🚀 Latest Release

## v0.7.0 – Runtime Pipeline & Multi-Provider TTS Foundation

LiveTranslate v0.7.0 represents the completion of the first Runtime Pipeline.

The platform now executes a complete end-to-end AI workflow:

Speech → Translation → Text-to-Speech

using independent Runtime components capable of selecting providers, models and voices without exposing AI-specific implementation details to the frontend.

This release also introduces the foundation for a provider-based Text-to-Speech architecture, allowing multiple TTS engines to coexist behind a unified Runtime Router.

Current AI Services:

- 🎙 Speech Service
- 🌍 Translation Service
- [TranslateGemma 4B NF4 local translation service](ai-services/translation-gemma/README.md) (port 8008)
- 🔊 TTS Router

Current AI Providers:

Speech

- Faster Whisper

Translation

- Qwen3 (Ollama)

Text-to-Speech

- Kokoro
- Chatterbox (Integration in progress)

This architecture prepares the platform for continuous multilingual streaming and future AI provider expansion.

---

# ✨ Features

- 🎙 GPU-accelerated Speech Recognition (Faster Whisper)
- 🌍 AI Translation (Qwen3 via Ollama)
- 🔊 Multilingual Text-to-Speech
- ⚙ Runtime-driven AI orchestration
- 🌐 Centralized Language Registry
- 🔀 Multi-provider TTS Routing
- ⚡ End-to-End Runtime Pipeline
- 🚀 Parallel TTS Generation
- 📊 Pipeline Benchmark Dashboard
- 📈 Live Runtime Metrics
- ❤️ AI Health Monitoring
- 📜 Unified AI Logs
- 🎛 AI Control Center
- 🧪 AI Testing Console
- ⚡ Local-first architecture
- 🔒 Privacy-first deployment
- 🐳 Docker support
- 👥 Conference session management

---

# 🏗 Architecture

```text
                 Browser
                     │
                     ▼
              Next.js Frontend
                     │
                     ▼
             Conference Runtime
                     │
      ┌──────────────┼──────────────┐
      ▼              ▼              ▼
 Speech Runtime Translation Runtime TTS Runtime
      │              │              │
      ▼              ▼              ▼
 Speech        Translation      TTS Router
 Service         Service            │
(FastAPI)      (FastAPI)            │
      │              │        ┌─────┴───────────┐
      ▼              ▼        ▼                 ▼
Faster Whisper     Ollama   Kokoro        Chatterbox
                             :8002           :8003
      │              │             │
      └──────────────┴─────────────┴───────────────
                            ▼
                      NVIDIA GPU
```

The Runtime layer completely decouples the frontend from the AI engines.

The frontend never communicates directly with providers, models or voices.

Instead, each Runtime is responsible for:

- Provider selection
- Model selection
- Voice selection
- Language mapping
- AI orchestration
- Performance monitoring

This allows new AI engines to be integrated without requiring frontend changes.

---
# 📁 Repository Structure

```text
LiveTranslate/
│
├── app/
│   ├── app/
│   ├── components/
│   │   └── ai/
│   │       ├── monitoring/
│   │       ├── control-center/
│   │       ├── testing/
│   │       ├── logs/
│   │       └── console-sidebar.tsx
│   │
│   ├── runtime/
│   │   ├── speech-runtime.ts
│   │   ├── translation-runtime.ts
│   │   ├── tts-runtime.ts
│   │   ├── pipeline.ts
│   │   ├── pipeline-benchmark.ts
│   │   ├── language-registry.ts
│   │   ├── session-manager.ts
│   │   └── listener-manager.ts
│   │
│   ├── hooks/
│   ├── lib/
│   └── prisma/
│
├── ai-services/
│   ├── speech/
│   ├── translation/
│   ├── tts/
│   ├── shared/
│   └── models/
│
├── docs/
│   ├── architecture/
│   ├── decisions/
│   └── roadmap/
│
├── docker-compose.yml
├── README.md
├── CHANGELOG.md
└── .gitignore
```

External AI engines are intentionally maintained outside this repository.

```text
C:\AI
│
├── LiveTranslate2.0
│
└── vendors
    ├── chatterbox
    ├── ...
```

This keeps LiveTranslate independent from third-party repositories while allowing provider upgrades through a simple `git pull`.

---

# 🚀 Current Status

**Current Version**

**v0.7.0 – Runtime Pipeline & Multi-Provider TTS Foundation**

---

# ✅ Completed

## Platform

- ✅ Monorepo architecture
- ✅ Next.js frontend
- ✅ Authentication
- ✅ Operator Console
- ✅ Modular AI Console
- ✅ Runtime architecture
- ✅ Runtime Pipeline
- ✅ Pipeline Benchmarking
- ✅ Shared Runtime layout
- ✅ Centralized Language Registry
- ✅ Docker configuration
- ✅ Feature-oriented architecture

---

## 🎙 Speech Service

- ✅ Dedicated Speech Service
- ✅ Faster Whisper (large-v3)
- ✅ CUDA acceleration
- ✅ Continuous microphone transcription
- ✅ Runtime integration
- ✅ Unified REST API
- ✅ Health monitoring
- ✅ Configuration monitoring
- ✅ Performance metrics
- ✅ Runtime logging

---

## 🌍 Translation Service

- ✅ Dedicated Translation Service
- ✅ Ollama integration
- ✅ Qwen3 14B
- ✅ Runtime integration
- ✅ Multi-language translation
- ✅ Parallel translation pipeline
- ✅ Optimized prompting
- ✅ Unified REST API
- ✅ Health monitoring
- ✅ Configuration monitoring
- ✅ Performance metrics
- ✅ Runtime logging

Current optimization work reduced translation latency dramatically and established the foundation for future streaming translation.

---

## 🔊 Text-to-Speech Runtime

Current provider:

- ✅ Kokoro-82M

Provider architecture:

- ✅ Runtime provider abstraction
- ✅ Runtime model selection
- ✅ Runtime voice selection
- ✅ Runtime language selection
- ✅ Parallel synthesis
- ✅ Browser audio playback
- ✅ Generated audio endpoint
- ✅ Runtime integration
- ✅ Unified REST API
- ✅ Health monitoring
- ✅ Configuration monitoring
- ✅ Runtime metrics
- ✅ Runtime logging

Upcoming provider:

- 🚧 Chatterbox (CUDA)

Future providers:

- ElevenLabs
- Azure Speech
- Google Speech
- OpenAI
- XTTS
- F5-TTS

Supported languages today:

- ✅ English
- ✅ Portuguese
- ✅ Spanish
- ✅ French
- ✅ German*
- ✅ Dutch*
- ✅ Italian
- ✅ Hindi
- ✅ Chinese
- ✅ Japanese

\* Currently using temporary English voices until native models are integrated.

---

# 🐍 Python Runtime

Each AI component owns its own isolated Python environment.

| Component | Python |
|------------|---------|
| Speech Service | 3.14 |
| Translation Service | 3.14 |
| TTS Router | 3.12 |
| Kokoro Provider | 3.12 |
| Chatterbox Provider | 3.12 |

This separation allows each AI provider to evolve independently while keeping the Runtime stable and avoiding dependency conflicts.

---

# 🖥 AI Console

## ✅ Monitoring

The AI Monitoring module provides real-time operational visibility into every Runtime service.

Current capabilities:

- Speech monitoring
- Translation monitoring
- TTS monitoring
- Runtime Health dashboard
- Runtime Configuration dashboard
- Runtime Performance dashboard
- Automatic polling
- Live status indicators

Monitoring is intentionally read-only to ensure operational safety during live conferences.

---

## ✅ Control Center

The AI Control Center centralizes Runtime configuration.

Current capabilities:

- Speech configuration
- Translation configuration
- TTS configuration
- Administrative actions
- Runtime provider configuration
- Runtime model configuration
- Runtime voice configuration

Future releases will allow provider switching without restarting services.

---

## ✅ Testing

The AI Testing module validates every Runtime independently.

Current capabilities:

- Speech testing
- Translation testing
- TTS testing
- Live microphone testing
- Audio upload testing
- Runtime Pipeline testing
- End-to-End Pipeline testing
- Pipeline Benchmarking

The Pipeline Benchmark provides latency measurements for every Runtime stage:

- Speech
- Translation
- Text-to-Speech
- Total Pipeline

This benchmark became one of the primary development tools for optimizing latency.

---

## ✅ Logs

Unified Runtime logging.

Capabilities:

- Multi-service aggregation
- Service filtering
- Severity filtering
- Automatic refresh
- Runtime diagnostics
- Log clearing

Supported services:

- Speech
- Translation
- TTS

---

# 🚧 Current Development

# v0.7.0 — Runtime Pipeline

Current progress:

## ✅ Runtime

- Runtime Pipeline
- Shared Runtime Types
- Runtime Metrics
- Runtime Diagnostics
- Language Registry
- Runtime Provider Selection

---

## ✅ Pipeline

- End-to-End Pipeline
- Pipeline Benchmark
- Parallel TTS
- Runtime Performance Metrics

---

## ✅ Translation

- Qwen3 optimization
- Prompt optimization
- Translation benchmarking
- Multi-language batching
- Parallel translation architecture
- Runtime metrics

---

## 🚧 Text-to-Speech

Current work:

- Chatterbox CUDA integration
- Multi-provider TTS Router
- Provider benchmarking
- Voice benchmarking
- Runtime provider comparison

Architecture decision:

Each TTS engine will become an independent AI service with its own isolated Python environment.

Current providers:

- Kokoro

Upcoming providers:

- Chatterbox

Future providers:

- ElevenLabs
- Azure Speech
- XTTS
- F5-TTS

---

# 📊 Current Performance

Current measurements (development hardware)

Speech

- Faster Whisper (CUDA)
- Near real-time transcription

Translation

- Qwen3 14B (Ollama)
- ~4–7 seconds (single language)
- Parallel multi-language architecture

Text-to-Speech

- Kokoro
- ~1 second synthesis
- CUDA acceleration

Pipeline

- End-to-End Runtime Pipeline operational
- Pipeline Benchmark integrated
- Continuous optimization in progress

---

# 🎯 Immediate Goals

Current priorities:

1. Complete Chatterbox microservice
2. Multi-provider TTS Router
3. Provider Benchmark Dashboard
4. Streaming Runtime
5. Continuous multilingual audio

The project is now transitioning from independent AI services toward a unified AI Runtime platform.

---

# 🛣 Roadmap

## ✅ Completed

### AI Core Platform

- AI Runtime architecture
- Modular AI Services
- Runtime Pipeline
- Runtime Metrics
- Runtime Diagnostics
- Language Registry
- Pipeline Benchmarking

---

### Speech

- Faster Whisper integration
- CUDA acceleration
- Runtime integration
- Health monitoring
- Performance metrics

---

### Translation

- Ollama integration
- Qwen3 14B
- Runtime integration
- Multi-language translation
- Translation optimization
- Parallel translation architecture

---

### Text-to-Speech

- Kokoro integration
- Runtime provider abstraction
- Runtime model selection
- Runtime voice selection
- Runtime language mapping
- Parallel synthesis

---

### AI Console

- Monitoring
- Control Center
- Testing
- Logs

---

# 🚧 Current

## v0.7.0 — Runtime Pipeline

Current work

### Runtime

- ✅ Runtime Pipeline
- ✅ Pipeline Benchmark
- ✅ Runtime Metrics
- ✅ Runtime Diagnostics
- ✅ Language Registry

### Translation

- ✅ Optimized prompts
- ✅ Parallel architecture
- 🚧 Continuous optimization

### Text-to-Speech

- 🚧 Chatterbox CUDA service
- 🚧 Multi-provider Router
- 🚧 Provider benchmarking
- 🚧 Voice benchmarking
- 🚧 Runtime comparison

---

# ⏳ Planned

## v0.8.0 — Streaming Runtime

The Runtime begins processing continuous audio instead of complete recordings.

Planned features:

- Conference Runtime
- Audio Stream Manager
- AudioChunk model
- Stream Buffer
- Sequence Manager
- Streaming Translation
- Streaming Text-to-Speech
- Continuous multilingual audio
- Automatic listener synchronization

Target pipeline:

```text
Speaker

↓

Speech Runtime

↓

Translation Runtime

↓

TTS Runtime

↓

Audio Queue

↓

Continuous Listener Stream
```

---

## v0.9.0 — Listener Experience

Focus shifts from AI processing to attendee experience.

Planned features:

- QR Code conference access
- Automatic language selection
- Plug-and-listen workflow
- Buffer recovery
- Late join synchronization
- Automatic audio synchronization
- Low-latency playback
- Conference health monitoring

---

## v1.0 — Production Release

Production-ready platform.

Planned features:

- Multiple simultaneous conferences
- Windows installer
- Automatic AI installation
- Runtime Hardware Detection
- Runtime Provider Configuration
- AI Configuration Center
- Production deployment tools
- Recording & replay
- Production monitoring

---

# 🛠 Technology Stack

## Frontend

- Next.js
- React
- TypeScript
- Tailwind CSS
- Prisma

---

## Backend

- FastAPI
- Python

---

## Artificial Intelligence

Speech

- Faster Whisper

Translation

- Ollama
- Qwen3

Text-to-Speech

- Kokoro
- Chatterbox (in progress)

Future providers

- ElevenLabs
- Azure Speech
- XTTS
- F5-TTS

Infrastructure

- CUDA
- NVIDIA GPU

---

## Database

- PostgreSQL

---

# 🎯 Vision

LiveTranslate is being built as a professional, privacy-focused multilingual conference platform.

Its objective is to reproduce the experience of a professional simultaneous interpreter while remaining entirely under the event organizer's control.

The attendee experience should be effortless:

1. Join the conference.
2. Select a language.
3. Plug in headphones.
4. Listen continuously while the speaker talks.

The platform should disappear into the background.

The audience should focus entirely on the speaker.

---

# 🌍 Long-Term Runtime Vision

```text
                Speaker
                    │
                    ▼
           Speech Runtime
                    │
                    ▼
        Translation Runtime
                    │
                    ▼
             TTS Runtime
                    │
                    ▼
          Conference Runtime
                    │
                    ▼
          Continuous Audio Stream
                    │
        ┌───────────┼───────────┐
        ▼           ▼           ▼
    Browser     Mobile App   ProPresenter
```

Every Runtime remains independent.

Every provider remains replaceable.

The conference experience remains identical regardless of the underlying AI engines.

---

# 🧩 Design Principles

LiveTranslate follows a Runtime-first architecture.

The Runtime is responsible for:

- AI orchestration
- Provider selection
- Model selection
- Voice selection
- Language mapping
- Performance monitoring
- AI diagnostics

The frontend never communicates directly with AI providers.

Instead, every request flows through the Runtime.

Each AI capability is implemented as an independent service.

Speech

- Faster Whisper

Translation

- Qwen3 / Ollama

Text-to-Speech

- Kokoro
- Chatterbox
- Future providers

This architecture allows AI engines to evolve independently without requiring frontend changes.

---

## AI Console Philosophy

The AI Console is organized into independent operational modules.

Monitoring

Observe

Control Center

Configure

Testing

Validate

Logs

Investigate

Each module has a single responsibility.

Monitoring remains intentionally read-only.

Configuration changes are performed exclusively through the Control Center, reducing operational risk during live conferences.

---

## Runtime Philosophy

LiveTranslate is not tied to any specific AI model.

Every AI engine is abstracted behind a Runtime.

Providers can be replaced, upgraded or expanded without changing the conference experience.

This allows LiveTranslate to continuously adopt the best available Speech, Translation and Text-to-Speech technologies while maintaining a stable platform for conference organizers.

---

# 📄 Documentation

Documentation available in the `docs/` folder:

- Architecture Decision Records (ADR)
- Runtime Architecture
- Development Roadmap
- CHANGELOG