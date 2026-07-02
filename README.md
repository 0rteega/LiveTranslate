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

### Completed

- ✅ Next.js Frontend
- ✅ Session Management
- ✅ Authentication
- ✅ Speech Engine
- ✅ CUDA Acceleration
- ✅ Faster Whisper Integration
- ✅ AI Console Foundation
- ✅ Docker Configuration

### In Progress

- 🎙 Audio Testing
- 🌍 Translation Engine
- 🔊 Local TTS Engine

---

## 🛣 Roadmap

- Speech Engine
- Translation Engine
- Text-to-Speech Engine
- AI Console
- Live Microphone Streaming
- Conference Mode
- Local Docker Deployment
- Performance Dashboard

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

LiveTranslate aims to become a professional, privacy-focused platform for multilingual live events.

The project is designed around three core principles:

- Local-first AI
- Low latency
- High translation accuracy

---

## 📄 Documentation

Additional documentation is available in the `docs/` folder.

- Architecture
- Design Decisions
- Project Documentation
- Changelog

## Current Development Status

Current milestone: **v0.2.0 – AI Console & Speech Engine**

Current priorities:

- ✅ Monorepo architecture
- ✅ Local Speech Service (FastAPI + Faster Whisper)
- ✅ Operator Console
- ✅ AI Console foundation
- 🚧 Audio Test (next milestone)
- ⏳ Live microphone transcription
- ⏳ Local translation engine
- ⏳ Listener end-to-end flow

Primary goal:

Deliver a conference-ready local MVP for November before focusing on UI refinements and additional platform features.

## Current Status

Current Version

v0.3.0 – Speech Engine MVP

Completed

- ✅ Monorepo architecture
- ✅ Operator Console
- ✅ AI Console
- ✅ Faster Whisper integration
- ✅ CUDA acceleration
- ✅ Audio upload
- ✅ End-to-end transcription

Next Milestone

🎤 Live Microphone Streaming