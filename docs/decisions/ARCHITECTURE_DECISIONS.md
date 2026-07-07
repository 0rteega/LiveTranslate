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

Responsible for platform administration and AI infrastructure.

Permissions include:

- AI Monitoring
- AI Control Center
- AI Testing
- AI Logs
- Operator Management
- System Settings

The Super Admin has unrestricted access to the platform.

There should normally be only one Super Admin.

---

## Operator

Responsible for operating live conferences.

Permissions include:

- Login
- Create Sessions
- Start Session
- Stop Session
- View Live Transcript
- View Translation
- Manage Audience
- View AI Monitoring
- View Logs

Operators have read-only access to AI Monitoring and Logs.

Operators cannot modify AI configuration.

---

## Listener

Responsible only for consuming conference translations.

Permissions include:

- Join Session
- Select Language
- Listen to Audio
- Receive Live Translation

---

## Reason

Separating infrastructure administration from conference operation improves security, simplifies the operator experience, and enables multiple operators to manage conferences while keeping AI infrastructure under centralized administrative control.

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

---

# ADR-012 — AI Console Module Architecture

## Status

✅ Accepted

## Decision

The AI Console is organized into independent functional modules.

Current modules:

- Monitoring
- Control Center
- Testing
- Logs

Each module owns its own pages, components and functionality.

Monitoring is intentionally read-only.

Configuration changes are performed exclusively through the AI Control Center.

## Reason

Separating operational monitoring from administrative actions reduces the risk of accidental configuration changes during live conferences while creating a scalable foundation for future AI services.

---
# ADR-013 — Feature-Oriented Component Organization

## Status

✅ Accepted

## Decision

React components are organized according to feature ownership.

Components that belong exclusively to one feature remain inside that feature.

Example:

components/
└── ai/
    ├── monitoring/
    ├── control-center/
    ├── testing/
    └── logs/

Only components reused by multiple AI modules should live directly under:

components/ai/

Examples:

- StatusBadge
- EngineCard
- SectionHeader
- LoadingIndicator

## Reason

This organization improves maintainability, makes ownership explicit, reduces coupling between modules and scales naturally as the platform grows.

---
# ADR-014 — Read-Only Monitoring

## Status

✅ Accepted

## Decision

The Monitoring module is strictly read-only.

Monitoring is responsible for displaying:

- Service Health
- Configuration
- Performance Metrics
- Runtime Information

Monitoring never performs administrative actions.

Administrative actions belong exclusively to the AI Control Center.

Examples include:

- Loading AI models
- Changing inference parameters
- Selecting AI models
- Restarting services
- Updating configuration

## Reason

Separating observation from control improves operational safety during live conferences and follows the principle of least privilege.

---
# ADR-015 — Unified AI Service Interface

## Status

✅ Accepted

## Decision

Every AI service should expose the same management interface whenever applicable.

Current endpoints include:

- /health
- /config
- /metrics

Future AI services should follow the same convention whenever possible.

Examples:

Speech Service

- Health
- Configuration
- Metrics

Translation Service

- Health
- Configuration
- Metrics

Future Voice Service

- Health
- Configuration
- Metrics

## Reason

A consistent management interface simplifies dashboard development, reduces duplicated code and allows reusable monitoring components to support future AI services with minimal changes.

---
---

# ADR-016 — Shared AI Console Shell

## Status

✅ Accepted

## Decision

All AI Console modules share a common Next.js layout.

The shared layout provides:

- Sidebar navigation
- AI Console branding
- Version information
- Shared navigation structure
- Future platform status indicators

The AI Console entry point redirects to the Monitoring module.

```
/console
        ↓
/console/monitoring
```

Individual modules render inside the shared shell.

Current modules:

- Monitoring
- Control Center
- Testing
- Logs

## Reason

A shared shell creates a consistent administrative experience, eliminates duplicated navigation, simplifies future expansion and aligns with the long-term vision of LiveTranslate as a professional desktop application.

Future modules such as Model Manager, Operator Management and System Settings can be added without redesigning the console.

---

# ADR-017 — AI Console Responsibility Separation

## Status

✅ Accepted

## Decision

Each AI Console module owns exactly one operational responsibility.

Current responsibilities are:

### Monitoring

Observe the current state of the AI platform.

Responsibilities include:

- Service Health
- Runtime Status
- Performance Metrics
- Configuration Visibility

Monitoring never changes system state.

---

### Control Center

Configure the AI platform.

Responsibilities include:

- AI Configuration
- Model Selection
- Runtime Parameters
- Administrative Actions

---

### Testing

Validate platform functionality.

Responsibilities include:

- Speech Testing
- Audio Upload Testing
- Live Microphone Testing
- Model Validation

---

### Logs

Investigate historical events.

Responsibilities include:

- Speech Logs
- Translation Logs
- System Logs
- Diagnostics

## Reason

Assigning one responsibility to each module follows the Single Responsibility Principle and provides a clear mental model for administrators.

This organization minimizes ambiguity, reduces operational risk and improves long-term maintainability.

---

# ADR-018 — Feature-Oriented Component Organization

## Status

✅ Accepted

## Decision

React components are organized according to feature ownership rather than technical type.

Current structure:

```text
components/
└── ai/
    ├── monitoring/
    ├── control-center/
    ├── testing/
    ├── logs/
    └── console-sidebar.tsx
```

Feature-specific components remain inside their owning module.

Examples:

Monitoring

- EngineStatusCard
- PerformanceCard

Control Center

- SpeechSettingsCard
- TranslationSettingsCard
- AdvancedActionsCard

Testing

- SpeechTestingCard
- AudioTestCard
- LiveMicrophoneCard

Only components shared across multiple modules should remain directly inside `components/ai/`.

## Reason

Organizing components by feature keeps related functionality together, improves discoverability, reduces coupling between modules and scales naturally as the AI Console grows.

This organization supports future modules such as:

- Operator Management
- System Settings
- Model Manager
- Notifications

without requiring structural refactoring.

---