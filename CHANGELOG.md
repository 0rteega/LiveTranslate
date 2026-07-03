# Changelog

All notable changes to this project will be documented in this file.

---
# Changelog

---

## v0.5.1 — AI Monitoring Dashboard

Release Date: July 2026

### Added

- AI Monitoring Dashboard
- Live Speech Engine monitoring
- Live Translation Engine monitoring
- Real-time performance metrics
- Automatic polling infrastructure
- Reusable PerformanceCard component
- Modular Monitoring architecture

### Changed

- Monitoring is now read-only.
- Speech Engine card redesigned.
- Translation Engine integrated into Monitoring.
- Monitoring organized into dedicated module.

### Architecture

- Introduced AI module separation:

  - Monitoring
  - Control Center
  - Testing
  - Logs

- Added ADR for feature-oriented component organization.

### Performance

- Live metrics for:

  - Requests
  - Last processing time
  - Average processing time
  - Fastest request
  - Slowest request

### Notes

This release establishes the operational dashboard for LiveTranslate and prepares the platform for administrative capabilities introduced in v0.6.0.

---

# v0.5.0 — Unified Speech Pipeline

Release Date: 2026-07-02

## Added

- Unified Speech Engine pipeline through the Next.js API proxy.
- Live transcription now uses multipart FormData instead of Base64 audio.
- Centralized language mapping between LiveTranslate language codes and Faster Whisper language codes.
- Speech Engine performance metrics endpoint (`/metrics`).
- AI Console integration with live Speech Engine metrics.
- Improved Operator Console live transcription pipeline.

## Changed

- Removed direct browser dependency on the Speech Service.
- Operator Console now uses the shared Speech Service API.
- Speech language selection now maps UI languages to Faster Whisper language codes.

## Performance

- Reduced average live transcription latency to approximately 664 ms per chunk.
- Eliminated unnecessary Base64 encoding and FileReader conversions.
- Improved end-to-end transcription responsiveness.

## Architecture

- Established a unified Browser → Next.js → Speech Service → Faster Whisper pipeline.
- Introduced reusable language abstraction for future Speech, Translation, and TTS engines.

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