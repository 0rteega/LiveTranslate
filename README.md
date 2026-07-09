# LiveTranslate

> AI-powered real-time multilingual conference platform.

LiveTranslate is a local-first platform designed to provide high-quality, low-latency translation for conferences, churches, corporate events, classrooms, and live presentations.

The platform captures live speech, transcribes it using AI, translates it into multiple languages, synthesizes natural speech, and continuously delivers multilingual audio to attendees in near real time while remaining fully under the organizer's control.

---

# 🚀 Latest Release

## v0.6.3 – Runtime Architecture & Kokoro TTS

LiveTranslate v0.6.3 introduces the first Runtime-driven AI architecture.

Instead of allowing the frontend to directly select providers, models and voices, the platform now delegates these responsibilities to dedicated Runtime components.

This release also completes the initial multilingual Text-to-Speech implementation using Kokoro-82M and establishes a common Runtime architecture shared by Speech, Translation and TTS.

Current AI services:

- 🎙 Speech Service
- 🌍 Translation Service
- 🔊 Text-to-Speech Service

Current Runtime:

- 🎙 Speech Runtime
- 🌍 Translation Runtime
- 🔊 TTS Runtime

This architecture prepares the platform for the upcoming Conference Runtime and continuous multilingual streaming.

---

# ✨ Features

- 🎙 GPU-accelerated Speech Recognition (Faster Whisper)
- 🌍 AI Translation (Qwen3 via Ollama)
- 🔊 Multilingual Text-to-Speech (Kokoro-82M)
- ⚙ Runtime-driven AI orchestration
- 🌐 Centralized Language Registry
- 📊 AI Monitoring Dashboard
- 🎛 AI Control Center
- 🧪 AI Testing Console
- 📜 Unified AI Logs
- 📈 Live AI Performance Metrics
- ❤️ Live AI Health Monitoring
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
 Speech        Translation         TTS
 Service         Service         Service
(FastAPI)      (FastAPI)       (FastAPI)
      │              │              │
      ▼              ▼              ▼
Faster Whisper     Ollama      Kokoro-82M
      │              │              │
      └──────────────┴──────────────┘
                     ▼
                NVIDIA GPU
```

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
│   ├── models/
│   └── shared/
│
├── docs/
│   ├── architecture/
│   └── decisions/
│
├── docker-compose.yml
├── README.md
├── CHANGELOG.md
└── .gitignore
```

---

# 🚀 Current Status

**Current Version:** **v0.6.3 – Runtime Architecture & Kokoro TTS**

---

## ✅ Completed

### Platform

- ✅ Monorepo architecture
- ✅ Next.js frontend
- ✅ Authentication
- ✅ Operator Console
- ✅ Modular AI Console
- ✅ Runtime architecture
- ✅ Shared AI Console layout
- ✅ Centralized Language Registry
- ✅ Docker configuration
- ✅ Feature-oriented architecture

---

### Speech Service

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

### Translation Service

- ✅ Dedicated Translation Service
- ✅ Ollama integration
- ✅ Qwen3 14B
- ✅ Runtime integration
- ✅ Multi-language translation
- ✅ Unified REST API
- ✅ Health monitoring
- ✅ Configuration monitoring
- ✅ Performance metrics
- ✅ Runtime logging

---

### Text-to-Speech Service

- ✅ Dedicated TTS Service
- ✅ Kokoro-82M integration
- ✅ Runtime provider selection
- ✅ Runtime model selection
- ✅ Runtime voice selection
- ✅ Browser audio playback
- ✅ Generated audio endpoint
- ✅ Runtime integration
- ✅ Unified REST API
- ✅ Health monitoring
- ✅ Configuration monitoring
- ✅ Runtime metrics
- ✅ Runtime logging

Supported languages:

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

\* Currently using temporary English voices.

---

### AI Console

#### ✅ Monitoring

- Speech monitoring
- Translation monitoring
- TTS monitoring
- Health dashboard
- Configuration dashboard
- Performance dashboard
- Automatic polling

#### ✅ Control Center

- Speech configuration
- Translation configuration
- TTS configuration
- Administrative actions

#### ✅ Testing

- Speech testing
- Translation testing
- TTS testing
- Live microphone testing
- Upload audio testing
- End-to-End Pipeline testing

#### ✅ Logs

- Unified AI Logs
- Multi-service aggregation
- Service filtering
- Level filtering
- Auto refresh
- Clear logs

---

## 🚧 Current Development

# v0.7.0 – Runtime Foundation

Current work:

- End-to-End Runtime Pipeline
- Runtime cleanup
- Pipeline diagnostics
- Pipeline benchmarking
- Shared Runtime types
- Chatterbox TTS integration
- Runtime provider comparison
- Voice benchmarking
- Language/provider mapping

---

# 🛣 Roadmap

## ✅ Completed

- AI Core Platform
- Speech Service
- Translation Service
- TTS Service
- Runtime Architecture
- AI Monitoring
- AI Control Center
- AI Testing
- Unified AI Logs

---

## 🚧 Current

### v0.7.0 — Runtime Foundation

- Runtime Pipeline
- Speech Runtime
- Translation Runtime
- TTS Runtime
- End-to-End Pipeline
- Parallel TTS
- Pipeline Metrics
- Performance Reports
- Chatterbox TTS Provider
- Runtime Provider Benchmarking
- Language/Provider Mapping

---

## ⏳ Planned

### v0.8.0 — Live Streaming Runtime

- Conference Manager
- Audio Stream Manager
- Stream Buffer
- AudioChunk model
- Sequence Manager
- Continuous audio streaming
- Automatic listener synchronization
- Session cleanup

---

### v0.9.0 — Listener Experience

- QR Code room access
- Automatic language selection
- Plug headphones and listen
- Continuous multilingual audio
- Live conference synchronization
- Buffer recovery
- Late join synchronization

---

### v1.0 — Production Release

- Multiple simultaneous conferences
- Production Runtime
- Recording & replay
- Windows installer
- AI Console Configuration Center
- Production deployment tools

---

# 🐍 Python Runtime

Each AI service owns its own isolated Python environment.

| Service | Python Version |
|----------|----------------|
| Speech Service | 3.14 |
| Translation Service | 3.14 |
| TTS Service | 3.12 |

This separation allows each AI engine to use the Python version that provides the best compatibility with its dependencies while maintaining a unified Runtime architecture.

---

# 🛠 Technology Stack

## Frontend

- Next.js
- React
- TypeScript
- Tailwind CSS
- Prisma

## Backend

- FastAPI
- Python

## Artificial Intelligence

- Faster Whisper
- Ollama
- Qwen3
- Kokoro-82M
- CUDA

## Database

- PostgreSQL

---

# 🎯 Vision

LiveTranslate is being built as a professional, privacy-focused multilingual conference platform.

The objective is to reproduce the experience of a professional simultaneous interpreter.

The attendee should simply:

1. Join the conference.
2. Select a language.
3. Plug in their headphones.
4. Focus entirely on the speaker while continuously receiving translated audio with minimal latency.

Target Runtime architecture:

```text
Speaker
    ↓
Speech Runtime
    ↓
Translation Runtime
    ↓
TTS Runtime
    ↓
Conference Runtime
    ↓
Continuous Audio Stream
    ↓
Listener Devices
```

The platform follows four core principles:

- Local-first AI
- Low latency
- High translation quality
- Continuous multilingual audio streaming

---

# 🧩 Design Principles

LiveTranslate follows a Runtime-driven architecture.

The Runtime is responsible for:

- AI orchestration
- Provider selection
- Model selection
- Voice selection
- Language management

Each AI capability is implemented as an independent service:

- Speech Service (Faster Whisper)
- Translation Service (Qwen3 / Ollama)
- Text-to-Speech Service (Kokoro-82M)

The AI Console is organized into independent operational modules:

- Monitoring
- Control Center
- Testing
- Logs

Each module has a single responsibility:

- 📊 Monitoring → Observe
- 🎛 Control Center → Configure
- 🧪 Testing → Validate
- 📜 Logs → Investigate

Monitoring is intentionally read-only.

Configuration changes are performed exclusively through the Control Center, reducing operational risk during live conferences.

This Runtime-first architecture allows AI engines to evolve independently while maintaining a consistent conference experience.

---

# 📄 Documentation

Documentation available in the `docs/` folder:

- Architecture Decision Records (ADR)
- System Architecture
- Development Roadmap
- CHANGELOG