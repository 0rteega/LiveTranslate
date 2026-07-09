# LiveTranslate

> AI-powered real-time multilingual conference platform.

LiveTranslate is a local-first platform designed to provide high-quality, low-latency translation for conferences, churches, corporate events, classrooms, and live presentations.

The platform captures live speech, transcribes it using AI, translates it into multiple languages, synthesizes natural speech, and delivers multilingual audio to attendees in near real time while remaining fully under the organizer's control.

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

This architecture prepares the platform for the upcoming Conference Runtime and complete end-to-end AI pipeline.

---

# ✨ Features

- 🎙 GPU-accelerated Speech Recognition (Faster Whisper)
- 🌍 AI Translation (Qwen3 via Ollama)
- 🔊 Multilingual Text-to-Speech (Kokoro-82M)
- ⚙ Runtime-driven AI orchestration
- 📊 AI Monitoring Dashboard
- 🎛 AI Control Center
- 🧪 AI Testing Console
- 📜 Unified AI Logs
- 📈 Live AI Performance Metrics
- ❤️ Live AI Health Monitoring
- 🌐 Centralized Language Registry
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
│   │   └── language-registry.ts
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
- ✅ Shared AI Console layout
- ✅ Runtime architecture
- ✅ Centralized Language Registry
- ✅ Docker configuration
- ✅ Feature-oriented architecture

---

### Speech Service

- ✅ Faster Whisper (large-v3)
- ✅ CUDA acceleration
- ✅ Continuous microphone transcription
- ✅ Unified REST API
- ✅ Runtime integration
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
- ✅ Runtime integration
- ✅ Runtime provider selection
- ✅ Runtime model selection
- ✅ Runtime voice selection
- ✅ Browser audio playback
- ✅ Generated audio endpoint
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
- Audio upload testing
- Live microphone testing
- Translation testing
- TTS testing
- Pipeline workspace (foundation)

#### ✅ Logs

- Unified AI Logs
- Multi-service aggregation
- Service filtering
- Level filtering
- Auto refresh
- Clear logs
- Shared logging infrastructure

---

## 🚧 Current Development

### v0.7.0 – End-to-End Conference Pipeline

Current work:

- Complete AI Pipeline
- Upload Audio → Speech
- Translation Pipeline
- TTS Pipeline
- Pipeline benchmarking
- Pipeline latency metrics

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

### v0.7.0

End-to-End Conference Pipeline

- Audio Upload
- Speech
- Translation
- TTS
- Pipeline Metrics
- Performance Report

---

## ⏳ Planned

### v0.7.1

Conference Runtime Foundation

- Session Manager
- Audience Manager
- Broadcast Hub
- Listener Registry
- Language Manager
- Runtime Audio Cache

### v0.7.2

Pipeline Validation

- Speech Validation
- Translation Validation
- TTS Validation
- JSON Inspection
- Benchmark Reports

### v0.7.3

Runtime Monitoring

- GPU
- CUDA
- VRAM
- CPU
- RAM
- Queue Size
- Service Uptime
- Runtime Diagnostics

### v0.8

Conference Experience

- Speaker Console
- Audience Portal
- Live Streaming
- QR Code Access
- Real-time Broadcast

### v0.9

Installer & Deployment

- Windows Installer
- Automatic AI Setup
- One-click Deployment

### v1.0

Production Release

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

Target conference pipeline:

```text
Speaker
    ↓
Speech Runtime
    ↓
Speech Service
    ↓
Transcript
    ↓
Translation Runtime
    ↓
Translation Service
    ↓
TTS Runtime
    ↓
TTS Service
    ↓
Listener Devices
```

The platform follows four core principles:

- Local-first AI
- Low latency
- High translation quality
- Modular AI services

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

This Runtime-first architecture allows AI engines to evolve independently while maintaining a consistent administrative experience.

---

# 📄 Documentation

Documentation available in the `docs/` folder:

- Architecture Decision Records (ADR)
- System Architecture
- Development Roadmap
- CHANGELOG