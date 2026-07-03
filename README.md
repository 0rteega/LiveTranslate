# LiveTranslate

> AI-powered real-time conference translation platform.

LiveTranslate is a local-first platform designed to provide high-quality, low-latency translation for conferences, churches, corporate events, and live presentations.

The platform captures live speech, transcribes it using AI, translates it into multiple languages, and delivers translations to attendees in near real time.

---

# 🚀 Latest Release

## v0.5.1 – AI Monitoring Dashboard

LiveTranslate v0.5.1 introduces the first complete AI Monitoring Dashboard.

The platform now provides real-time monitoring of the Speech Engine and Translation Engine, including live health status, configuration inspection and performance metrics.

This release establishes the operational foundation of LiveTranslate by separating monitoring from administration and introducing the first feature-oriented AI module architecture.

---

## ✨ Features

- 🎙 GPU-accelerated Speech Recognition (Faster Whisper)
- 🌍 Real-time AI Translation (Qwen 3 via Ollama)
- 📊 AI Monitoring Dashboard
- ❤️ Live AI Health Monitoring
- 📈 Real-time AI Performance Metrics
- 🔊 Local Text-to-Speech (planned)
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
 Faster Whisper             Ollama (Qwen3)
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
├── app/
│   ├── app/
│   ├── components/
│   │   └── ai/
│   │       ├── monitoring/
│   │       ├── control-center/
│   │       ├── testing/
│   │       └── logs/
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

## 🚀 Current Status

**Current Version:** **v0.5.1 – AI Monitoring Dashboard**

### ✅ Completed

### Platform

- ✅ Monorepo architecture
- ✅ Next.js frontend
- ✅ Authentication
- ✅ Operator Console
- ✅ AI Monitoring Dashboard
- ✅ Docker configuration
- ✅ Modular AI architecture

### Speech Engine

- ✅ Faster Whisper (large-v3)
- ✅ CUDA acceleration
- ✅ Continuous microphone transcription
- ✅ Unified Speech API
- ✅ Language mapping layer
- ✅ Health monitoring
- ✅ Configuration monitoring
- ✅ Live performance metrics

### Translation Engine

- ✅ Dedicated Translation Service
- ✅ Ollama integration
- ✅ Qwen3:14B
- ✅ REST API
- ✅ Multi-language translation
- ✅ Health monitoring
- ✅ Configuration monitoring
- ✅ Live performance metrics

### AI Monitoring

- ✅ Live Speech Engine monitoring
- ✅ Live Translation Engine monitoring
- ✅ Automatic polling
- ✅ Health dashboard
- ✅ Configuration dashboard
- ✅ Performance dashboard

### 🚧 In Progress

- 🎛 AI Control Center
- 🧪 AI Testing
- 📜 AI Logs
- 👥 Operator Management

### 🎯 Next Milestone

**v0.6.0 – AI Platform Management**

---

## 🛣 Roadmap

### ✅ Completed

- Monorepo architecture
- AI Console
- Operator Console
- Local Speech Service
- Local Translation Service
- Unified Speech Pipeline
- Live microphone transcription
- AI Monitoring Dashboard
- Live performance metrics

### 🚧 Current

- AI Control Center
- AI Testing
- AI Logs
- Operator Management

### ⏳ Planned

- Local Text-to-Speech (Piper)
- Listener audio streaming
- Conference mode
- Session recording
- GPU monitoring
- Docker deployment
- ProPresenter integration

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

The AI Console is organized into dedicated functional modules:

- Monitoring
- Control Center
- Testing
- Logs

Monitoring is intentionally read-only.

Configuration changes will be performed exclusively through the AI Control Center, reducing operational risk during live conferences.

This architecture allows AI engines to be replaced, upgraded or expanded without affecting the user interface or conference workflow.

---

## 📄 Documentation

Additional documentation is available in the `docs/` folder.

- Architecture Decision Records (ADR)
- Project Architecture
- Development Roadmap
- CHANGELOG