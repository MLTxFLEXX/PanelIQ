# PanelIQ — AI 3-Member Campus Placement Mock Interview Platform

An improved alternative to MockPanel.in built for Indian college campus placements across both **Tech** (SWE, Frontend, Backend, Data/ML) and **Core Engineering** (Mechanical, Electrical, Metallurgy, Production), plus **HR & Behavioral** rounds.

## Phase 1 Architecture

```text
MOCK PANEL/
├── .gitignore
├── package.json              # Convenience root scripts
├── README.md
├── server/                   # Node.js + Express 5 + Prisma + Neon PostgreSQL
│   ├── .env.example
│   ├── package.json
│   ├── prisma/
│   │   ├── schema.prisma     # User, Track, InterviewSession, InterviewTurn
│   │   └── seed.js           # Idempotent catalog seed (7 placement tracks)
│   └── src/
│       ├── index.js          # Server entrypoint & graceful shutdown
│       ├── app.js            # Express app, Helmet, CORS, routes, errors
│       ├── config/env.js     # Environment configuration
│       ├── lib/              # prisma.js, jwt.js, pdf.js, gemini.js
│       ├── middleware/       # auth.js, upload.js, validate.js, errorHandler.js
│       ├── controllers/      # auth, user, track, session
│       └── routes/           # /api/auth, /api/user, /api/tracks, /api/sessions
└── client/                   # Vite + React 18 + Tailwind CSS (Dark Mode)
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vite.config.js        # Proxies /api -> http://localhost:5000
    ├── tailwind.config.js
    ├── postcss.config.js
    └── src/
        ├── api/client.js
        ├── context/AuthContext.jsx
        ├── components/       # Navbar, ProtectedRoute, DomainBadge, ResumeUploadCard, TrackCard
        └── pages/            # Landing, Login, Register, Dashboard, Studio
```

## Database Models (Prisma + Neon PostgreSQL)

- **`User`**: `id`, `name`, `email`, `passwordHash`, `branch`, `credits`, `resumeText`, `resumeFileName`, `resumeUpdatedAt`, `createdAt`
- **`Track`**: `id`, `title`, `domain` (`TECH | CORE | HR`), `difficulty`, `systemContextJson`, `createdAt`
- **`InterviewSession`**: `id`, `userId`, `trackId`, `status` (`CREATED | IN_PROGRESS | COMPLETED | CANCELLED`), `overallScore`, `reportJson`, `createdAt`, `updatedAt`
- **`InterviewTurn`**: `id`, `sessionId`, `speaker`, `transcript`, `wpm`, `fillerCount`, `whiteboardImageBase64`, `createdAt`

## API Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server & Neon PostgreSQL health check |
| `POST` | `/api/auth/register` | Public | Register user, hash password (bcrypt), set httpOnly JWT cookie |
| `POST` | `/api/auth/login` | Public | Verify credentials, set httpOnly JWT cookie |
| `GET` | `/api/auth/me` | Cookie | Get authenticated user profile & resume metadata |
| `POST` | `/api/auth/logout` | Public | Clear httpOnly JWT cookie |
| `POST` | `/api/user/resume` | Cookie | Upload PDF (`resume` field, max 5 MB), extract text via `pdf-parse`, save to `User.resumeText` |
| `DELETE` | `/api/user/resume` | Cookie | Remove stored resume text & metadata |
| `GET` | `/api/tracks` | Public | List seeded tracks (optional `?domain=TECH\|CORE\|HR`) |
| `GET` | `/api/tracks/:id` | Public | Fetch single track & 3-member panel context |
| `POST` | `/api/sessions` | Cookie | Atomically spend 1 credit & create a new `InterviewSession` |
| `GET` | `/api/sessions` | Cookie | List the logged-in user's sessions |
| `GET` | `/api/sessions/:id` | Cookie | Load a session, its track, and persisted `InterviewTurn` rows |
| `POST` | `/api/interview/:sessionId/turn` | Cookie | Phase 2 state machine + Gemini Structured JSON turn orchestration; saves both candidate & AI turns to `InterviewTurn` |
| `POST` | `/api/interview/:sessionId/whiteboard` | Cookie | Phase 3 Gemini Vision review of canvas PNG (`imageBase64`) and/or `codeSnippet`; persists critique & diagram in `InterviewTurn` |
| `POST` | `/api/interview/:sessionId/complete` | Cookie | Phase 4 final Gemini evaluation rubric (`overallScore`, 5-axis scores, 3 strengths, 3 quoted red flags, 2 improved answers); marks `COMPLETED` |
| `GET` | `/api/payments/packages` | Public | List server-authoritative Razorpay UPI/card credit packs & test-mode flag |
| `POST` | `/api/payments/create-order` | Cookie | Create Razorpay order (or local test order when `RAZORPAY_TEST_MODE=true` & keys unset) |
| `POST` | `/api/payments/verify-payment` | Cookie | Verify Checkout HMAC SHA256 signature and atomically increment `User.credits` |
| `POST` | `/api/payments/verify-webhook` | HMAC | Idempotent Razorpay webhook (`x-razorpay-signature` verified against raw request body) |

## Setup Instructions

### 1. Prerequisites
- Node.js 20+ (tested on Node 24)
- A free [Neon PostgreSQL](https://neon.tech) database
- A [Google Gemini API key](https://aistudio.google.com/app/apikey) (ready for Phase 2)

### 2. Install Dependencies
From the project root (`d:\MOCK PANEL`):

```bash
npm run install:all
```

Or separately:
```bash
npm --prefix server install
npm --prefix client install
```

### 3. Configure Environment Variables

Copy the example files:
```bash
copy server\.env.example server\.env
copy client\.env.example client\.env
```

Edit `server/.env`:
1. Paste your Neon **pooled** connection string into `DATABASE_URL`.
2. Paste your Neon **direct/unpooled** connection string into `DIRECT_URL`.
3. Generate a strong `JWT_SECRET`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
4. (Optional for Phase 1, required for Phase 2) Add your `GEMINI_API_KEY`.

Keep `VITE_API_URL=` empty in `client/.env` for local development so Vite proxies `/api` to `http://localhost:5000` (keeps httpOnly cookies same-origin).

### 4. Push Schema & Seed Interview Tracks

```bash
npm run prisma:generate
npm run prisma:push
npm run prisma:seed
```

To use formal migrations instead of `db push`:
```bash
npm run prisma:migrate
npm run prisma:seed
```

### 5. Run Both Dev Servers

In terminal 1 (Backend on `http://localhost:5000`):
```bash
npm run dev:server
```

In terminal 2 (Frontend on `http://localhost:5173`):
```bash
npm run dev:client
```

### 6. Smoke Test Flow
1. Open `http://localhost:5173` — landing page loads tracks live from PostgreSQL.
2. Click **Get Started**, register a student account (starts with `5` credits).
3. On `/dashboard`, upload a text-based PDF resume — confirm parsed word/char count and inspect the extracted text.
4. Select any Tech, Core Engineering, or HR track (e.g., *Core Mechanical – Tata Steel Style*).
5. Click **Start Mock Interview** — creates a real `InterviewSession` in Postgres, deducts 1 credit, and opens `/studio/:sessionId`.

## Phase 2: Live 3-Panelist Interview Studio & Orchestration Engine
- **Backend State Machine (`server/src/services/interviewOrchestrator.js`)**: Enforces `INTRO` → `RESUME_GRILL` → `CORE_TECHNICAL` → `WHITEBOARD_OR_CODE` → `HR_WRAPUP` → `COMPLETED` with phase pacing limits and Gemini Structured JSON Output (`nextSpeaker`, `nextPhase`, `triggerWhiteboard`, `whiteboardPrompt`, `speechText`, `internalCritique`).
- **Resume Grilling**: During `RESUME_GRILL`, the state machine assigns `TECH_LEAD` and injects `User.resumeText` into the system prompt for project/skill-specific follow-ups.
- **Voice Input & Live Analytics (`client/src/hooks/useSpeechRecognition.js`, `client/src/utils/speechAnalytics.js`)**: Push-to-Talk via Web Speech API (`en-IN`) with live captions, live WPM, filler-word tracking (`um`, `uh`, `like`, `basically`, `actually`), and editable text fallback.
- **Pluggable TTS (`client/src/services/ttsService.js`)**: Uses browser `speechSynthesis` with 3 distinct voices/pitches/rates by default. Call `ttsService.registerProvider('elevenlabs', adapter)` / `ttsService.setProvider('elevenlabs')` to swap in ElevenLabs or Cartesia later.
- **Zero-Cost Local Recording (`client/src/hooks/useLocalRecorder.js`)**: Records webcam + mic locally via `MediaRecorder` and downloads `.webm` directly—nothing is uploaded to the server.
- **Interactive Whiteboard (`client/src/components/WhiteboardPanel.jsx`)**: Auto-opens on `triggerWhiteboard: true`, displays the panel's prompt, and attaches a PNG sketch snapshot (`whiteboardImageBase64`) to the next candidate turn.

## Setup Notes for Live Gemini Calls
- Ensure `GEMINI_API_KEY` is set in `server/.env` (optional for Phase 1 auth/dashboard, required for `POST /api/interview/:sessionId/turn`).
- OAuth placeholders (`GITHUB_CLIENT_ID`, `GOOGLE_CLIENT_ID`) are documented in `server/.env.example`.
