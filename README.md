# LiveTranslate

> AI-powered real-time multilingual conference platform.

LiveTranslate is a local-first platform designed to provide high-quality, low-latency translation for conferences, churches, corporate events, classrooms, and live presentations.

The platform captures live speech, transcribes it using AI, translates it into multiple languages, and delivers translations to attendees in near real time while remaining fully under the organizer's control.

---

# 🚀 Latest Release

## v0.6.2 – AI Services Foundation

LiveTranslate v0.6.2 expands the AI platform by introducing the third core AI service: Text-to-Speech.

With Speech, Translation and TTS now following the same service-oriented architecture, the platform establishes the complete AI foundation required for the future conference runtime.

This release also begins the migration of the AI Testing module from individual service validation toward complete end-to-end pipeline testing.

Current AI services:

- 🎙 Speech Service
- 🌍 Translation Service
- 🔊 Text-to-Speech Service (Foundation)

This version focuses on architecture rather than conference features, ensuring every AI capability follows a consistent design before the complete conference pipeline is implemented.

---

# ✨ Features

- 🎙 GPU-accelerated Speech Recognition (Faster Whisper)
- 🌍 Real-time AI Translation (Qwen3 via Ollama)
- 🔊 Text-to-Speech Service Foundation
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

                Browser
                    │
                    ▼
             Next.js Frontend
                    │
                    ▼
             Next.js API Layer
                    │
      ┌─────────────┼─────────────┐
      ▼             ▼             ▼
 Speech        Translation        TTS
 Service         Service        Service
(FastAPI)      (FastAPI)      (FastAPI)
      │             │             │
      ▼             ▼             ▼
Faster Whisper     Ollama      Kokoro-82M
      │             │             │
      └─────────────┴─────────────┘
                    ▼
               NVIDIA GPU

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

**Current Version:** **v0.6.2 – AI Services Foundation**

---

## ✅ Completed

### Platform

- ✅ Monorepo architecture
- ✅ Next.js frontend
- ✅ Authentication
- ✅ Operator Console
- ✅ Modular AI Console
- ✅ Shared AI Console layout
- ✅ Docker configuration
- ✅ Feature-oriented architecture

---

### Speech Service

- ✅ Faster Whisper (large-v3)
- ✅ CUDA acceleration
- ✅ Continuous microphone transcription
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
- ✅ Multi-language translation
- ✅ Unified REST API
- ✅ Health monitoring
- ✅ Configuration monitoring
- ✅ Performance metrics
- ✅ Runtime logging

### Text-to-Speech Service

- ✅ Dedicated TTS Service
- ✅ FastAPI architecture
- ✅ Unified REST API
- ✅ Health monitoring
- ✅ Configuration monitoring
- ✅ Runtime metrics
- ✅ Runtime logging
- 🚧 Kokoro-82M integration


---

### AI Console

#### ✅ Monitoring

- Speech monitoring
- Translation monitoring
- Health dashboard
- Configuration dashboard
- Performance dashboard
- Automatic polling

#### ✅ Control Center

- Speech configuration
- Translation configuration
- Administrative actions

#### ✅ Testing

- Speech Service testing
- Translation Service testing
- AI Testing workspace
- Upload Audio testing
- Live Microphone testing
- 🚧 End-to-End Pipeline testing
- 🚧 Text-to-Speech testing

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

### v0.6.2 – AI Services Foundation

Current work:

- Kokoro-82M integration
- TTS Testing Console
- End-to-End AI Pipeline
- Pipeline benchmarking
- Pipeline latency metrics

---

# 🛣 Roadmap

## ✅ Completed

- AI Core Platform
- Speech Service
- Translation Service
- AI Monitoring
- AI Control Center
- AI Testing
- Unified AI Logs

---

## 🚧 Current

### v0.6.2

AI Services Foundation

- TTS Service
- Kokoro Integration
- TTS Testing
- End-to-End Pipeline

---

## ⏳ Planned

### v0.6.3

Conference Runtime Foundation

- Session Manager
- Audience Manager
- Broadcast Hub
- Listener Registry
- Language Manager

### v0.6.4

AI Pipeline Testing

- Speech Validation
- Translation Validation
- TTS Validation
- End-to-End Pipeline
- Benchmarking
- JSON Inspection
- Performance Reports

### v0.6.5

GPU & Runtime Monitoring

- GPU
- CUDA
- VRAM
- CPU
- RAM
- Queue Size
- Service Uptime

### v0.7

Listener Experience

### v0.8

Conference Runtime

### v0.9

Windows Installer

### v1.0

Production Release
---

# 🛠 Technology Stack

# 🐍 Python Runtime

Each AI service owns its own isolated Python environment.

| Service | Python Version |
|----------|----------------|
| Speech Service | 3.14 |
| Translation Service | 3.14 |
| TTS Service | 3.12 |

This separation allows each AI engine to use the Python version that provides the best compatibility with its dependencies while maintaining a unified platform architecture.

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
- CUDA

## Database

- PostgreSQL

---

# 🎯 Vision

LiveTranslate is being built as a professional, privacy-focused multilingual conference platform.

Current conference pipeline:

Speaker
    ↓
Speech Service
    ↓
Original Transcript
    ↓
Translation Manager
    ↓
Text-to-Speech Service
    ↓
Listener Devices

The platform follows four core principles:

- Local-first AI
- Low latency
- High translation quality
- Modular AI services

---

# 🧩 Design Principles

LiveTranslate follows a service-oriented architecture.

Each AI capability is implemented as an independent service behind a centralized Next.js API layer.

Current AI services:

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

This architecture allows AI engines to evolve independently while maintaining a consistent administrative experience.

---

# 📄 Documentation

Documentation available in the `docs/` folder:

- Architecture Decision Records (ADR)
- System Architecture
- Development Roadmap
- CHANGELOG