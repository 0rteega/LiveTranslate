# LiveTranslate — Architecture & Documentation

> **Last updated:** June 21, 2026

---

## 1. Project Overview

**LiveTranslate** is a real-time conference translation web application. An administrator captures live audio from a presenter (via browser microphone), the system transcribes and translates the speech into 8 languages simultaneously, and broadcasts both text and AI-generated voice to attendees on their devices — all in near real-time.

**Primary use case:** Church / religious services and multilingual conferences.

**Deployment:** `polyvoicetranslate.abacusai.app`

---

## 2. High-Level System Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        ADMIN (Browser)                                 │
│  ┌──────────────┐    ┌──────────────┐    ┌────────────────────────┐    │
│  │ Mic Capture   │───▶│ 3.5s Audio   │───▶│ POST /api/transcribe   │    │
│  │ (MediaRecorder│    │ Segments     │    │ (base64 webm)          │    │
│  │  stop/start   │    │ (fire&forget)│    └────────────┬───────────┘    │
│  │  cycle)       │    └──────────────┘                 │               │
│  └──────────────┘                                      │               │
│                                                        ▼               │
│                                          ┌─────────────────────────┐   │
│                                          │ POST /api/sessions/     │   │
│                                          │   [id]/translate        │   │
│                                          │ (text + sourceLanguage) │   │
│                                          └────────────┬────────────┘   │
└───────────────────────────────────────────────────────│────────────────┘
                                                        │
                                                        ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                          SERVER                                        │
│                                                                         │
│  ┌──────────────────┐   ┌──────────────────┐   ┌──────────────────┐    │
│  │ Transcription     │   │ Translation      │   │ Session Store    │    │
│  │ (gpt-audio-1.5)  │   │ (gpt-5.4-mini)   │   │ (in-memory SSE) │    │
│  │ Fallback: Gemini  │   │ Batched JSON     │   │                  │    │
│  │ 2.5 Flash         │   │ All 8 langs      │   │ broadcast()      │    │
│  └──────────────────┘   └──────────────────┘   └────────┬─────────┘    │
│                                                          │             │
│  ┌──────────────────┐                                    │             │
│  │ TTS              │                                    │             │
│  │ (Gemini 2.5      │                                    │             │
│  │  Flash TTS)      │                                    │             │
│  └──────────────────┘                                    │             │
│                                                          │             │
│  ┌──────────────────┐                                    │             │
│  │ PostgreSQL DB    │                                    │             │
│  │ (Prisma ORM)     │                                    │             │
│  └──────────────────┘                                    │             │
└──────────────────────────────────────────────────────────│─────────────┘
                                                           │
                                              SSE stream   │
                                              (per lang)   │
                                                           ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      ATTENDEE (Browser / Phone)                        │
│                                                                         │
│  ┌──────────────┐    ┌──────────────┐    ┌────────────────────────┐    │
│  │ Language      │───▶│ SSE Listen   │───▶│ Translation Display    │    │
│  │ Selection     │    │ /api/sessions│    │ + Neural TTS Playback  │    │
│  │              │    │ /[id]/listen │    │ + Browser TTS Fallback │    │
│  └──────────────┘    └──────────────┘    └────────────────────────┘    │
│                                                                         │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │ Auto-reconnect (exponential backoff: 1s→2s→4s→8s→16s, 5 max)   │   │
│  │ Wake Lock + Silent Audio Keepalive (background playback)        │   │
│  │ iOS Speech Priming (user-gesture triggered)                     │   │
│  └──────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. AI Models

### 3.1 Transcription

| Property         | Value                                                                 |
|------------------|-----------------------------------------------------------------------|
| **Primary Model**| `gpt-audio-1.5` (via Abacus AI API)                                  |
| **Fallback**     | `gemini-2.5-flash` (if primary fails)                                |
| **API Endpoint** | `https://apps.abacus.ai/v1/chat/completions`                         |
| **Input**        | Base64-encoded audio (webm/opus format)                              |
| **Temperature**  | `0` (deterministic)                                                  |
| **Max Tokens**   | `1000`                                                               |
| **System Prompt**| Verbatim transcription with explicit rules: no paraphrasing, no quotes, output `SILENCE` for empty audio |

**Post-processing pipeline:**
1. Remove wrapping quotes the model may add
2. Filter `SILENCE` markers
3. Clean filler words (via `lib/text-cleanup.ts`) — supports EN, ES, FR, DE, IT, NL, PT
4. Detect and reject hallucination loops (same phrase repeated >3 times)
5. Discard transcripts that are only filler sounds

### 3.2 Translation

| Property         | Value                                                                 |
|------------------|-----------------------------------------------------------------------|
| **Model**        | `gpt-5.4-mini`                                                       |
| **API Endpoint** | `https://apps.abacus.ai/v1/chat/completions`                         |
| **Strategy**     | Single batched call — all 7 target languages in one request           |
| **Output**       | JSON object: `{ "es": "...", "fr": "...", ... }`                    |
| **Temperature**  | `0.2`                                                                |
| **Max Tokens**   | `1500`                                                               |
| **Response Format** | `json_object` (forced JSON)                                       |
| **System Prompt**| Conference interpreter role; removes filler words from translations   |

### 3.3 Text-to-Speech (TTS)

| Property         | Value                                                                 |
|------------------|-----------------------------------------------------------------------|
| **Model**        | `gemini-2.5-flash-preview-tts` (neural TTS)                         |
| **API Endpoint** | `https://apps.abacus.ai/v1/chat/completions`                         |
| **Voice**        | `nova`                                                               |
| **Format**       | `mp3` (base64)                                                       |
| **Fallback**     | Browser `SpeechSynthesis` API if neural TTS fails                    |
| **Voice Prompts**| Language-specific natural voice instructions (e.g., "Habla de forma natural en español...") |
| **Pre-processing**| Filler word cleanup via `cleanFillers()` before synthesis            |

---

## 4. Supported Languages

| Code    | Language                | Flag | Native Name             |
|---------|-------------------------|------|-------------------------|
| `en`    | English                 | 🇬🇧   | English                 |
| `es`    | Spanish                 | 🇪🇸   | Español                 |
| `fr`    | French                  | 🇫🇷   | Français                |
| `de`    | German                  | 🇩🇪   | Deutsch                 |
| `it`    | Italian                 | 🇮🇹   | Italiano                |
| `nl`    | Dutch                   | 🇳🇱   | Nederlands              |
| `pt-BR` | Portuguese (Brazil)     | 🇧🇷   | Português (Brasil)      |
| `pt-PT` | Portuguese (Portugal)   | 🇵🇹   | Português (Portugal)    |

Defined in: `lib/constants.ts`

---

## 5. Database Schema (Prisma)

### User

| Field          | Type      | Notes                                         |
|----------------|-----------|-----------------------------------------------|
| `id`           | String    | CUID, primary key                             |
| `name`         | String?   | Optional display name                         |
| `email`        | String    | Unique                                        |
| `hashedPassword` | String  | bcrypt hash                                   |
| `approved`     | Boolean   | Default `false` — requires admin approval     |
| `approvalToken`| String?   | Unique UUID for email approval links          |
| `createdAt`    | DateTime  | Auto-set                                      |
| `updatedAt`    | DateTime  | Auto-updated                                  |

### Session

| Field          | Type      | Notes                                         |
|----------------|-----------|-----------------------------------------------|
| `id`           | String    | CUID, primary key                             |
| `name`         | String    | e.g., "Sunday Service"                        |
| `status`       | String    | `"active"` or `"ended"`, indexed              |
| `sourceLanguage` | String  | Default `"en"`                                |
| `domain`       | String    | Default `"general"` (currently unused in UI)  |
| `customTerms`  | String?   | Comma-separated, stored as Text               |
| `transcript`   | String?   | Full transcript saved on session end, Text    |
| `createdAt`    | DateTime  | Auto-set                                      |
| `updatedAt`    | DateTime  | Auto-updated                                  |
| `endedAt`      | DateTime? | Set when session ends                         |

---

## 6. Authentication & Authorization

### Technology
- **NextAuth.js** with JWT strategy
- **bcryptjs** for password hashing
- **Middleware:** `Permissions-Policy: microphone=*` on all routes

### Authentication Flow
1. User navigates to `/login`
2. Enters email/password → `signIn('credentials', ...)`
3. NextAuth `authorize` callback:
   - Lookup user by email
   - Compare password with `bcrypt.compare`
   - If `user.approved === false` → throw `PENDING_APPROVAL` error
   - If valid and approved → return user object → JWT issued
4. `/admin` page checks session server-side via `getServerSession` → redirects to `/login` if missing

### Signup Approval Workflow
1. New user submits signup form → `POST /api/signup`
2. Server creates user with `approved: false`, generates `approvalToken` (UUID)
3. Approval email sent to `carlos.e.g.ortega@gmail.com` with "Approve Access" button
4. Admin clicks link → `GET /api/auth/approve?token=<uuid>`
5. Server sets `approved: true`, clears `approvalToken`
6. User can now log in

### Protected vs Public Routes

| Route | Auth | Method |
|-------|------|--------|
| `POST /api/sessions` | ✅ Required | Create session |
| `DELETE /api/sessions/[id]` | ✅ Required | Delete session |
| `PATCH /api/sessions/[id]` | ✅ Required | End session |
| `POST /api/transcribe` | ✅ Required | Transcribe audio |
| `POST /api/sessions/[id]/translate` | ✅ Required | Translate & broadcast |
| `POST /api/auth/change-password` | ✅ Required | Change password |
| `GET /api/sessions` | 🔓 Public | List sessions |
| `GET /api/sessions/[id]` | 🔓 Public | Get session details |
| `GET /api/sessions/[id]/listen` | 🔓 Public | SSE stream for attendees |
| `GET /api/sessions/[id]/qrcode` | 🔓 Public | Generate QR code |
| `POST /api/tts` | 🔓 Public | Text-to-speech |
| `POST /api/signup` | 🔓 Public | Create account |
| `GET /api/auth/approve` | 🔓 Public | Approve user |

### Pre-seeded Accounts
- **Admin:** `admin@livetranslate.app` / `Admin123!` (approved)
- **Test:** `john@doe.com` / seeded password (approved)

---

## 7. API Routes — Detailed

### `POST /api/transcribe`
- **Auth:** Required
- **Input:** `{ audio: string (base64), mimeType: string, sourceLanguage: string }`
- **Process:** Sends audio to `gpt-audio-1.5`, falls back to `gemini-2.5-flash`. Post-processes with filler cleanup and hallucination detection.
- **Output:** `{ transcript: string }`

### `POST /api/sessions/[id]/translate`
- **Auth:** Required
- **Input:** `{ text: string, sourceLanguage: string }`
- **Process:** Broadcasts original text to source-language listeners immediately. Calls `gpt-5.4-mini` for batched translation to all other languages. Broadcasts each translation via SSE.
- **Output:** `{ success: true, translations: [{ code, text }] }`

### `GET /api/sessions/[id]/listen?lang=<code>`
- **Auth:** Public (attendee endpoint)
- **Output:** SSE stream. Events:
  - `{ type: 'connected', language, sessionId }` — on connection
  - `{ type: 'translation', text, originalText, language, timestamp }` — translation message
  - `{ type: 'session_ended' }` — session concluded
  - `: heartbeat` — every 15 seconds (comment, keeps connection alive)

### `POST /api/tts`
- **Auth:** Public
- **Input:** `{ text: string, language: string }`
- **Process:** Cleans filler words → sends to `gemini-2.5-flash-preview-tts` → returns base64 MP3
- **Output:** `{ audio: string, format: 'mp3', method: 'neural_tts' }` or `{ method: 'browser_tts' }` (fallback) or `{ method: 'skip' }` (only fillers)

### `POST /api/sessions`
- **Auth:** Required
- **Input:** `{ name, sourceLanguage, domain?, customTerms? }`
- **Output:** `{ session: Session }`

### `GET /api/sessions`
- **Auth:** Public
- **Output:** `{ sessions: Session[] }` (last 50, ordered by creation date)

### `GET /api/sessions/[id]`
- **Auth:** Public
- **Output:** `{ session: Session, listenerCount: number }`

### `PATCH /api/sessions/[id]`
- **Auth:** Required
- **Input:** `{ status: 'ended', transcript?: string }`
- **Process:** Ends session, saves transcript, broadcasts `session_ended` to all listeners

### `DELETE /api/sessions/[id]`
- **Auth:** Required
- **Process:** Ends SSE connections if active, deletes from database

### `GET /api/sessions/[id]/qrcode`
- **Auth:** Public
- **Output:** `{ qrDataUrl: string, joinUrl: string }` — QR code data URL image

### `POST /api/signup`
- **Auth:** Public
- **Input:** `{ email, password, name? }`
- **Process:** Creates user with `approved: false`, sends approval email
- **Output:** `{ success: true, pendingApproval: true }`

### `GET /api/auth/approve?token=<uuid>`
- **Auth:** Public
- **Process:** Sets `approved: true`, returns HTML confirmation page

### `POST /api/auth/change-password`
- **Auth:** Required (session-based)
- **Input:** `{ currentPassword, newPassword }`
- **Process:** Verifies current password, hashes and saves new password

---

## 8. Frontend Components

### 8.1 Landing Page (`app/page.tsx`)
- Public homepage introducing LiveTranslate
- **"How It Works"** section: 3-step visual guide (Capture Speech → AI Translates → Attendees Listen)
- **Features** grid: 6 feature cards with icons
- Responsive design with mobile-optimized spacing and typography
- Link to Admin Panel

### 8.2 Login Page (`app/login/page.tsx`)
- Client component with login/signup toggle
- Handles `PENDING_APPROVAL` errors with dedicated UI state
- Email normalization (lowercase, trim) on submit
- Dark gradient theme matching the rest of the app

### 8.3 Operator Console (`app/admin/_components/operator-console.tsx`)
- **Session Management:** Create, resume, end, and delete translation sessions
- **Source Language Selection:** Choose presenter's language from supported languages
- **Audio Recording:**
  - `MediaRecorder` with stop/start cycle
  - **3.5-second segments** (reduced from 8s for faster transcription)
  - Fire-and-forget processing: next segment starts immediately while previous processes
  - Minimum blob size threshold: 500 bytes
- **Live Transcript:** Real-time display with download capability
- **QR Code:** Generate and display QR code + copyable join URL
- **Listener Count:** Polled every 5 seconds
- **Change Password:** Modal with current/new/confirm password flow
- **Deduplication:** Skips exact duplicate transcript lines
- **Mobile Responsive:** Adaptive header, responsive card padding, collapsing labels

### 8.4 Attendee Join Session (`app/join/[id]/_components/join-session.tsx`)
- **Language Selection Screen:**
  - Displays session name and speaker language before choosing
  - Early session-ended detection (shows message if joining concluded session)
  - 2-column grid with flag, name, and native name
  - Large tap targets with active press feedback
- **Translation View:**
  - Real-time messages via SSE with slide-in animations
  - Auto-scrolling to latest message
  - Original text shown below translation (collapsible)
- **Audio Playback:**
  - Neural TTS via `/api/tts` with sequential audio queue (prevents overlap)
  - Browser `SpeechSynthesis` fallback with voice matching
  - Toggle button to enable/disable audio
  - Speaking indicator in header
- **Auto-Reconnect:**
  - Exponential backoff: 1s → 2s → 4s → 8s → 16s (up to 5 attempts)
  - Visual "Reconnecting..." indicator with spinning icon
  - Manual "Reconnect" button if auto-reconnect exhausts all attempts
  - Reconnect counter resets on successful connection
- **iOS Compatibility:**
  - Speech synthesis primed with empty utterance on user gesture
  - Voice matching via `getVoices()` for language-appropriate voice
- **Background Audio Keepalive:**
  - Wake Lock API to prevent screen sleep
  - Silent audio loop (0.01 volume) to keep audio session alive
  - Re-acquires wake lock on visibility change (tab becomes visible again)

---

## 9. Real-Time Communication (SSE)

### Session Store (`lib/session-store.ts`)
- In-memory singleton (per-process, suitable for single-server deployment)
- Tracks listeners per session, each identified by `sessionId-language-timestamp-random`
- Methods:
  - `addListener()` / `removeListener()` — manage SSE connections
  - `broadcast(sessionId, language, data)` — send to specific language listeners
  - `broadcastAll(sessionId, dataByLanguage)` — send different data per language
  - `broadcastToAll(sessionId, data)` — send same data to all listeners
  - `endSession(sessionId)` — broadcast `session_ended`, close all controllers, cleanup
  - `getListenerCount(sessionId)` — count non-closed listeners

### SSE Endpoint (`/api/sessions/[id]/listen`)
- `ReadableStream` with `TextEncoder`
- Heartbeat comment (`: heartbeat`) every 15 seconds
- Cleanup on abort signal: clear heartbeat, remove listener, close controller
- Headers: `text/event-stream`, `no-cache`, `Connection: keep-alive`, `X-Accel-Buffering: no`

---

## 10. Filler Word Filtering (`lib/text-cleanup.ts`)

A multi-stage pipeline removes verbal tics from all supported languages:

| Language   | Example Fillers Removed                              |
|------------|------------------------------------------------------|
| English    | uh, um, uhm, hmm, ahh, er, erm, mhm                |
| Spanish    | eh, em, este, pues, mmm                              |
| French     | euh, heu, ben, bah                                   |
| German     | ähm, äh, tja, naja                                   |
| Italian    | ehm, boh, mah, cioè                                 |
| Dutch      | uhm, ehm, tja, nou                                   |
| Portuguese | ahm, éh, hum, tipo, né                               |

**Applied at three stages:**
1. **After transcription** (`/api/transcribe`) — clean transcript before display
2. **During translation** (`/api/sessions/[id]/translate`) — system prompt instructs model to omit fillers
3. **Before TTS** (`/api/tts`) — clean text before voice synthesis

---

## 11. Audio Recording Architecture

```
┌──────────────────────────────────────────────────────────────┐
│ Recording Loop (admin-panel.tsx)                             │
│                                                              │
│   getUserMedia({ audio: echoCancellation, noiseSuppression, │
│                  autoGainControl, 48kHz, mono })             │
│                                                              │
│   while (recordingActive && stream.active) {                │
│     blob = await recordSegment(stream, 3500ms)  ◀── 3.5s    │
│     if (blob.size > 500) {                                  │
│       processAudioBlob(blob)  // fire and forget            │
│     }                                                        │
│   }                                                          │
│                                                              │
│   processAudioBlob(blob):                                   │
│     1. Convert to base64 via FileReader                     │
│     2. POST /api/transcribe → transcript text               │
│     3. Deduplicate (skip exact matches with previous)       │
│     4. Append to transcript display                         │
│     5. POST /api/sessions/[id]/translate → broadcast        │
│        (fire and forget — doesn't block next segment)       │
└──────────────────────────────────────────────────────────────┘
```

**MIME type:** `audio/webm;codecs=opus` (preferred) or `audio/webm` fallback
**Bitrate:** 128 kbps

---

## 12. Key Files Reference

| File | Purpose |
|------|--------|
| `app/page.tsx` | Landing page with How It Works + Features |
| `app/login/page.tsx` | Login/signup with approval workflow |
| `app/admin/page.tsx` | Admin page wrapper with server-side auth check |
| `app/admin/_components/admin-panel.tsx` | Full admin dashboard (sessions, recording, QR, transcript) |
| `app/join/[id]/page.tsx` | Attendee join page wrapper |
| `app/join/[id]/_components/join-session.tsx` | Attendee experience (language select, SSE, TTS, auto-reconnect) |
| `app/api/transcribe/route.ts` | Audio transcription endpoint |
| `app/api/sessions/[id]/translate/route.ts` | Translation + SSE broadcast |
| `app/api/sessions/[id]/listen/route.ts` | SSE stream for attendees |
| `app/api/sessions/[id]/qrcode/route.ts` | QR code generation |
| `app/api/sessions/[id]/route.ts` | Session CRUD (GET, PATCH, DELETE) |
| `app/api/sessions/route.ts` | Session list + create |
| `app/api/tts/route.ts` | Neural text-to-speech |
| `app/api/signup/route.ts` | User registration with approval |
| `app/api/auth/approve/route.ts` | Email-based user approval |
| `app/api/auth/change-password/route.ts` | Password change |
| `lib/constants.ts` | Language definitions and mappings |
| `lib/session-store.ts` | In-memory SSE connection manager |
| `lib/auth.ts` | NextAuth configuration |
| `lib/auth-guard.ts` | Reusable auth check for API routes |
| `lib/text-cleanup.ts` | Filler word removal utility |
| `lib/dictionaries.ts` | Domain dictionaries (church, medical, etc.) — currently disabled |
| `middleware.ts` | Sets `Permissions-Policy: microphone=*` |
| `prisma/schema.prisma` | Database schema (User, Session) |
| `scripts/seed.ts` | Database seeding (admin + test users) |
| `app/layout.tsx` | Root layout with fonts, providers, metadata |
| `app/globals.css` | Tailwind config, CSS variables, animations |

---

## 13. Technologies & Dependencies

| Category | Technology |
|----------|------------|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Database | PostgreSQL via Prisma ORM |
| Auth | NextAuth.js (JWT strategy) |
| Password | bcryptjs |
| Real-time | Server-Sent Events (SSE) |
| AI/LLM | Abacus AI API (OpenAI-compatible) |
| TTS | Gemini 2.5 Flash Preview TTS + Browser SpeechSynthesis |
| QR Codes | `qrcode` npm package |
| Icons | Lucide React |
| Toasts | Sonner |
| Fonts | DM Sans, Plus Jakarta Sans, JetBrains Mono (Google Fonts) |

---

## 14. Design System

| Element | Value |
|---------|-------|
| **Background** | Gradient: `from-[#0f0c29] via-[#302b63] to-[#24243e]` |
| **Accent** | Violet-500 to Indigo-600 gradient |
| **Cards** | `bg-white/5`, `border-white/10`, `rounded-2xl` |
| **Text** | White with opacity variants (`text-white/60`, `text-white/40`) |
| **Heading Font** | Plus Jakarta Sans (`font-display`) |
| **Body Font** | DM Sans (`font-sans`) |
| **Mono Font** | JetBrains Mono (`font-mono`) |
| **Active states** | Green dot pulse (recording), violet pulse (translating) |
| **Mobile** | Responsive with `sm:` breakpoints throughout |

---

## 15. Data Flow — Complete Pipeline

```
1. Admin clicks "Start Recording"
   └─▶ getUserMedia() → MediaRecorder starts

2. Every 3.5 seconds: segment completes
   └─▶ Blob (webm/opus, ~128kbps) → base64
       └─▶ POST /api/transcribe
           ├─▶ gpt-audio-1.5 (primary)
           │   └─▶ If fails → gemini-2.5-flash (fallback)
           └─▶ Post-process:
               ├─ Remove quotes
               ├─ Filter SILENCE markers
               ├─ cleanFillers() → remove verbal tics
               ├─ isOnlyFillers() → discard if all fillers
               └─ Hallucination loop detection

3. Transcript received → deduplicate → display in admin panel
   └─▶ POST /api/sessions/[id]/translate
       ├─▶ Broadcast original to source-language listeners (immediate)
       └─▶ gpt-5.4-mini batched translation
           └─▶ JSON: { es: "...", fr: "...", ... }
               └─▶ sessionStore.broadcast() per language

4. Attendee receives SSE event { type: 'translation', text, ... }
   ├─▶ Display translated text (slide-in animation)
   └─▶ POST /api/tts
       ├─▶ cleanFillers() → skip if only fillers
       └─▶ gemini-2.5-flash-preview-tts → base64 MP3
           └─▶ Audio queue → sequential playback
               └─▶ If fails → Browser SpeechSynthesis fallback

5. Admin clicks "End Session"
   └─▶ PATCH /api/sessions/[id] { status: 'ended', transcript }
       ├─▶ Save transcript to database
       └─▶ sessionStore.endSession() → broadcast session_ended → close SSE
```

---

## 16. Changelog

### June 21, 2026 (Latest)
- **Recording segment reduced to 3.5s** (from 8s) for faster transcription latency
- **Minimum blob size threshold** reduced to 500 bytes (from 1000) for shorter segments
- **SSE Auto-Reconnect** added for attendees — exponential backoff (1s→16s), up to 5 attempts, manual reconnect button
- **Session info on join page** — attendees see session name and speaker language before choosing
- **Early session-ended detection** — shows message if joining a concluded session
- **Landing page "How It Works" section** — 3-step visual explainer added
- **Mobile responsiveness overhaul** — admin panel, join page, and landing page fully optimized for small screens
- **Connection status indicators** — reconnecting spinner, disconnected state with retry button
