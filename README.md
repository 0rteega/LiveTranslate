# LiveTranslate

> AI-powered real-time multilingual conference platform.

LiveTranslate is a local-first platform designed to provide high-quality, low-latency translation for conferences, churches, corporate events, classrooms, and live presentations.

The platform captures live speech, transcribes it using AI, translates it into multiple languages, and delivers translations to attendees in near real time while remaining fully under the organizer's control.

---

# 🚀 Latest Release

## v0.6.1 – Unified AI Logs

LiveTranslate v0.6.1 introduces the first complete observability layer for the AI platform.

The AI Console now provides centralized runtime logging across multiple AI services, allowing administrators to monitor, troubleshoot and validate the platform from a single interface.

Current supported services:

- 🎙 Speech Service
- 🌍 Translation Service

This release standardizes the management interface used by AI services and establishes the foundation for future runtime monitoring, diagnostics and conference operations.

---

# ✨ Features

- 🎙 GPU-accelerated Speech Recognition (Faster Whisper)
- 🌍 Real-time AI Translation (Qwen3 via Ollama)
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
- 🔊 Local Text-to-Speech (planned)

---

# 🏗 Architecture

```text
                Browser
                    │
                    ▼
             Next.js Frontend
                    │
                    ▼
             Next.js API Layer
                    │
        ┌───────────┴───────────┐
        ▼                       ▼
  Speech Service         Translation Service
 (FastAPI)                  (FastAPI)
        │                       │
        ▼                       ▼
 Faster Whisper             Ollama (Qwen3)
        │                       │
        └───────────┬───────────┘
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

**Current Version:** **v0.6.1 – Unified AI Logs**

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

- Speech Engine testing
- Audio upload testing
- Live microphone testing

#### ✅ Logs

- Unified AI Logs
- Multi-service aggregation
- Service filtering
- Level filtering
- Auto refresh
- Clear logs
- Shared logging infrastructure

---

## 🚧 Next Release

### v0.6.2 – Conference Runtime Foundation

- Session Manager
- Audience Manager
- Language Manager
- Broadcast Hub
- Listener Registry
- Runtime event architecture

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

Conference Runtime Foundation

- Session Manager
- Audience Manager
- Language Manager
- Broadcast Hub

---

## ⏳ Planned

### v0.6.3

Live Runtime Dashboard

### v0.6.4

AI Pipeline Testing

### v0.6.5

GPU & Runtime Monitoring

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

```text
Speaker
    ↓
Speech Service
    ↓
Translation Service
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

LiveTranslate follows a service-oriented architecture.

Each AI capability is implemented as an independent service behind a centralized Next.js API layer.

Current AI services:

- Speech Service
- Translation Service
- Text-to-Speech Service (planned)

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