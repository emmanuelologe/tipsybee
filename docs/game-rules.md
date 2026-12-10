# TipsyBee Game Rules & Engine Contract

Authoritative specification implemented in `lib/game-engine/`, `lib/scoring/`, `lib/tipsy/`, `lib/timer/`, `lib/imports/`, and `lib/security/` per [TIPSYBEE_PID.md](../TIPSYBEE_PID.md).

## 12-Phase State Machine

1. `lobby` — Room created, players registered, `game_words` snapshotted, single-use pairing token issued.
2. `player_announcement` — Current player announced for the active round.
3. `turn_ready` — Word drawn (`is_word_revealed = false`, `pronunciation_count = 1`), timer not yet started.
4. `turn_active` — Server timer running (`timer_started_at` / `timer_ends_at`).
5. `turn_judged` — Scheduled turn judged (`correct`, `incorrect`, or `timeout`). Misses assign Tipsy Mode drinks and hold here with no auto-advance until the host selects **Open Steal** or **No Steal**; word spelling remains hidden until explicit `revealWord`.
6. `steal_window` — Untimed, host-triggered pulsing red steal alert (`timer_ends_at = null`, original player excluded). Remains open until the host selects a volunteer or taps **No One Took It**.
7. `steal_active` — Selected volunteer attempts the **exact same word** with `steal_timer` (default 20s) and any already-revealed hints preserved.
8. `steal_judged` — Steal resolved (`correct`, `incorrect`, `timeout`) or skipped (`no_volunteer`). Failed steals assign a drink to the volunteer; successful steals in Tipsy Mode let the host assign a drink to any active player (or skip). Word spelling still remains hidden until explicit `revealWord`.
9. `word_revealed` — Explicit `revealWord` action sets `turns.is_word_revealed = true`, unmasking `exampleSentence` and displaying the spelling on TV; only now may `advanceAfterTurn` run.
10. `round_results` — All eligible active players have completed the round.
11. `tie_breaker` — First-place tie detected after the final scheduled round; host chooses `shared_winner` or `sudden_death`.
12. `final_results` — Game completed (`status = "completed"`) or ended early (`completed` / `abandoned`), with **"Most Tipsy"** highlight when Tipsy Mode is enabled and drinks > 0.

## Scoring Matrix

Fractional values round to the nearest whole number with `.5` rounded upward (`roundHalfUpRatio`):

| Difficulty | No Hint (100%) | Hint 1 (75%) | Hint 2 (50%) | Successful Steal (Flat 50%) |
| :--- | :---: | :---: | :---: | :---: |
| Easy (`10`) | `10` | `8` | `5` | `5` |
| Medium (`20`) | `20` | `15` | `10` | `10` |
| Hard (`30`) | `30` | `23` | `15` | `15` |

- Every score mutation writes an auditable `score_events` record (`turn_correct`, `steal_correct`, `manual_adjustment`, or `undo_reversal`).
- Steals always award a flat 50% of base points regardless of whether Hint 1 or Hint 2 was revealed on the original turn.

## Tipsy Mode & Half-Unit Tracking

- **Unit Modes:** `shots` (default), `sips`, or `off`. Penalties support `0.5` increments stored cleanly in PostgreSQL `numeric(6,1)` (`game_players.drinks_assigned` and `drink_events`) and formatted as `½ Shot`, `1 Shot`, `1½ Shots`, `2 Shots`.
- **Default Penalties:**
  - Easy Miss: `2`
  - Medium Miss: `1`
  - Hard Miss: `0.5` (`½`)
  - Failed Steal: `1`
  - Successful Steal Assign (any active player): `1`
- **Audit & Undo:** Every drink assignment writes a `drink_events` row (`turn_miss`, `steal_failed`, `steal_assigned`), and `undoLastAction` automatically reverses both points and drink assignments via negative `undo_reversal` events.

## Word Selection, Skips & Bounded Undo

- **Pool validation:** Game creation blocks unless `availableWords >= players.length * rounds` (minimum 5 rounds), and surfaces a low-buffer warning when fewer than 5 extra words remain for skips.
- **Round-matched `Mixed` difficulty:** Rounds 1–3 target `easy`, Rounds 4–7 target `medium`, Rounds 8–10 target `hard`, and tie-breakers target `hard`. All players in the same round share the same difficulty tier when available, falling back cleanly if a tier is exhausted.
- **Skip Word:** Available during `turn_ready` or `turn_active`; marks current `game_words` and `turns` as `skipped` and draws a same-difficulty replacement word for the same player.
- **Bounded Undo:** Allowed only to reverse the latest judgment (`turn_judged`, `steal_window`, `steal_judged`) or `skipWord` (`turn_ready` before hints) prior to `revealWord` or advancing turns. Reversals append negative `undo_reversal` rows to `score_events` and `drink_events` without deleting history.

## Concurrency & Public Payload Privacy

- Every mutation runs in a PostgreSQL transaction locking `games` `FOR UPDATE`, verifies `expectedStateVersion === games.state_version`, and increments `state_version` (`STATE_VERSION_CONFLICT` on mismatch).
- `serializePublicGameState` sets `spelling: null`, returns `definition`, and **strictly server-masks** every case-insensitive occurrence and common inflection of `spelling` inside `exampleSentence` with `______` whenever `isWordRevealed === false`. Unrevealed hints, upcoming words, and admin sessions are omitted, while `pronunciationPayload` is passed separately for TV audio playback.
