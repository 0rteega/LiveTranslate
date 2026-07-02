# LiveTranslate Platform

# Architecture Decision Records (ADR)

This document records the major architectural decisions made during the development of LiveTranslate.

Each decision explains:

- What was decided
- Why it was decided
- The long-term impact on the platform

These decisions should only change when there is a strong architectural reason.

---

# ADR-001 — Local-First AI

## Status

✅ Accepted

## Decision

Whenever practical, AI workloads should execute locally instead of relying on cloud providers.

This includes:

- Speech Recognition
- Translation
- Text-to-Speech

## Reason

- Lower latency
- Better privacy
- No API costs
- Offline capability
- Complete control over AI models

---

# ADR-002 — Modular AI Services

## Status

✅ Accepted

## Decision

Each AI capability is implemented as an independent service.

Current services:

- Speech Service
- Translation Service
- Voice Service

Each service exposes its own API.

## Reason

- Easier maintenance
- Independent deployment
- Better scalability
- Easier testing
- Clear separation of responsibilities

---

# ADR-003 — Faster Whisper

## Status

✅ Accepted

## Decision

Speech recognition uses Faster Whisper.

## Reason

- High transcription quality
- GPU acceleration
- Local execution
- Excellent performance
- No cloud dependency

---

# ADR-004 — AI Console

## Status

✅ Accepted

## Decision

The platform includes a dedicated AI Console.

The AI Console is responsible for:

- AI Health Monitoring
- Diagnostics
- Performance Metrics
- Configuration
- Logs
- GPU Monitoring

## Reason

Managing AI infrastructure through a graphical interface is significantly more efficient than editing configuration files manually.

The AI Console becomes the operational center of the platform.

---

# ADR-005 — Monorepo

## Status

✅ Accepted

## Decision

The entire platform is maintained as a single monorepo.

Repository structure:

- app/
- ai-services/
- docs/

## Reason

- Unified version history
- Easier deployment
- Shared documentation
- Better dependency management
- Cleaner project organization

---

# ADR-006 — Role-Based Platform Architecture

## Status

✅ Accepted

## Decision

LiveTranslate defines three independent user roles.

---

## Super Admin

Responsible for managing the platform.

Permissions include:

- AI Console
- Speech Engine
- Translation Engine
- Voice Engine
- GPU Monitoring
- Logs
- System Configuration
- User Management
- Operator Management

There should normally be only one Super Admin.

---

## Operator

Responsible for operating live conferences.

Permissions include:

- Create Sessions
- Start Recording
- Stop Recording
- Generate QR Codes
- Monitor Listeners
- View Live Transcript
- Download Transcript

Operators do not have access to AI infrastructure.

---

## Listener

Responsible only for consuming translations.

Permissions include:

- Join Session
- Select Language
- Listen to Audio
- Receive Live Translation

---

## Reason

Separating platform administration from conference operation simplifies the user experience, improves security, and allows the platform to scale to multiple operators while maintaining centralized platform control.

---

# ADR-007 — Console Separation

## Status

✅ Accepted

## Decision

The platform contains two independent consoles.

---

## AI Console

Accessible only by the Super Admin.

Purpose:

- Platform Management
- AI Monitoring
- AI Configuration
- Diagnostics
- System Health

---

## Operator Console

Accessible by Operators.

Purpose:

- Session Management
- Conference Operation
- Recording
- Audience Management
- Live Transcript

---

## Reason

Operating conferences and managing AI infrastructure are fundamentally different responsibilities.

Separating these interfaces keeps each console focused, easier to use, and easier to maintain.

---

# ADR-008 — Design System Consistency

## Status

✅ Accepted

## Decision

Every new screen must reuse the LiveTranslate Design System.

The following visual components should remain consistent throughout the platform:

- Header
- Cards
- Buttons
- Typography
- Colors
- Spacing
- Icons
- Layout

The AI Console, Operator Console, and future modules must feel like one unified application.

## Reason

A consistent design system improves usability, reduces development effort, and reinforces the LiveTranslate identity.

---
---

# ADR-009 – Live Audio Chunking

Status: Accepted

The LiveTranslate Speech Engine uses browser-based MediaRecorder chunking for live speech recognition.

Current implementation:

- MediaRecorder
- Configurable browser audio chunking
- Faster Whisper transcription
- Transcript accumulation

The current implementation uses 5-second chunks for stability during development.

The chunk duration is configurable and will be optimized after benchmarking during real conference testing.

Reason

This approach provides a simple, reliable, and reusable pipeline that can later support translation, broadcasting, and subtitle generation without changing the Speech Service architecture.

---
# ADR-010 — MVP-First Development Strategy

## Status

✅ Accepted

## Decision

Development will prioritize delivering a fully functional conference-ready MVP before investing in UI refinements or architectural optimizations.

Current implementation order:

1. Speech Engine
2. Live Microphone
3. Translation Engine
4. Listener Streaming
5. UI refinement
6. Performance optimization

## Reason

Delivering the complete conference workflow early provides significantly more value than prematurely optimizing individual components.

This strategy allows real-world testing during conferences while continuously improving the platform based on practical usage.

---
# ADR-011 — Reusable AI Pipeline

## Status

✅ Accepted

## Decision

The Speech Engine, Translation Engine, and future AI services will be designed as reusable pipeline components.

Each stage of the pipeline performs one responsibility and can be reused by multiple parts of the platform.

Current pipeline:

```text
Microphone
    ↓
Speech Engine
    ↓
Translation Engine
    ↓
Listener
```

Future components such as caption generation, summarization, and subtitle export will consume the same pipeline instead of implementing separate workflows.

## Reason

A reusable AI pipeline simplifies maintenance, encourages component reuse, and allows new features to be added without modifying existing AI services.