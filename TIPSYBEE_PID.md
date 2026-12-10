# TipsyBee — Product Implementation Document (PID)

**Document version:** 1.1  
**Project name:** TipsyBee  
**Document purpose:** Product specification and implementation guide for Google Antigravity  
**Status:** Approved for initial development

---

## 1. Product Overview

TipsyBee is a multiplayer spelling game designed for friends, family gatherings, and game nights.

The experience is built around a shared television or laptop display and a private mobile admin controller. Players take turns spelling words aloud while the game pronounces each word and keeps its spelling hidden on the TV until the administrator clicks **Reveal**. An administrator controls the game from a phone, manages player turns, triggers hints and reveals, judges answers, handles steals, and monitors scores.

The product should feel like a polished, colourful party game rather than a traditional educational spelling application.

### Core Product Objective
Build a reliable, attractive, real-time multiplayer spelling game that can be started quickly, controlled privately from a phone, and displayed clearly on a television.

### Product Principles
1. Simple to understand and play.
2. Visually engaging and fun.
3. Reliable game-state management.
4. Fast, responsive controls for the administrator.
5. No unnecessary features or complexity.
6. No AI-generated words or AI judging.
7. No mandatory player accounts.

---

## 2. Technology Stack

Use the following stack throughout the project:

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js App Router |
| Language | TypeScript |
| Styling | Tailwind CSS |
| UI components | shadcn/ui |
| Icons | Lucide React |
| Database | Neon PostgreSQL |
| ORM | Drizzle ORM |
| Database migrations | Drizzle Kit |
| Authentication | Secure admin session/token system + optional `HOST_PIN` |
| Hosting | Vercel |
| Validation | Zod |
| Charts | Recharts, only where useful |
| Pronunciation | Browser SpeechSynthesis API |
| Real-time updates | Lightweight polling initially, with Neon as the authoritative data store |

**Important architecture rule:** Neon replaces Supabase completely. Do not install or use Supabase Auth, Supabase Database, Supabase Realtime, Supabase Storage, or Supabase client libraries.

Use Neon server-side database connections through Drizzle ORM. Never expose database credentials or admin secrets to the browser.

### Real-Time Architecture
Neon is the database, not a built-in real-time broadcast service. For the initial implementation:
- The server is the single authority for all game state.
- Each game maintains an incrementing integer `state_version` updated on every mutation.
- The TV display polls a protected public game-state endpoint approximately once per second, passing its last known `state_version` so the server can return a lightweight unchanged response (`304 Not Modified` or `{ unchanged: true }`) when nothing has changed.
- Polling pauses automatically when `document.visibilityState === "hidden"` and resumes immediately on focus.
- The admin controller polls for updated state and submits actions through server-side API endpoints using `state_version` checks to prevent double-click race conditions.
- The server validates every game action before updating the database.
- Timer calculations use server-generated timestamps, not independent client countdown timers. The browser animates the countdown using the authoritative end timestamp.
- Refreshing either device must restore the exact current game state.

Keep the update mechanism modular so WebSockets or a dedicated real-time service can be introduced later without rewriting the game engine.

---

## 3. Product Structure

TipsyBee has two primary interfaces.

### A. Public Game Display
**Route:** `/room/[code]`  
Designed for a laptop connected to a television, visible to players and spectators.

Displays:
- Clickable TipsyBee branding linking home (`/`).
- One-time **"Enable Audio / Ready TV"** button in the lobby (unlocks audio autoplay).
- Current round.
- Current player.
- Non-spoiling word metadata during active turns (difficulty badge, category, concealed long-dash indicator `—`, **definition**, **server-masked example sentence** with target spelling replaced by `______`, pronunciation playback indicator, and any revealed hints).
- **Revealed spelling** — strictly hidden until the administrator clicks **Reveal** (at which point the spelling and unmasked example sentence appear).
- Countdown timer (scheduled turn and steal attempt; steal volunteer window is untimed and host-triggered).
- Compact top-three leaderboard.
- Game status, Tipsy Mode drink callouts, and pulsing-red untimed **STEAL OPEN!** alert state.
- Round results and final results (with **"Most Tipsy"** highlight when enabled).

The display must be optimised for a 16:9 television screen and remain readable from across a room.

### B. Private Admin Controller
**Route:** `/admin/[code]`  
Designed primarily for mobile phones. Must be private and must never expose answers, controls, or administrative permissions to public display users.

The admin interface has four main sections:
1. Game Control
2. Leaderboard
3. Word Bank
4. Game Settings

At the top of the admin interface, display a live game overview containing:
- Current round out of total rounds (e.g., `Round 3 / 10`).
- Current player.
- Players who have completed their turns this round.
- Players still waiting this round.
- Remaining words in the game pool.
- Current leader.
- Game status / current phase.

This overview updates automatically.

---

## 4. Visual Identity and Design System

### Overall Direction
TipsyBee should look like a colourful, energetic, modern party game. Do not use a black-background gaming aesthetic or a generic corporate dashboard. Use confident typography, bold colour blocks, rounded surfaces, expressive buttons, and purposeful animations.

### Colour Palette

| Colour | Hex | Purpose |
| :--- | :--- | :--- |
| Sunshine Yellow | `#FFD43B` | Primary brand colour |
| Electric Blue | `#3478F6` | Secondary brand colour |
| Tangerine Orange | `#FF8736` | Highlights and actions |
| Soft Cream | `#FFF9E9` | Main background |
| White | `#FFFFFF` | Cards and surfaces |
| Deep Navy | `#172554` | Primary text |
| Mint Green | `#69D6A5` | Success states |
| Coral | `#FF6B6B` | Errors and warnings |
| Lavender | `#A78BFA` | Secondary accents |

### Colour Usage
- **Main TV background:** Sunshine Yellow, Soft Cream, or a balanced combination of bright colour panels.
- **Word reveal presentation:** Large, high-contrast typography on a clean contrasting surface when revealed.
- **Hidden word state:** Expressive card showing difficulty, audio wave/pronunciation status, and hints without leaking letter count or spelling.
- **Primary actions:** Electric Blue or Tangerine Orange.
- **Correct answers:** Mint Green.
- **Incorrect answers:** Coral.
- **Admin background:** Soft Cream with White cards and Deep Navy text.

Avoid using every colour simultaneously. Maintain a clear visual hierarchy.

### Typography
- **Headings:** Nunito Sans or Plus Jakarta Sans.
- **Body:** Inter or Plus Jakarta Sans.
- **Revealed spelling word:** Bold, oversized display typography readable across a room.

### UI Characteristics
- Rounded cards and buttons with subtle shadows.
- Large touch targets on mobile (minimum 48px height for primary controls).
- Smooth transitions and restrained celebratory animations for correct answers, steals, and reveals.
- No excessive gradients, no decorative filler, and no black full-screen backgrounds.

---

## 5. Game Setup & Admin Pairing

The administrator creates a game at `/setup` before players begin.

### Setup Configuration
- Player names (and initial turn order).
- Number of rounds.
- Selected word pack.
- Scheduled turn timer duration.
- Steal attempt timer duration.
- Difficulty configuration (`Easy`, `Medium`, `Hard`, or `Mixed`).
- Scoring configuration.

### Default Configuration

| Setting | Default |
| :--- | :--- |
| Number of rounds | 10 (minimum 5, adjustable mid-game within pool limits) |
| Scheduled turn timer | 45 seconds |
| Steal volunteer window | Untimed (manual host-triggered pulsing red alert) |
| Steal attempt timer | 20 seconds |
| Difficulty | Mixed (round-matched) |
| Scoring | Standard |
| Tipsy Mode | Shots (`Easy: 2`, `Med: 1`, `Hard: ½`, `Failed Steal: 1`, `Steal Assign: 1`; supports Shots, Sips, or Off in `0.5` increments) |
| Players | Configurable (minimum 2) |
| Word repetition | Disabled within a game |

### Word Pool Validation
- Before starting a game, validate that the selected word pack has at least `players.length * rounds` words.
- Block game start if the pool is too small, and display a warning if the buffer for skipped words is fewer than 5 extra words.
- If skips exhaust all remaining words mid-game, allow the admin to end the game cleanly or load additional unused words from a pack.

### Room Creation & Secure Admin Pairing Flow
1. The host creates a game on `/setup` (typically on the laptop connected to the TV, or directly on their phone).
2. The server generates a unique room code and a **single-use pairing token** embedded in a private admin QR code.
3. The host scans the private QR code with their phone.
4. The phone exchanges the single-use pairing token via a server endpoint for an **HTTP-only, Secure admin session cookie**, immediately invalidating the pairing token.
5. Once claimed, the laptop automatically transitions from the pairing screen to the public TV lobby (`/room/[code]`) so no admin token or QR code remains visible on the television.
6. The public TV URL (`/room/[code]`) and private admin URL (`/admin/[code]`) are strictly separate. Scanning or visiting a public room URL must never grant administrative permissions.

---

## 6. Game Rules and Mechanics

### 6.1 Round Structure
- Default game has 10 rounds.
- Every active player receives one scheduled turn per round in a consistent order.
- Each player receives one word per scheduled turn.
- **Mixed difficulty fairness:** When Difficulty is set to `Mixed`, all players in a given round receive words from the **same difficulty tier** so point potential stays fair within each round (e.g., Rounds 1–3 Easy, Rounds 4–7 Medium, Rounds 8–10 Hard, falling back to available tiers if a pack is unevenly distributed).
- After all players finish their scheduled turns for the round, display Round Results before advancing to the next round.

### 6.2 Scheduled Player Turn
1. The TV announces the current player.
2. The turn starts with the **word spelling hidden** (`is_word_revealed = false`). The TV displays non-spoiling info (difficulty, category, concealed long-dash indicator `—`, **definition**, **server-masked example sentence**, pronunciation status) while the admin phone displays the full word, spelling, definition, unmasked example sentence, and hints.
3. The TV automatically pronounces the word.
4. The administrator can replay the pronunciation at any time.
5. The administrator presses **Start Timer**. The timer must never start automatically before the admin is ready.
6. The 45-second countdown begins.
7. The player spells the word aloud.
8. The administrator marks the answer **Correct** or **Incorrect** (or the timer expires, which is treated as **Incorrect**).

### 6.3 Strict Word Reveal Rule
- **The spelling of the word must NEVER appear on the TV display until the administrator explicitly clicks the Reveal Word button.**
- Before reveal, `example_sentence` is **strictly masked server-side** (replacing case-insensitive occurrences and common inflections of `spelling` with `______`). Once `is_word_revealed === true`, the unmasked sentence appears alongside the revealed spelling.
- When a scheduled player answers **Correct** or **Incorrect** / times out, the turn holds in `turn_judged` while keeping the spelling strictly hidden until the host progresses or clicks **Reveal Word**.
- When a scheduled player misses, the word remains hidden throughout the hold, the untimed pulsing steal alert, and any steal attempt.
- Once the steal resolves (or if nobody takes it), the administrator clicks **Reveal Word** to display the spelling on the TV before advancing to the next turn.
- The administrator may also click **Reveal Word** manually at the end of any resolved turn.

### 6.4 Timer
- Default scheduled turn duration: 45 seconds.
- Default steal attempt duration: 20 seconds (configurable).
- Steal volunteer selection (`steal_window`) is **untimed and host-paced** — no 10-second auto-countdown.
- The administrator can pause and resume any active timer, preserving remaining time on the server.
- When a scheduled turn timer expires, the turn transitions to `turn_judged` (`timeout`, assigning any configured Tipsy Mode penalty) and holds for the host. When a steal attempt timer expires, it resolves as `timeout` in `steal_judged`.
- The server stores `timer_started_at` and `timer_ends_at`; refreshing or reconnecting never resets the timer.

### 6.5 Hints
Each word has two progressive hints, revealed manually by the administrator:
- **Hint 1:** Reduces available scheduled-turn points to 75% of base points.
- **Hint 2:** Reduces available scheduled-turn points to 50% of base points.
- Revealed hints appear on the TV display immediately without revealing the spelling.

### 6.6 Steal Opportunity & Tipsy Mode
Because the word remains hidden on the TV when the scheduled player misses, steals use the **exact same word**:
1. When a scheduled player answers incorrectly or their timer expires, the turn **holds in `turn_judged`** (assigning the difficulty-based Tipsy Mode drink penalty when enabled — default `2` Easy, `1` Medium, `0.5` Hard — and showing the callout on TV & phone so the room can react and drink).
2. In `turn_judged`, the host chooses either **Open Steal** (switches TV to a pulsing red/coral **"STEAL OPEN!"** untimed alert in `steal_window`) or **No Steal** (skips stealing cleanly so the host can click **Reveal Word**).
3. The original player is excluded from stealing.
4. While pulsing red in `steal_window`, the TV waits indefinitely until the admin selects a volunteer (enters `steal_active` with the configurable `steal_timer`) or taps **No One Took It** (`steal_judged` with `no_volunteer`).
5. Any hints already revealed during the original turn remain visible on the TV alongside the definition and masked example sentence.
6. A successful steal awards a flat **50% of the word's base points** (unaffected by prior hints), and when Tipsy Mode is active, lets the stealer pick **any active player in the game** (including the original player or anyone else) to take the configured drink (`1` default, assignable or skippable via `assign_steal_drink`).
7. A failed steal awards 0 points and assigns the `failedSteal` drink (`1` default) to the volunteer stealer.
8. Once the steal resolves (and drink assignment is resolved or skipped), the administrator clicks **Reveal Word** to show the spelling on the TV, then advances to the next scheduled player.
9. Reversing a turn miss, failed steal, or steal drink assignment via bounded **Undo Last Action** also reverses the associated drink total via a compensating `drink_events` `undo_reversal` entry.

### 6.7 Skip Word
- The administrator can click **Skip Word** during an active turn (e.g., if a word is mispronounced, broken, or inappropriate).
- Skipping marks the current `game_word` as used/skipped and immediately draws a **replacement word** of the same difficulty for the **same player**, resetting the turn timer and hint state.

### 6.8 Undo Last Action
To keep state transitions predictable and auditable, **Undo** has a strict boundary:
- Available only to reverse the **most recent judgment (`Correct` / `Incorrect`) or `Skip`** before the administrator advances to the next turn.
- Reversing a scored action creates a compensating negative entry in `score_events` rather than deleting historical records.
- Undo cannot cross round boundaries or revert completed prior turns.

### 6.9 Game Pause
The administrator can pause the entire game at any time. Pausing preserves:
- Current phase, round, player, and word.
- `is_word_revealed` state.
- Remaining timer seconds.
- Revealed hint state.
- Active steal state.
- Current scores.

Resuming restores the game from the exact point it paused.

### 6.10 Tie-Breakers & Mid-Game Player Management
- **Tie-breakers:** If two or more players are tied for 1st place at the end of the final round, the admin can either **Declare Shared Winner** or trigger a **Sudden-Death Tie-Breaker Round** (1 word per tied player until a sole leader emerges).
- **Mid-game player management:** Player roster and turn order lock once Round 1 starts. Mid-game, the admin can only mark a player **Inactive / Skip** (so their turns are bypassed cleanly without corrupting turn order) or rename a player's display label.

---

## 7. Scoring System

### Base Points

| Difficulty | Base Points |
| :--- | :--- |
| Easy | 10 |
| Medium | 20 |
| Hard | 30 |

### Modifiers
- **Correct without hints:** 100% of base points.
- **Correct after Hint 1:** 75% of base points.
- **Correct after Hint 2:** 50% of base points.
- **Successful steal:** Flat 50% of base points (unaffected by hints revealed on the original turn).
- **Failed answer / failed steal:** 0 points.

### Calculated Points Table
Fractional points round to the nearest whole number, with `.5` rounded upward.

| Difficulty | No Hint | Hint 1 | Hint 2 | Successful Steal |
| :--- | :--- | :--- | :--- | :--- |
| Easy | 10 | 8 | 5 | 5 |
| Medium | 20 | 15 | 10 | 10 |
| Hard | 30 | 23 | 15 | 15 |

All scoring is calculated server-side inside database transactions. Every score change creates an auditable `score_events` record. Idempotency keys / `state_version` checks prevent duplicate scoring from double taps or retries.

---

## 8. Leaderboard

The full leaderboard is accessible from the admin controller and displays:
- Player name and status (active/inactive).
- Total points and current rank.
- Correct answers and incorrect answers.
- Successful steals and failed steals.
- Points earned per round.

Display rules:
- **During gameplay (TV):** Compact top-three leaderboard.
- **End of each round (TV):** Full round leaderboard.
- **End of game (TV):** Final leaderboard and winner celebration.
- **Admin override:** The administrator can manually adjust any player's score with a required reason, recorded as an auditable `score_events` entry.

---

## 9. Word Bank

TipsyBee supports reusable word packs. Do not use AI to generate or curate words; the administrator imports lists externally.

### Supported Import Methods
1. CSV file upload.
2. Copy and paste (CSV or tab-separated text).

### Word Fields
- **Required:** `spelling`, `difficulty`, `hint_one`, `hint_two`, `definition`.
- **Optional:** `example_sentence`, `pronunciation_text`, `category`.

### Import Workflow
1. Select or create a word pack.
2. Upload a CSV or paste word data.
3. Parse and display an editable preview table.
4. Validate required fields and difficulty values.
5. Detect and flag duplicate words within the pack.
6. Allow inline editing and removal of individual entries.
7. Save the word pack.

### Game Word Snapshots
When a game is created, selected words are copied into `game_words`. Editing or deleting a reusable word pack later must never alter the words, hints, or definitions of an ongoing or completed game. No word may repeat within the same game.

---

## 10. Pronunciation & Audio Architecture

Use human-recorded dictionary MP3 audio (`api.dictionaryapi.dev` via server-cached `/api/pronunciation`) first, with smart-ranked browser `SpeechSynthesis` as an automatic fallback.

### Requirements
- **Autoplay unlock gate:** Because modern browsers block audio until a user interacts with the tab, the `/room/[code]` lobby must show a clear **"Click to Enable Audio"** button before gameplay begins.
- **Polling-driven playback:** The `turns` table stores `pronunciation_count` (starting at `1` when a turn begins). Whenever the admin taps **Replay Pronunciation**, the server increments `pronunciation_count`. When the TV polls and detects a higher `pronunciation_count`, it plays audio using a brief ~100ms lead-in buffer to avoid Bluetooth clipping.
- **Dictionary-first audio + TTS privacy trade-off:** `/api/pronunciation?turnId=...` looks up the actual `spelling` on the server and returns only the MP3 URL without leaking `spelling` to the TV. If no MP3 exists or playback fails, the TV falls back to `SpeechSynthesis` using `pronunciation_payload` (`pronunciation_text || spelling`), never rendered in the visible DOM until `is_word_revealed === true`.
- **Voice & rate controls:** Smart voice ranking prefers high-quality natural voices (`Google US English`, `Natural`, `Online`, `Enhanced`, `Samantha`, `Alex`, `Daniel`) over robotic system defaults at a default speech rate of `0.9`, while still allowing the admin to adjust rate and select any detected browser voice.
- **Fallback:** If both MP3 playback and `SpeechSynthesis` are unavailable or fail, display a subtle audio-unavailable indicator on the TV and allow the admin to read the word aloud from their phone.

---

## 11. Game History

Completed games are saved automatically without requiring player accounts. Store:
- Game date and final status.
- Player names and individual player statistics (correct, incorrect, successful steals, failed steals, round-by-round points).
- Final leaderboard and winner(s).
- Total words attempted.

Administrators can view previous games at `/history` and full breakdowns at `/results/[gameId]`. Incomplete games retain their state indefinitely if the admin disconnects and can be resumed or ended from `/history`.

---

## 12. Database Architecture

Use Neon PostgreSQL with Drizzle ORM, UUID primary keys, foreign keys, indexes, uniqueness constraints, and transactions. Never trust client-submitted scores, timers, or phase transitions.

### Core Tables

**`games`**
- `id` (UUID, PK)
- `room_code` (unique, indexed)
- `status` (`lobby`, `active`, `paused`, `completed`, `abandoned`)
- `phase` (`lobby`, `player_announcement`, `turn_ready`, `turn_active`, `turn_judged`, `steal_window`, `steal_active`, `steal_judged`, `word_revealed`, `round_results`, `tie_breaker`, `final_results`)
- `state_version` (integer, default `1`, incremented on every mutation)
- `current_round` (integer)
- `current_player_id` (FK -> `game_players.id`, nullable)
- `current_turn_id` (FK -> `turns.id`, nullable)
- `timer_started_at` (timestamp, nullable)
- `timer_ends_at` (timestamp, nullable)
- `paused_at` (timestamp, nullable)
- `remaining_time_seconds` (integer, nullable)
- `settings` (JSONB: rounds, turn_timer, steal_timer, difficulty_mode, scoring_config, tipsy_mode, speech_rate, voice_uri)
- `created_at`, `completed_at`

**`players`**
- `id` (UUID, PK)
- `display_name`
- `created_at`

**`game_players`**
- `id` (UUID, PK)
- `game_id` (FK -> `games.id`)
- `player_id` (FK -> `players.id`, nullable)
- `display_name_snapshot`
- `playing_order` (integer)
- `is_active` (boolean, default `true`)
- `total_score` (integer, default `0`)
- `drinks_assigned` (`numeric(6,1)`, default `'0.0'`)
- `created_at`

**`word_packs`**
- `id` (UUID, PK)
- `name`
- `description`
- `created_at`, `updated_at`

**`words`**
- `id` (UUID, PK)
- `word_pack_id` (FK -> `word_packs.id`)
- `spelling`
- `difficulty` (`easy`, `medium`, `hard`)
- `hint_one`
- `hint_two`
- `definition`
- `example_sentence` (nullable)
- `pronunciation_text` (nullable)
- `category` (nullable)
- `created_at`

**`game_words`** (immutable per-game snapshot)
- `id` (UUID, PK)
- `game_id` (FK -> `games.id`)
- `original_word_id` (UUID, nullable)
- `spelling`, `difficulty`, `hint_one`, `hint_two`, `definition`, `example_sentence`, `pronunciation_text`, `category`
- `status` (`available`, `used`, `skipped`)
- `used_at` (timestamp, nullable)

**`turns`**
- `id` (UUID, PK)
- `game_id` (FK -> `games.id`)
- `player_id` (FK -> `game_players.id`)
- `game_word_id` (FK -> `game_words.id`)
- `round_number` (integer)
- `turn_status` (`pending`, `active`, `completed`, `skipped`)
- `is_word_revealed` (boolean, default `false`)
- `pronunciation_count` (integer, default `0`)
- `started_at`, `ended_at`
- `answer_result` (`correct`, `incorrect`, `timeout`, `skipped`, nullable)
- `hints_used` (integer, default `0`)
- `points_awarded` (integer, default `0`)

**`steal_attempts`** (reuses `original_turn_id`'s word)
- `id` (UUID, PK)
- `game_id` (FK -> `games.id`)
- `original_turn_id` (FK -> `turns.id`)
- `volunteer_player_id` (FK -> `game_players.id`, nullable)
- `status` (`window_open`, `active`, `completed`, `no_volunteer`)
- `timer_started_at` (timestamp, nullable)
- `timer_ends_at` (timestamp, nullable)
- `result` (`correct`, `incorrect`, `timeout`, nullable)
- `points_awarded` (integer, default `0`)
- `drink_assigned_to_player_id` (FK -> `game_players.id`, nullable)
- `drink_assignment_skipped` (boolean, default `false`)
- `created_at`

**`score_events`**
- `id` (UUID, PK)
- `game_id` (FK -> `games.id`)
- `player_id` (FK -> `game_players.id`)
- `turn_id` (FK -> `turns.id`, nullable)
- `event_type` (`turn_correct`, `steal_correct`, `manual_adjustment`, `undo_reversal`)
- `points` (integer, signed)
- `reason` (text, nullable)
- `created_at`

**`drink_events`**
- `id` (UUID, PK)
- `game_id` (FK -> `games.id`)
- `player_id` (FK -> `game_players.id`)
- `turn_id` (FK -> `turns.id`, nullable)
- `steal_attempt_id` (FK -> `steal_attempts.id`, nullable)
- `event_type` (`turn_miss`, `steal_failed`, `steal_assigned`, `undo_reversal`)
- `drinks` (`numeric(6,1)`, signed half-units)
- `reason` (text, nullable)
- `created_at`

**`game_events`**
- `id` (UUID, PK)
- `game_id` (FK -> `games.id`)
- `event_type`
- `event_data` (JSONB)
- `created_at`

**`admin_sessions`**
- `id` (UUID, PK)
- `game_id` (FK -> `games.id`)
- `pairing_token_hash` (nullable, cleared once claimed)
- `session_token_hash` (nullable until claimed)
- `claimed_at` (timestamp, nullable)
- `expires_at` (timestamp)
- `created_at`, `revoked_at`

---

## 13. Security and Permissions

- **Host Passcode (`HOST_PIN`):** Protect global management routes (`/setup`, `/history`, and Word Bank mutations) with a lightweight server-verified `HOST_PIN` environment variable stored in an HTTP-only cookie so casual visitors to the Vercel URL cannot alter word packs or inspect game history.
- **Game Admin Sessions:** Only an authenticated per-game admin session cookie can submit mutations for `/admin/[code]`.
- **Token Security:** Pairing tokens and session tokens must be cryptographically random and stored only as hashes in `admin_sessions`. Pairing tokens are single-use and expire quickly (e.g., 15 minutes).
- **Public Room Isolation:** `/room/[code]` and its polling API return only approved public display data and never expose admin tokens, unrevealed hints, or upcoming words.
- **Server Validation:** Validate every request payload with Zod, enforce `state_version` / idempotency checks, wrap scoring and phase transitions in database transactions, and keep Neon credentials strictly server-side.

---

## 14. Application Routes

| Route | Purpose |
| :--- | :--- |
| `/` | Welcome page |
| `/setup` | Create and configure a game (`HOST_PIN` gated) |
| `/room/[code]` | Public TV display |
| `/admin/[code]` | Private admin controller (Game Control) |
| `/admin/[code]/leaderboard` | Full leaderboard & score adjustments |
| `/admin/[code]/words` | Word bank management (`HOST_PIN` or admin session gated) |
| `/admin/[code]/settings` | Live game settings |
| `/results/[gameId]` | Final game results |
| `/history` | Previous and resumable games (`HOST_PIN` gated) |

---

## 15. Admin Controller Requirements

### Game Control
- Current player and phase indicator.
- Full word spelling, difficulty, definition, and example sentence (visible **only** on admin phone).
- **Replay Pronunciation** button (increments `pronunciation_count`).
- **Start Timer / Pause / Resume** controls.
- **Hint 1** and **Hint 2** reveal buttons.
- Large, one-hand-friendly **Correct** and **Incorrect** buttons.
- **Reveal Word** button (explicitly triggers word display on the TV).
- **Steal Management:** **Open Steal** / **No Steal** hold controls on miss, untimed **No One Took It** abort, Volunteer selector, **Start Steal Timer**, Steal **Correct / Incorrect**, and **Assign Drink** / **Skip Drink** target selector.
- **Next Turn / Next Round** progression button.
- **Skip Word** (draws replacement word for current player).
- **Undo Last Action** (reverses most recent judgment/skip before advancing, including Tipsy Mode drink reversals).

### Leaderboard
- All players, scores, drink totals (when Tipsy Mode enabled), rankings, correct/incorrect counts, steal stats, round breakdown, and auditable manual score adjustments.

### Word Bank
- Create/manage reusable packs, CSV upload, paste import, preview, validation, duplicate detection, inline edit, and delete.

### Game Settings
- View/edit timer durations, Tipsy Mode configuration, adjust total round count mid-game (minimum `Math.max(5, currentRound)`, validated against remaining unused `game_words`), speech rate, voice selection, mark players inactive/active, pause/resume game, and end game early.

---

## 16. Game Display States (TV)

Driven directly by `games.phase` and `turns.is_word_revealed`:
1. **Welcome / Lobby** (with one-time "Enable Audio" button).
2. **Player Announcement.**
3. **Turn Ready** (difficulty/category/concealed long-dash indicator `—`, definition, server-masked example sentence shown, spelling hidden, audio plays).
4. **Active Countdown** (timer running, spelling hidden).
5. **Hint Revealed** (Hint 1 / Hint 2 displayed, spelling hidden).
6. **Turn Judged** (Correct celebration or Miss + Tipsy Mode drink callout; spelling still hidden until Reveal).
7. **Steal Opportunity** (Untimed pulsing red/coral **"STEAL OPEN!"** alert, definition + masked example shown, spelling hidden).
8. **Steal Attempt** (selected stealer + steal timer, spelling hidden).
9. **Answer Reveal** (triggered only when admin clicks **Reveal Word**; displays bold oversized spelling, definition, and unmasked example sentence).
10. **Round Results** (full round leaderboard).
11. **Tie-Breaker** (sudden-death indicator if tied after final round).
12. **Final Results** (podium, **"Most Tipsy"** callout when enabled, and winner celebration).

---

## 17. Error Handling and Reliability

Handle gracefully:
- Admin phone disconnecting or locking screen (state recovers automatically on reopen).
- TV browser refreshing (restores exact phase, timer, and reveal state; prompts to re-enable audio if needed).
- Temporary network drops (polling retries cleanly without resetting state).
- Duplicate button taps (blocked by `state_version` / idempotency checks).
- Timer expiring while disconnected (server timestamps resolve expiry authoritatively).
- Invalid CSV/paste imports and missing TTS voices.
- Expired admin sessions (clear re-auth prompt via `HOST_PIN` recovery).
- Abandoned games (preserved in `/history` to resume or close).

Never silently reset an ongoing game.

---

## 18. Project Structure

```text
tipsybee/
├── app/
│   ├── page.tsx
│   ├── setup/
│   ├── room/[code]/
│   ├── admin/[code]/
│   ├── results/[gameId]/
│   ├── history/
│   └── api/
├── components/
│   ├── branding/
│   ├── tv-display/
│   ├── admin/
│   ├── word-bank/
│   └── ui/
├── lib/
│   ├── db/
│   ├── game-engine/
│   ├── scoring/
│   ├── timer/
│   ├── pronunciation/
│   ├── imports/
│   ├── security/
│   └── validation/
├── hooks/
├── types/
├── drizzle/
├── public/
└── docs/
```

Keep the game engine, scoring logic, and database data-access layer strictly separate from UI components and API route handlers.

---

## 19. Development Phases

### Phase 1: Foundation and Design System
- Initialise Next.js, TypeScript, Tailwind CSS, shadcn/ui, Lucide icons.
- Set up Neon PostgreSQL, Drizzle ORM, Drizzle Kit, and `.env.example` (including `HOST_PIN`).
- Build the TipsyBee design system, welcome page, and base layouts.  
**Deliverable:** Working foundation with visual identity and verified Neon connection.

### Phase 2: Database and Game Engine
- Implement updated schema and migrations (`phase`, `state_version`, `is_word_revealed`, `pronunciation_count`, steal timers, pairing tokens).
- Implement word-pack management, game creation with pool-size validation, and immutable `game_words` snapshots.
- Implement server-side state machine: turns, round-matched difficulty, hidden-word reveal gate, hints, steals reusing the same word, skip word, bounded undo, pause/resume, tie-breakers, scoring, and history.  
**Deliverable:** Tested, server-authoritative game engine with persistent Neon state.

### Phase 3: Public TV Display
- Build lobby with "Enable Audio" unlock gate.
- Build all 12 display states ensuring the word spelling never renders in the DOM until `is_word_revealed` is true.
- Implement `pronunciation_count`-driven `SpeechSynthesis`, server-synced countdowns, hints, steal states, and leaderboards.  
**Deliverable:** Complete public TV display.

### Phase 4: Private Admin Controller
- Build `HOST_PIN` gate and single-use QR pairing handoff.
- Build mobile navigation, live overview bar, Game Control (with **Reveal Word**, **Replay Pronunciation**, **Skip**, **Undo**, and Steal controls), Leaderboard, Word Bank, and Game Settings.  
**Deliverable:** Complete mobile admin controller.

### Phase 5: Synchronisation and Reliability
- Implement `state_version` polling with tab-visibility pausing.
- Verify server-authoritative timers, reconnect recovery, duplicate-action protection, and simultaneous TV + phone play.  
**Deliverable:** Synchronised, resilient TV and phone experience.

### Phase 6: Testing and Polish
- End-to-end tests: full 10-round game, hidden-word/reveal flow, same-word steals with hints, skip/undo edge cases, tie-breaker, CSV/paste imports, admin security, mobile ergonomics, TV readability, and browser TTS.  
**Deliverable:** Release-ready v1.0 of TipsyBee.

---

## 20. Antigravity Development Instructions

These instructions are mandatory:
1. Treat this document as the primary source of truth.
2. Do not replace Neon with Supabase.
3. Do not introduce unnecessary third-party services.
4. Do not generate words using AI.
5. Do not add player registration or accounts.
6. Do not change the agreed scoring rules.
7. Never render the word spelling on the public TV before `is_word_revealed` is `true`.
8. Do not invent new game mechanics without documenting the change.
9. Keep the public TV interface and private admin controller separate.
10. Use TypeScript throughout and keep server-side logic decoupled from UI.
11. Never put database credentials or admin secrets in client-side code.
12. Implement and test server-side game logic before wiring UI controls.
13. Do not create decorative buttons that do nothing.
14. Do not mark a phase complete until its functionality has been tested.
15. Keep documentation updated (`TIPSYBEE_PID.md`, `README.md`, `PROJECT_STATUS.md`, `.env.example`, `docs/architecture.md`, `docs/database.md`, `docs/game-rules.md`, `docs/testing.md`).

### Working Method
Work phase by phase. Before starting each phase, read the PID, inspect existing code, identify dependencies, and state a brief implementation plan. After completing each phase, run tests, fix errors, update `PROJECT_STATUS.md`, and document any deviations. Do not regenerate the entire application when only a specific feature needs updating.