# LiveTranslate

> AI-powered real-time conference translation platform.

LiveTranslate is a local-first platform designed to provide high-quality, low-latency translation for conferences, churches, corporate events, and live presentations.

The platform captures live speech, transcribes it using AI, translates it into multiple languages, and delivers translations to attendees in near real time.

---

# 🚀 Latest Release

## v0.5.0 – Unified Speech Pipeline

LiveTranslate v0.5.0 introduces the unified local Speech Engine architecture.

Live microphone transcription now flows through a centralized Next.js API into the local Faster Whisper service, eliminating the previous Base64 pipeline and significantly improving responsiveness.

This release also introduces centralized language mapping, live performance metrics, and lays the architectural foundation for a fully local multilingual conference translation platform.

---

## ✨ Features

- 🎙 GPU-accelerated Speech Recognition (Faster Whisper)
- 🌍 Real-time AI Translation
- 🔊 Local Text-to-Speech (planned)
- 🖥 AI Console for monitoring and diagnostics
- 📊 Live AI performance metrics
- ⚡ Low-latency architecture
- 🔒 Local-first deployment
- 🐳 Docker support
- 👥 Conference session management

---

## 🏗 Architecture

```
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
 Faster Whisper             Ollama (Qwen)
        │                       │
        └───────────┬───────────┘
                    ▼
               NVIDIA GPU
```

---

## 📁 Repository Structure

```
LiveTranslate/
│
├── app/                      # Next.js application
│
├── ai-services/
│   ├── speech/               # Faster Whisper Service
│   ├── translation/          # Qwen Translation Service
│   ├── tts/                  # Future Piper Service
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

## 🚀 Current Status

**Current Version:** **v0.5.0 – Unified Speech Pipeline**

### ✅ Completed

### Platform

- ✅ Monorepo architecture
- ✅ Next.js frontend
- ✅ Authentication
- ✅ Operator Console
- ✅ AI Console
- ✅ Docker configuration

### Speech Engine

- ✅ Faster Whisper (large-v3)
- ✅ CUDA acceleration
- ✅ Speech Engine monitoring
- ✅ Whisper model management
- ✅ Audio upload testing
- ✅ End-to-end transcription
- ✅ Live microphone transcription
- ✅ Continuous audio chunking
- ✅ Unified Speech API
- ✅ Language mapping layer
- ✅ Live performance metrics

### Translation Engine

- ✅ Dedicated Translation Service
- ✅ Ollama integration
- ✅ Qwen3 support
- ✅ REST API
- ✅ Multi-language translation

### 🚧 In Progress

- 📊 Translation performance metrics
- 📱 Listener experience
- 🔊 Local Text-to-Speech

### 🎯 Next Milestone

**v0.5.1 – Translation Metrics & AI Dashboard**

---

## 🛣 Roadmap

### ✅ Completed

- Monorepo architecture
- AI Console
- Operator Console
- Local Speech Service
- Local Translation Service
- Live microphone transcription
- Unified Speech Pipeline
- Speech performance metrics

### 🚧 Current

- Translation metrics
- AI performance dashboard
- Listener experience

### ⏳ Planned

- Local Text-to-Speech (Piper)
- Listener audio streaming
- Conference mode
- Session recording
- ProPresenter integration
- Performance benchmarking
- Docker deployment

---

## 🛠 Technology Stack

### Frontend

- Next.js
- React
- TypeScript
- Tailwind CSS
- Prisma

### Backend

- FastAPI
- Python

### Artificial Intelligence

- Faster Whisper
- Ollama
- Qwen3
- CUDA

### Database

- PostgreSQL

---

## 🎯 Vision

LiveTranslate is being built as a professional, privacy-focused platform for multilingual live events.

The complete conference pipeline is:

```text
Speaker
    ↓
Operator Console
    ↓
Speech Engine
    ↓
Translation Engine
    ↓
Listener Devices
```

The project is guided by four principles:

- Local-first AI
- Low latency
- High translation accuracy
- Modular AI architecture

---

## 🧩 Design Principles

LiveTranslate follows a service-oriented architecture.

Each AI capability is implemented as an independent service behind a centralized Next.js API layer.

Current services include:

- Speech Service (Faster Whisper)
- Translation Service (Qwen / Ollama)
- Text-to-Speech Service (planned)

This architecture allows AI engines to be replaced or upgraded without affecting the user interface or conference workflow.

---

## 📄 Documentation

Additional documentation is available in the `docs/` folder.

- Architecture Decision Records (ADR)
- Project Architecture
- Development Roadmap
- CHANGELOG