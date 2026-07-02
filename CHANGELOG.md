# Changelog

All notable changes to this project will be documented in this file.

---

# v0.4.0 - Live Microphone MVP

## Added

- Live Microphone component
- Browser microphone capture using MediaRecorder
- Automatic 5-second audio chunking
- Continuous transcription pipeline
- Real-time transcript accumulation
- Recording status indicator
- Auto-scrolling transcript panel
- Fixed-height transcript viewer
- Automatic transcript reset when starting a new recording session

## Improved

- Speech Engine testing experience
- AI Console diagnostics
- Overall developer workflow

## Completed

The complete live speech pipeline is now operational.

```text
Microphone
    ↓
Browser (MediaRecorder)
    ↓
Audio Chunk
    ↓
FastAPI Speech Service
    ↓
Faster Whisper
    ↓
CUDA
    ↓
Live Transcript
```

This represents the first real-time AI feature of LiveTranslate.

---

# v0.3.0 - Speech Engine MVP

## Added

- AI Console Speech Engine page
- Audio upload testing
- Faster Whisper integration
- Processing metrics
- Language detection
- Confidence reporting

## Completed

End-to-end transcription pipeline.

```text
Audio File
    ↓
Browser
    ↓
FastAPI
    ↓
Faster Whisper
    ↓
Transcript
```

---

# v0.2.0 - AI Console Foundation

## Added

- AI Console
- Speech Console
- Speech Engine monitoring
- Health checks
- Whisper model management

## Changed

- Admin Panel renamed to Operator Console
- Super Admin architecture introduced

---

# v0.1.0 - Genesis

Initial project structure.

## Added

- Monorepo architecture
- Next.js frontend
- FastAPI Speech Service
- Docker support
- Prisma
- Authentication
- Initial documentation