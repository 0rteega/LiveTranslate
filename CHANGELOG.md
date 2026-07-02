# Changelog

All notable changes to this project will be documented in this file.

---

## v0.3.0 - Speech Engine MVP

### Added

- AI Console Speech Engine page
- Audio Test component
- Audio upload support
- Faster Whisper end-to-end transcription
- Processing time metrics
- Language detection
- Confidence reporting

### Changed

- Renamed Developer Tools to Speech Engine
- Speech Console aligned with AI Console architecture
- Improved speech-service abstraction

### Completed

- End-to-end Speech Engine pipeline

Browser
→ Next.js
→ FastAPI
→ Faster Whisper
→ CUDA
→ Transcript

This marks the first fully operational AI feature of LiveTranslate.

---

## v0.2.0 - AI Console Foundation

### Added

- AI Console foundation
- Speech Console
- Speech Engine status page
- Health monitoring
- Model loading
- Configuration display

### Changed

- Admin Panel renamed to Operator Console
- Introduced Super Admin architecture
- Monorepo reorganization

---

## v0.1.0 - Genesis

Initial project structure.

### Added

- Monorepo architecture
- Next.js frontend
- FastAPI Speech Service
- Docker support
- Prisma database
- Authentication
- Initial documentation