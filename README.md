# LiveTranslate

> AI-powered real-time conference translation platform.

LiveTranslate is a local-first platform designed to provide high-quality, low-latency translation for conferences, churches, corporate events, and live presentations.

The platform captures live speech, transcribes it using AI, translates it into multiple languages, and delivers translations to attendees in near real time.

---

## ✨ Features

- 🎙 GPU-accelerated Speech Recognition (Faster Whisper)
- 🌍 Real-time AI Translation
- 🔊 Local Text-to-Speech (planned)
- 🖥 AI Console for monitoring and diagnostics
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
          FastAPI AI Services
     ┌──────────┬──────────┬──────────┐
     │ Speech   │Translate │   TTS    │
     └──────────┴──────────┴──────────┘
                    │
                    ▼
              Local AI Models
      Faster Whisper • Qwen • Piper
                    │
                    ▼
                  NVIDIA GPU
```

---

## 📁 Repository Structure

```
LiveTranslate/
│
├── app/                  # Next.js frontend
├── ai-services/          # Python AI services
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

**Current Version:** **v0.4.0 – Live Microphone MVP**

### ✅ Completed

#### Platform

- ✅ Monorepo architecture
- ✅ Next.js frontend
- ✅ Authentication
- ✅ Operator Console
- ✅ AI Console
- ✅ Docker configuration

#### Speech Engine

- ✅ Faster Whisper (large-v3)
- ✅ CUDA acceleration
- ✅ Speech Engine monitoring
- ✅ Whisper model management
- ✅ Audio upload testing
- ✅ End-to-end transcription
- ✅ Live microphone transcription
- ✅ Continuous 5-second audio chunking

### 🚧 In Progress

- 🌍 Live Translation Engine (Qwen)
- 🔊 Local Text-to-Speech
- 📱 Listener Experience

### 🎯 Next Milestone

**v0.5.0 – Live Translation**


---

## 🛣 Roadmap

### ✅ Completed

- Monorepo architecture
- AI Console
- Operator Console
- Speech Engine
- Live Microphone

### 🚧 Current

- Live Translation

### ⏳ Planned

- Listener streaming
- Local Text-to-Speech
- Conference mode
- Performance dashboard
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
- Qwen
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

## 📄 Documentation

Additional documentation is available in the `docs/` folder.

- Architecture
- Design Decisions
- Project Documentation
- Changelog

---