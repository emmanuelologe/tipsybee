# TipsyBee Testing Guide

TipsyBee uses **Vitest** (`vitest.config.mts`) for unit, React DOM safety, API security, and live Neon PostgreSQL integration tests.

## Running Tests

| Command | Scope |
| :--- | :--- |
| `npm test` | Runs all 13 unit, component, API, and live Neon integration test files |
| `npm run test:watch` | Interactive Vitest watch mode |
| `npm run typecheck` | Strict TypeScript check (`tsc --noEmit`) |
| `npm run lint` | ESLint + Next.js + React 19 hooks verification |
| `npm run build` | Full production Next.js Turbopack build |
| `npm run db:check` | Standalone Neon PostgreSQL connection ping |

## Vitest Configuration Notes

- **Config:** [vitest.config.mts](../vitest.config.mts) aliases `@` to the repository root and maps `server-only` to [tests/mocks/server-only.ts](../tests/mocks/server-only.ts) so server modules can be tested directly outside the Next.js bundler while keeping production `server-only` guards intact.
- **Neon Execution:** `fileParallelism: false`, `retry: 1`, and `testTimeout: 240000` (with `960000`ms on the full 10-round lifecycle integration suite) ensure sequential execution of live Neon integration suites without WebSocket pool contention.
- **Automatic Cleanup:** Every Neon integration test tracks created `games`, `players`, and `word_packs` IDs and deletes them in `afterAll` before calling `closeDb()`.

## Automated Test Suites

| Test File | Coverage |
| :--- | :--- |
| `tests/scoring.test.ts` | Exact scoring matrix (`10/8/5/5`, `20/15/10/10`, `30/23/15/15`), `.5` round-up, flat 50% steals, competition ranking |
| `tests/timer.test.ts` | Server timer windows, remaining seconds, expiry detection, pause/resume preservation |
| `tests/imports-and-pool.test.ts` | CSV/TSV parsing, `snake_case` & `camelCase` header normalization, duplicate detection, pool size & `< 5` buffer validation, min 5 rounds, `Mixed` round difficulty |
| `tests/serializer.test.ts` | Public TV payload sanitizer (`spelling: null` until `isWordRevealed === true`, `definition` included, `exampleSentence` strictly server-masked while hidden and unmasked after reveal, TTS `pronunciationPayload` isolation) |
| `tests/tv-display-reveal.test.tsx` | SSR DOM assertions across all 12 TV display states verifying `spelling` and `pronunciationPayload` never appear while hidden, definitions + masked examples render safely, and `steal_window` renders pulsing `"STEAL OPEN!"` without timer |
| `tests/pronunciation.test.ts` | Dictionary MP3 preference + smart `SpeechSynthesis` fallback, ~100ms lead-in buffer, voice ranker (`Google US/UK English`, `Natural`/`Online`/`Enhanced`), rate clamping (`0.9` default), unavailable-TTS handling |
| `tests/polling-and-origin.test.ts` | Exponential polling backoff (`1s -> 10s`), `needsTimerExpiryResolution` paused/active/untimed-steal guards, Vercel/proxy `resolveAppBaseUrl` origin resolution |
| `tests/polish-fixes.test.tsx` | Clickable `<Link href="/">` logo, min 5 rounds & mid-game `updateGameRounds` lower/upper pool bounds, MP3-first playback |
| `tests/tipsy-and-steal-polish.test.tsx` | Server-side inflection masking, Tipsy Mode half-unit formatting & penalty math, pulsing red TV `"STEAL OPEN!"`, `"Most Tipsy"` podium badge, any-player steal drink assignment, `"off"` mode, untimed manual steals, and Undo drink rollbacks against Neon |
| `tests/game-engine.integration.test.ts` | Live Neon integration: immutable `game_words` snapshots, pool blocks, single-use QR tokens, hidden-word reveal gate, manual steals, pause/resume, `skipWord`, bounded `undoLastAction` (`undo_reversal` `score_events`), `togglePlayerActive`, sudden-death tie-breakers |
| `tests/phase4-security-and-api.test.ts` | `HOST_PIN` cookie auth, single-use QR claim + replay rejection, unauthorized `401` admin API protection, `409` stale `state_version` rejection |
| `tests/phase5-sync-reliability.test.ts` | Concurrent double-tap `409` protection (`Promise.all`), disconnected timer auto-expiry (`turn_active` -> `turn_judged` hold, untimed `steal_window`, `steal_active`), pause/resume TV + Admin parity, full `turn -> miss -> open_steal -> steal -> reveal_word` sync cycle |
| `tests/phase6-e2e-v1.test.tsx` | Full 10-round `Mixed`-difficulty live Neon game lifecycle, `score_events` sum integrity, `/results` & `/history` persistence, `shared_winner` tie-breaker, `GET /api/pronunciation` (`?word=` & `?turnId=` zero-leak), Word Bank `401` gating, long-name/word TV DOM safety |

## Two-Device Manual QA Checklist (TV + Phone)

1. **Setup & Pool Validation (`/setup`):** Sign in with `HOST_PIN`, confirm minimum 5 rounds is enforced, import or select a word pack (verify CSV with both `snake_case` and `camelCase` headers), add 2+ players in order, and confirm creating a game is blocked if `words < players * rounds`.
2. **Single-Use QR Pairing (`/setup` -> `/admin/pair` -> `/room/[code]`):** Scan the setup QR code from a mobile phone, verify the phone lands on `/admin/[code]` cleanly, confirm the laptop automatically transitions to `/room/[code]` with no pairing token remaining, and confirm scanning the same QR link a second time is rejected.
3. **TV Audio Unlock & Pronunciation (`/room/[code]`):** Click **"Click to Enable Audio / Ready TV"** on the TV lobby, begin Turn 1 from the phone, and confirm the TV plays dictionary human audio (or smart `SpeechSynthesis` fallback at `0.9×`) cleanly without Bluetooth clipping.
4. **Hidden-Word Gate & Hints:** Confirm the TV shows a prominent dash (`—`), difficulty, category, and timer — NEVER `spelling`, letter count, `definition`, or `exampleSentence`. Judge **Correct** or **Incorrect** and verify the word stays hidden until tapping **Reveal Word on TV**.
5. **Same-Word Steals, Skip & Undo:** On a missed word with hints already shown, select a different volunteer, verify the same word is reused with prior hints retained and flat 50% base points awarded, test **Skip Word** and bounded **Undo** (before advancing/revealing), and check `/admin/[code]/leaderboard` manual adjustment audit logging.
6. **Mid-Game Adjustments (`/admin/[code]/settings`):** Increase/decrease total rounds mid-game (verify lower bound `max(5, currentRound)` and unused pool cap), mark a player `Inactive`, and pause/resume mid-turn while confirming TV + Phone timer parity.
7. **Reconnect & Home Navigation:** Toggle phone airplane mode briefly (`"Reconnecting..."` banner preserves state and resyncs on reconnect), refresh `/room/[code]` mid-turn (restores exact phase/timer/hints/reveal state with re-unlock button if needed), refresh `/admin/[code]` (or test `HOST_PIN` recovery), and click the top TipsyBee logo to navigate to `/` without resetting active Neon state.
8. **End-of-Game & Archive:** Finish the final round (exercising Tie-Breaker Sudden Death or Shared Winner if tied), inspect `/results/[gameId]`, and confirm the game appears in `/history`.
