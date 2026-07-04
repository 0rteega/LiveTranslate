# LiveTranslate

> AI-powered real-time conference translation platform.

LiveTranslate is a local-first platform designed to provide high-quality, low-latency translation for conferences, churches, corporate events, and live presentations.

The platform captures live speech, transcribes it using AI, translates it into multiple languages, and delivers translations to attendees in near real time.

---

# 🚀 Latest Release

## v0.6.0 – Modular AI Console

LiveTranslate v0.6.0 introduces the new modular AI Console architecture.

The AI Console has evolved from a single Speech Engine page into a complete administration platform organized around four independent modules:

- 📊 Monitoring
- 🎛 Control Center
- 🧪 Testing
- 📜 Logs (foundation)

This release establishes the long-term administrative architecture that will support future capabilities such as GPU monitoring, notifications, model management, operator administration and system configuration.

---

## ✨ Features

- 🎙 GPU-accelerated Speech Recognition (Faster Whisper)
- 🌍 Real-time AI Translation (Qwen3 via Ollama)
- 📊 AI Monitoring Dashboard
- 🎛 AI Control Center
- 🧪 AI Testing Console
- 📈 Live AI Performance Metrics
- ❤️ Live AI Health Monitoring
- 🔊 Local Text-to-Speech (planned)
- ⚡ Low-latency architecture
- 🔒 Local-first deployment
- 🐳 Docker support
- 👥 Conference session management

---

## 🏗 Architecture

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

## 📁 Repository Structure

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

## 🚀 Current Status

**Current Version:** **v0.6.0 – Modular AI Console**

---

### ✅ Completed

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

### Speech Engine

- ✅ Faster Whisper (large-v3)
- ✅ CUDA acceleration
- ✅ Continuous microphone transcription
- ✅ Unified Speech API
- ✅ Language mapping layer
- ✅ Health monitoring
- ✅ Configuration monitoring
- ✅ Live performance metrics

---

### Translation Engine

- ✅ Dedicated Translation Service
- ✅ Ollama integration
- ✅ Qwen3:14B
- ✅ REST API
- ✅ Multi-language translation
- ✅ Health monitoring
- ✅ Configuration monitoring
- ✅ Live performance metrics

---

### AI Console

#### ✅ Monitoring

- Live Speech Engine monitoring
- Live Translation Engine monitoring
- Automatic polling
- Health dashboard
- Configuration dashboard
- Performance dashboard

#### ✅ Control Center

- Speech configuration
- Translation configuration
- Advanced administrative actions

#### ✅ Testing

- Speech Engine testing
- Audio upload testing
- Live microphone testing
- Whisper model loading

#### 🚧 Logs

- Module architecture completed
- Backend integration planned

---

### 🚧 In Progress

- AI Logs
- Live system diagnostics
- GPU monitoring
- Notification Center

---

### 🎯 Next Milestone

**v0.7.0 – Listener Experience**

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
- Modular AI Console
- AI Monitoring
- AI Control Center
- AI Testing
- Live performance metrics

---

### 🚧 Current

- AI Logs
- GPU Monitoring
- Notification Center
- Live diagnostics

---

### ⏳ Planned

#### v0.7

- Listener Experience
- Live translation streaming
- Improved QR workflow
- Listener dashboard

#### v0.8

- Conference Runtime
- Session management
- Runtime monitoring
- Multi-session support

#### v0.9

- Windows Installer
- One-click deployment
- Automatic dependency installation
- Production packaging

#### v1.0

- Production Release
- Complete conference platform
- Fully local AI deployment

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

Each module has a single responsibility:

- **Monitoring** → Observe
- **Control Center** → Configure
- **Testing** → Validate
- **Logs** → Investigate

Monitoring is intentionally read-only.

Configuration changes are performed exclusively through the Control Center, reducing operational risk during live conferences.

This architecture allows AI engines to be replaced, upgraded or expanded without affecting the user interface or conference workflow.

---

## 📄 Documentation

Additional documentation is available in the `docs/` folder.

- Architecture Decision Records (ADR)
- Project Architecture
- Development Roadmap
- CHANGELOG