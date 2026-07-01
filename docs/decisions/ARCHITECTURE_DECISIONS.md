# Architecture Decisions

---

## ADR-001

### Local-first AI

Decision

Use local AI whenever practical.

Reason

- Privacy
- Lower latency
- No API costs
- Offline capability

---

## ADR-002

### Modular AI Services

Speech

Translation

TTS

run as independent services.

Reason

- Easier maintenance
- Easier upgrades
- Better scalability

---

## ADR-003

### Faster Whisper

Decision

Use Faster Whisper instead of cloud transcription.

Reason

- GPU acceleration
- Better latency
- High accuracy

---

## ADR-004

### AI Console

Developer Tools renamed to AI Console.

Reason

It represents an operational dashboard rather than a developer-only page.

---

## ADR-005

### Monorepo

Decision

Maintain a single repository for the complete platform.

Reason

- Easier versioning
- Unified releases
- Shared documentation