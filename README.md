# TipsyBee

TipsyBee is a colourful, two-screen multiplayer spelling party game built for living rooms, game nights, and group gatherings.

- **Public TV Display (`/room/[code]`, coming in Phase 3):** Displays round progress, current player, countdown timer, pronunciation playback, hints, and compact leaderboard — keeping the word spelling strictly hidden until the host clicks **Reveal**.
- **Private Mobile Admin Controller (`/admin/[code]`, coming in Phase 4):** Lets the host control timers, replay pronunciation, reveal hints, judge answers, manage steals, skip words, undo the last action, and reveal answers from a phone.

> **Source of truth:** [TIPSYBEE_PID.md](./TIPSYBEE_PID.md) (v1.1)

---

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| UI Components | shadcn/ui + Radix/CVA primitives |
| Icons | Lucide React |
| Database | Neon PostgreSQL (replaces Supabase completely) |
| ORM & Migrations | Drizzle ORM & Drizzle Kit |
| Validation | Zod |
| Pronunciation | Browser `SpeechSynthesis` API (Phase 3) |

---

## Prerequisites

- **Node.js** `20+` and **npm**
- A **Neon PostgreSQL** database connection string (`DATABASE_URL`)

---

## Local Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy `.env.example` to `.env.local` and fill in your values:

   ```bash
   # PowerShell
   Copy-Item .env.example .env.local
   ```

   Required variables in `.env.local`:
   - `DATABASE_URL` — Neon PostgreSQL connection string (with `?sslmode=require`)
   - `HOST_PIN` — Passcode protecting `/setup`, `/history`, and Word Bank mutations
   - `SESSION_SECRET` — Random server-side secret for HTTP-only admin cookies
   - `NEXT_PUBLIC_APP_URL` — Base URL used for QR pairing links (default `http://localhost:3000`)

3. **Verify Neon PostgreSQL connection**

   ```bash
   npm run db:check
   ```

4. **Start the development server**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000` in your browser. You can also inspect live server/database readiness at `GET /api/health`.

---

## Available Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production Next.js bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint checks |
| `npm run typecheck` | Run TypeScript compiler check (`tsc --noEmit`) |
| `npm run db:check` | Verify Neon PostgreSQL connectivity via `.env.local` |
| `npm run db:generate` | Generate Drizzle SQL migrations from `lib/db/schema.ts` |
| `npm run db:migrate` | Apply Drizzle migrations |
| `npm run db:push` | Push Drizzle schema directly to Neon |
| `npm run db:studio` | Open Drizzle Studio |

---

## Project Structure

```text
tipsybee/
├── app/
│   ├── api/health/route.ts       # Server & Neon connectivity health check
│   ├── globals.css               # TipsyBee CSS variables & Tailwind v4 theme
│   ├── layout.tsx                # Root layout with Plus Jakarta Sans & Inter
│   └── page.tsx                  # Welcome page & design system showcase
├── components/
│   ├── branding/                 # TipsyBeeLogo & SystemStatusCard
│   ├── layout/                   # Separated PublicShell & AdminShell
│   └── ui/                       # shadcn/ui primitives (Button, Card, Badge, Separator)
├── drizzle/                      # Drizzle Kit migration output directory
├── lib/
│   ├── db/                       # Server-only Neon + Drizzle client & schema placeholder
│   ├── design-tokens.ts          # TipsyBee palette & scoring preview constants
│   ├── env.ts                    # Server-only Zod environment helpers
│   └── utils.ts                  # cn() Tailwind class helper
├── scripts/
│   └── check-db.ts               # CLI Neon connectivity verification script
├── .env.example                  # Environment variable template (including HOST_PIN)
├── components.json               # shadcn/ui configuration
├── drizzle.config.ts             # Drizzle Kit PostgreSQL config
├── PROJECT_STATUS.md             # Phase tracker & verification log
└── TIPSYBEE_PID.md               # Product Implementation Document (source of truth)
```

---

## Current Status

See [PROJECT_STATUS.md](./PROJECT_STATUS.md) for current phase progress and verification status.
