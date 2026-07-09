# Changelog

All notable changes to this project will be documented in this file.

---

# v0.6.3 — Runtime Architecture & Kokoro TTS

Release Date: July 2026

## Added

### Runtime

- Translation Runtime
- TTS Runtime
- Runtime-based provider selection
- Runtime-based model selection
- Runtime-based voice selection
- Centralized Runtime language registry

### Translation

- Runtime abstraction for Translation providers
- Unified Translation request model
- Standardized Translation API
- Runtime-managed language selection

### Text-to-Speech

- Kokoro-82M integration
- Runtime-managed provider dispatch
- Runtime-managed model selection
- Runtime-managed voice selection
- Reusable Kokoro Provider
- Provider dispatch architecture
- Generated audio endpoint
- Browser audio playback
- Configurable audio storage
- Language mapping between Runtime and Kokoro

### Languages

Added native support for:

- Japanese
- Chinese

Added required language dependencies for:

- Misaki
- UniDic

### Testing

- Runtime integration for Translation testing
- Runtime integration for TTS testing
- Shared Runtime language registry across testing modules

---

## Changed

### Architecture

- Translation Service now executes Runtime requests instead of frontend-defined requests.
- TTS Service now executes Runtime requests instead of frontend-defined requests.
- Runtime is now responsible for:
  - Provider selection
  - Model selection
  - Voice selection
  - Language normalization
- AI Services are now provider implementations instead of orchestration layers.

### Frontend

- Removed provider-specific logic from Translation testing.
- Removed provider-specific logic from TTS testing.
- Translation and TTS testing now use the Runtime abstraction.
- Unified language selection across Speech, Translation and TTS.

### Languages

Simplified Portuguese support.

Removed:

- Portuguese (Brazil)
- Portuguese (Portugal)

Replaced with:

- Portuguese

Temporarily disabled:

- Korean

Temporary voice fallback:

- Dutch → English voice
- German → English voice

---

## Removed

- Duplicate Portuguese language definitions.
- Frontend-managed provider selection.
- Frontend-managed model selection.
- Frontend-managed voice selection.
- Legacy Translation request flow.
- Legacy TTS request flow.

---

## Performance

- Reduced duplicated Runtime configuration across AI services.
- Improved maintainability through Runtime abstractions.
- Standardized provider dispatch architecture.
- Simplified language management through a centralized Runtime registry.

---

## Architecture

Introduced Runtime-first AI architecture.

```text
Frontend
    ↓
Conference Runtime
    ├── Speech Runtime
    ├── Translation Runtime
    └── TTS Runtime
    ↓
AI Services
    ├── Faster Whisper
    ├── Ollama
    └── Kokoro
```

The Runtime is now responsible for AI orchestration while individual AI Services focus exclusively on executing requests.

---

## Notes

This release marks an important architectural milestone for LiveTranslate.

Translation and Text-to-Speech now follow the same Runtime-driven architecture already established for Speech, creating a unified orchestration layer across all AI services.

The introduction of Runtime provider selection, centralized language management, and Kokoro multilingual speech synthesis prepares the platform for the upcoming end-to-end Conference Runtime pipeline and future support for additional AI providers without requiring frontend changes.
---

# v0.6.1 — Unified AI Logs

Release Date: July 2026

## Added

- Unified AI Logs module
- Speech Service runtime logging
- Translation Service runtime logging
- Shared frontend log service
- Multi-service log aggregation
- Auto-refresh support
- Clear logs functionality

## Changed

- Standardized AI service management endpoints
- AI Console now aggregates logs from multiple services
- Introduced reusable logging infrastructure

## Architecture

- Unified `/logs` endpoint across AI services
- Shared frontend log service abstraction
- Multi-service log aggregation
- Standardized runtime observability

## Notes

This release completes the operational logging foundation for LiveTranslate and prepares the platform for the upcoming Conference Runtime Foundation.

# v0.6.0 — Modular AI Console

Release Date: July 2026

## Added

### AI Console

- Shared AI Console layout
- Persistent AI Console sidebar
- Modular AI Console architecture
- Monitoring module
- Control Center module
- Testing module
- Logs module (foundation)

### Monitoring

- Live Speech Engine monitoring
- Live Translation Engine monitoring
- Reusable EngineStatusCard component
- Reusable PerformanceCard component
- Automatic monitoring refresh
- Real-time performance metrics

### Control Center

- Speech Engine configuration
- Translation Engine configuration
- Advanced Actions module
- Configuration dashboard foundation

### Testing

- Dedicated AI Testing module
- Speech Engine testing
- Audio upload testing
- Live microphone testing
- Whisper model loading

### Navigation

- Automatic redirect from `/console` to `/console/monitoring`
- Shared sidebar navigation
- Unified AI Console experience

---

## Changed

### Architecture

- AI Console reorganized into independent modules:

  - Monitoring
  - Control Center
  - Testing
  - Logs

- Introduced feature-oriented component organization.
- Removed duplicated AI Console entry points.
- Simplified routing architecture.
- Established a shared console layout.

### Components

- Introduced reusable EngineStatusCard.
- Introduced reusable PerformanceCard.
- Renamed Speech Engine testing component to SpeechTestingCard.
- Organized components by feature instead of component type.

---

## Removed

- Legacy Speech Console page.
- Legacy `/console/speech` route.
- AI Console home wrapper component.

---

## Performance

Monitoring now displays live metrics for:

- Requests
- Last processing time
- Average processing time
- Fastest request
- Slowest request

---

## Documentation

Updated:

- README
- Architecture Documentation
- Architecture Decision Records (ADR)
- Project Roadmap

Added new Architecture Decision Records:

- ADR-017 — AI Console Responsibility Separation
- ADR-018 — Feature-Oriented Component Organization

---

## Notes

This release transforms the AI Console from a single Speech Engine page into a modular administration platform.

The new architecture establishes four independent modules:

- Monitoring
- Control Center
- Testing
- Logs

This modular design prepares the platform for future additions including GPU monitoring, notifications, model management, operator administration, and system configuration without requiring further architectural changes.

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

# v0.4.0 — Live Microphone MVP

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

# v0.3.0 — Speech Engine MVP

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

# v0.2.0 — AI Console Foundation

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

# v0.1.0 — Genesis

Initial project structure.

## Added

- Monorepo architecture
- Next.js frontend
- FastAPI Speech Service
- Docker support
- Prisma
- Authentication
- Initial documentation