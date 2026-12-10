# TipsyBee Database Architecture

TipsyBee uses **Neon PostgreSQL** with **Drizzle ORM** (`drizzle-orm/neon-serverless`) and **Drizzle Kit**. Neon replaces Supabase completely.

## Connection & Transaction Architecture

- **Driver:** `@neondatabase/serverless` `Pool` (with `ws` WebSocket polyfill on Node 20) wired in [lib/db/index.ts](../lib/db/index.ts).
- **Why `Pool` over `neon-http`:** Interactive `db.transaction(async (tx) => ...)` blocks with PostgreSQL `SELECT ... FOR UPDATE` row locks require a persistent session over WebSockets rather than stateless single-query HTTP requests.
- **Build Safety:** `getPool()` and `getDb()` initialize lazily so `next build` succeeds even if `DATABASE_URL` is absent in CI build steps.
- **Migrations:** Configured in [drizzle.config.ts](../drizzle.config.ts) (loading `.env.local` then `.env` via `dotenv`) targeting `./lib/db/schema.ts` and outputting SQL migrations to `./drizzle`.

## Drizzle Commands

| Command | Purpose |
| :--- | :--- |
| `npm run db:check` | Verify Neon connectivity (`SELECT 1`) via [scripts/check-db.ts](../scripts/check-db.ts) |
| `npm run db:generate` | Generate SQL migration files from `lib/db/schema.ts` |
| `npm run db:migrate` | Apply generated migrations to Neon PostgreSQL |
| `npm run db:push` | Push schema directly during rapid prototyping |
| `npm run db:studio` | Launch Drizzle Studio |

## PostgreSQL Enums

- `game_status`: `lobby`, `active`, `paused`, `completed`, `abandoned`
- `game_phase`: `lobby`, `player_announcement`, `turn_ready`, `turn_active`, `turn_judged`, `steal_window`, `steal_active`, `steal_judged`, `word_revealed`, `round_results`, `tie_breaker`, `final_results`
- `difficulty`: `easy`, `medium`, `hard`
- `game_word_status`: `available`, `used`, `skipped`
- `turn_status`: `pending`, `active`, `completed`, `skipped`
- `answer_result`: `correct`, `incorrect`, `timeout`, `skipped`
- `steal_status`: `window_open`, `active`, `completed`, `no_volunteer`
- `steal_result`: `correct`, `incorrect`, `timeout`
- `score_event_type`: `turn_correct`, `steal_correct`, `manual_adjustment`, `undo_reversal`
- `drink_event_type`: `turn_miss`, `steal_failed`, `steal_assigned`, `undo_reversal`

## Core Tables (12)

1. **`games`** — Authoritative game record (`id` UUID PK, unique `room_code`, `status`, `phase`, `state_version`, `current_round`, nullable `current_player_id`, nullable `current_turn_id`, server timer timestamps `timer_started_at` / `timer_ends_at` / `paused_at` / `remaining_time_seconds`, `settings` JSONB including `tipsy_mode`, `created_at`, `completed_at`).
2. **`players`** — Lightweight player display records (`id` UUID PK, `display_name`, `created_at`) with no accounts or registration.
3. **`game_players`** — Ordered per-game roster (`id` UUID PK, `game_id` FK, `player_id` FK, `display_name_snapshot`, `playing_order` unique per game, `is_active`, `total_score`, `drinks_assigned` `numeric(6,1)` for exact half-unit tracking, `created_at`).
4. **`word_packs`** — Reusable word pack metadata (`id` UUID PK, `name`, `description`, `created_at`, `updated_at`).
5. **`words`** — Words belonging to a reusable pack (`id` UUID PK, `word_pack_id` FK, unique `(word_pack_id, spelling)`, `difficulty`, `hint_one`, `hint_two`, `definition`, `example_sentence`, `pronunciation_text`, `category`, `created_at`).
6. **`game_words`** — Immutable per-game snapshot copied from a pack when a game is created (`id` UUID PK, `game_id` FK, nullable `original_word_id` with no FK constraint so pack edits/deletions never mutate games, unique `(game_id, spelling)`, `status`, `used_at`).
7. **`turns`** — Per-turn lifecycle (`id` UUID PK, `game_id` FK, `player_id` FK, `game_word_id` FK unique per game, `round_number`, `turn_status`, `is_word_revealed` defaulting `false`, `pronunciation_count` defaulting `0`, `started_at`, `ended_at`, `answer_result`, `hints_used`, `points_awarded`).
8. **`steal_attempts`** — Same-word steal tracking (`id` UUID PK, `game_id` FK, unique `original_turn_id` FK reusing the original turn's word, `volunteer_player_id` FK, `status`, `timer_started_at`, `timer_ends_at`, `result`, `points_awarded`, `drink_assigned_to_player_id` FK, `drink_assignment_skipped`, `created_at`).
9. **`score_events`** — Append-only audit log of all score mutations (`id` UUID PK, `game_id` FK, `player_id` FK, nullable `turn_id` FK, `event_type`, signed `points`, `reason`, `created_at`).
10. **`drink_events`** — Append-only audit log of Tipsy Mode half-unit drink assignments and undo reversals (`id` UUID PK, `game_id` FK, `player_id` FK, nullable `turn_id` FK, nullable `steal_attempt_id` FK, `event_type`, signed `drinks` `numeric(6,1)`, `reason`, `created_at`).
11. **`game_events`** — Audit log of phase transitions, skips, pauses, and undo metadata (`id` UUID PK, `game_id` FK, `event_type`, `event_data` JSONB, `created_at`).
12. **`admin_sessions`** — Cryptographically hashed single-use pairing and durable admin session tokens (`id` UUID PK, `game_id` FK, unique `pairing_token_hash` cleared once claimed, unique `session_token_hash`, `claimed_at`, `expires_at`, `created_at`, `revoked_at`).
