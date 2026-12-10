# TipsyBee (v1.0)

TipsyBee is a colourful, two-screen multiplayer spelling party game built for living rooms, game nights, and group gatherings.

- **Public TV Display (`/room/[code]`):** Built for 16:9 TV readability from across a room. Shows round progress, current player, server-synchronized countdown timers, pronunciation audio wave, revealed hints, compact Top 3 leaderboard, tie-breakers, and winner podium — keeping the word spelling strictly hidden behind a clean dash (`—`) until the host explicitly clicks **Reveal Word on TV** (never exposing `definition` or `exampleSentence` on the TV).
- **Private Mobile Admin Controller (`/admin/[code]/*`):** Mobile-first host controller paired via a single-use QR code (or `HOST_PIN` recovery). Shows full admin-only word details (`spelling`, `definition`, `exampleSentence`, hints) and provides one-handed controls for pronunciation replay, timers, pause/resume, hints, judging, same-word steals, skip word, bounded undo, explicit answer reveal, mid-game round adjustments (min 5 rounds), manual auditable score overrides, and reusable CSV/paste Word Bank management.

> **Source of truth:** [TIPSYBEE_PID.md](./TIPSYBEE_PID.md) (v1.1)

---

## Core Game & Security Capabilities

- **Hidden-Word Reveal Gate:** Every turn starts with `is_word_revealed = false`. Answering Correct, Incorrect, or resolving a Steal never auto-reveals the word; the TV reveals `spelling` only after the host triggers **Reveal Word**.
- **Same-Word Steals:** Missed turns open a 10s volunteer window and configurable steal attempt timer (`20s` default) reusing `original_turn_id`'s word with prior hints retained and a flat **50% of base points** award (`5` / `10` / `15`).
- **Pronunciation Engine (`lib/pronunciation/` + `GET /api/pronunciation`):** Plays human-recorded dictionary MP3 audio from `dictionaryapi.dev` first (with ~100ms Bluetooth buffer), automatically falling back to smart-ranked browser `SpeechSynthesis` voices at `0.9×` default speed.
- **Server-Authoritative Sync:** Optimistic concurrency checks via `games.state_version` (`409 Conflict` duplicate protection), transactional scoring with auditable `score_events`, server-timestamp timers with pause/resume preservation and disconnected auto-expiry, and visibility-aware 1s polling with exponential retry backoff.
- **Zero Public Secrets:** `HOST_PIN` gates `/setup`, `/history`, and Word Bank mutations using HTTP-only signed cookies; QR pairing tokens are hashed, single-use, and exchanged for per-game HTTP-only admin cookies before the pairing screen transitions automatically to `/room/[code]`.

---

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS v4 + Plus Jakarta Sans & Inter |
| UI Components | shadcn/ui + CVA + Lucide React |
| Database | Neon PostgreSQL (`@neondatabase/serverless`) — zero Supabase packages |
| ORM & Migrations | Drizzle ORM & Drizzle Kit |
| Validation | Zod |
| Pronunciation | Free Dictionary API MP3 + Browser `SpeechSynthesis` |
| Testing | Vitest (unit, React DOM safety, route/security, live Neon integration) |

---

## Application Routes

| Route | Purpose | Access |
| :--- | :--- | :--- |
| `/` | Welcome page, scoring overview, room lookup & quick navigation | Public |
| `/room/[code]` | 16:9 Public TV Display (all 12 game states + audio unlock gate) | Public (read-only) |
| `/results/[gameId]` | Full completed game summary, podium, stats & round breakdown | Public |
| `/setup` | Game setup wizard, word pack manager & single-use QR pairing screen | `HOST_PIN` cookie |
| `/history` | Completed results archive & resumable active/paused games | `HOST_PIN` cookie |
| `/admin/pair` | Single-use QR pairing token claim & recovery landing page | Pairing token / `HOST_PIN` |
| `/admin/[code]` | Mobile Admin Live Game Control (`Game Control`) | Per-game Admin cookie |
| `/admin/[code]/leaderboard` | Live rankings, round scores & auditable manual score overrides | Per-game Admin cookie |
| `/admin/[code]/words` | Reusable Word Packs manager & CSV/copy-paste importer | Per-game Admin cookie |
| `/admin/[code]/settings` | Mid-game round adjustments (min 5), timers, speech, player active toggle & pause/end | Per-game Admin cookie |

---

## Local Development Setup

### Prerequisites

- **Node.js** `20+` and **npm**
- A **Neon PostgreSQL** database connection string (`DATABASE_URL`)

### Steps

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy `.env.example` to `.env.local` and set your local secrets:

   ```powershell
   # PowerShell
   Copy-Item .env.example .env.local
   ```

   Variables in `.env.local`:
   - `DATABASE_URL` — Neon PostgreSQL connection string (with `?sslmode=require`)
   - `HOST_PIN` — Passcode protecting `/setup`, `/history`, and Word Bank mutations
   - `SESSION_SECRET` — 32+ character random secret for signing HTTP-only host/admin cookies
   - `NEXT_PUBLIC_APP_URL` — Optional public base URL for QR pairing links (defaults to `http://localhost:3000` locally)

3. **Apply Drizzle migrations & verify Neon connectivity**

   ```bash
   npm run db:migrate
   npm run db:check
   ```

4. **Start the development server**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000` in your browser, or inspect `/api/health` for server + Neon status.

---

## Vercel Deployment

1. Import the repository into Vercel as a standard Next.js project (`npm run build` / `next build`).
2. Configure **Environment Variables** in Vercel Project Settings:
   - **Required:** `DATABASE_URL`, `HOST_PIN`, `SESSION_SECRET`
   - **Optional:** `NEXT_PUBLIC_APP_URL` — only needed if overriding automatic `origin` / `x-forwarded-host` / `VERCEL_URL` resolution for custom domains.
3. Ensure Neon migrations (`npm run db:migrate`) have been applied to the production database.

---

## Available Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production Next.js bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint + Next.js + React 19 checks |
| `npm run typecheck` | Run TypeScript compiler check (`tsc --noEmit`) |
| `npm test` | Run all Vitest unit, DOM, API, and live Neon integration suites |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run db:check` | Verify Neon PostgreSQL connectivity via `.env.local` |
| `npm run db:generate` | Generate Drizzle SQL migrations from `lib/db/schema.ts` |
| `npm run db:migrate` | Apply Drizzle migrations to Neon |
| `npm run db:push` | Push Drizzle schema directly to Neon |
| `npm run db:studio` | Open Drizzle Studio |

---

## Project Structure

```text
tipsybee/
├── app/
│   ├── api/
│   │   ├── admin/                # Authenticated admin pairing, recovery, state & actions APIs
│   │   ├── health/               # Server & Neon readiness endpoint
│   │   ├── host/                 # HOST_PIN auth, game creation, history & lifecycle APIs
│   │   ├── pronunciation/        # Server dictionary MP3 audio lookup (?word= / ?turnId=)
│   │   ├── rooms/[code]/state/   # Public read-only TV state endpoint (state_version aware)
│   │   └── word-packs/           # Word pack CRUD & import endpoints
│   ├── admin/[code]/             # Mobile Admin Controller (control, leaderboard, words, settings)
│   ├── admin/pair/               # Single-use QR claim page
│   ├── history/                  # HOST_PIN-gated game history & resume list
│   ├── results/[gameId]/         # Completed game results & round-by-round breakdown
│   ├── room/[code]/              # 16:9 Public TV Display
│   ├── setup/                    # HOST_PIN-gated game setup & QR pairing handoff
│   ├── globals.css               # TipsyBee CSS tokens & Tailwind v4 theme
│   ├── layout.tsx                # Root layout with Plus Jakarta Sans & Inter
│   └── page.tsx                  # Welcome page
├── components/
│   ├── admin/                    # Admin controller panels, overview bar, setup wizard & PIN gate
│   ├── branding/                 # TipsyBeeLogo & SystemStatusCard
│   ├── layout/                   # Separated PublicShell & AdminShell
│   ├── tv-display/               # All 12 TV states, CountdownTimer, AudioWave, Leaderboard, Podium
│   ├── ui/                       # shadcn/ui primitives (Button, Card, Badge, Separator)
│   └── word-bank/                # CSV / paste importer, validator & editable preview table
├── docs/                         # Architecture, database, game rules & testing documentation
├── drizzle/                      # Drizzle Kit PostgreSQL migrations
├── hooks/                        # Visibility/focus-aware 1s TV & Admin polling hooks
├── lib/
│   ├── db/                       # Neon serverless Pool + Drizzle client & 11-table schema
│   ├── game-engine/              # Server-authoritative game engine, rounds, expiry & serializer
│   ├── imports/                  # CSV/TSV parser, column normalization & duplicate validation
│   ├── polling/                  # Exponential retry backoff helpers
│   ├── pronunciation/            # Dictionary MP3 lookup + smart browser SpeechSynthesis
│   ├── scoring/                  # Scoring matrix, flat 50% steals & competition ranking
│   ├── security/                 # HOST_PIN, single-use QR pairing, cookies & Vercel origin resolver
│   ├── timer/                    # Server-authoritative countdown & pause/resume helpers
│   └── validation/               # Zod schemas & pool constraints (min 5 rounds)
├── scripts/check-db.ts           # CLI Neon connectivity verification
├── tests/                        # 12 Vitest unit, DOM safety, route security & Neon integration suites
├── .env.example                  # Environment variable template
├── PROJECT_STATUS.md             # Phase tracker, verification log & known limitations
└── TIPSYBEE_PID.md               # Product Implementation Document (source of truth)
```

---

## Documentation

- [PROJECT_STATUS.md](./PROJECT_STATUS.md) — Phase completion log, verification results, and known limitations
- [docs/architecture.md](./docs/architecture.md) — System architecture, sync polling, and security boundaries
- [docs/database.md](./docs/database.md) — Drizzle PostgreSQL schema (11 tables) and audit trail
- [docs/game-rules.md](./docs/game-rules.md) — Scoring matrix, hidden-word reveal gate, steals, and edge cases
- [docs/testing.md](./docs/testing.md) — Automated Vitest suites and two-device manual QA checklist
