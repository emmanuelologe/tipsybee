# TipsyBee Game Rules & Engine Contract

Authoritative specification implemented in `lib/game-engine/`, `lib/scoring/`, `lib/timer/`, `lib/imports/`, and `lib/security/` per [TIPSYBEE_PID.md](../TIPSYBEE_PID.md).

## 12-Phase State Machine

1. `lobby` — Room created, players registered, `game_words` snapshotted, single-use pairing token issued.
2. `player_announcement` — Current player announced for the active round.
3. `turn_ready` — Word drawn (`is_word_revealed = false`, `pronunciation_count = 1`), timer not yet started.
4. `turn_active` — Server timer running (`timer_started_at` / `timer_ends_at`).
5. `turn_judged` — Scheduled turn judged `correct`; word spelling remains hidden until explicit `revealWord`.
6. `steal_window` — Scheduled turn missed (`incorrect` / `timeout`); 10s volunteer countdown opens (original player excluded).
7. `steal_active` — Selected volunteer attempts the **exact same word** with `steal_timer` (default 20s) and any already-revealed hints preserved.
8. `steal_judged` — Steal resolved or skipped (`no_volunteer`); word spelling still remains hidden until explicit `revealWord`.
9. `word_revealed` — Explicit `revealWord` action sets `turns.is_word_revealed = true`; only now may `advanceAfterTurn` run.
10. `round_results` — All eligible active players have completed the round.
11. `tie_breaker` — First-place tie detected after the final scheduled round; host chooses `shared_winner` or `sudden_death`.
12. `final_results` — Game completed (`status = "completed"`) or ended early (`completed` / `abandoned`).

## Scoring Matrix

Fractional values round to the nearest whole number with `.5` rounded upward (`roundHalfUpRatio`):

| Difficulty | No Hint (100%) | Hint 1 (75%) | Hint 2 (50%) | Successful Steal (Flat 50%) |
| :--- | :---: | :---: | :---: | :---: |
| Easy (`10`) | `10` | `8` | `5` | `5` |
| Medium (`20`) | `20` | `15` | `10` | `10` |
| Hard (`30`) | `30` | `23` | `15` | `15` |

- Every score mutation writes an auditable `score_events` row (`turn_correct`, `steal_correct`, `manual_adjustment`, or `undo_reversal`).
- Steals always award a flat 50% of base points regardless of whether Hint 1 or Hint 2 was revealed on the original turn.

## Word Selection, Skips & Bounded Undo

- **Pool validation:** Game creation blocks unless `availableWords >= players.length * rounds`, and surfaces a low-buffer warning when fewer than 5 extra words remain for skips.
- **Round-matched `Mixed` difficulty:** Rounds 1–3 target `easy`, Rounds 4–7 target `medium`, Rounds 8–10 target `hard`, and tie-breakers target `hard`. All players in the same round share the same difficulty tier when available, falling back cleanly if a tier is exhausted.
- **Skip Word:** Available during `turn_ready` or `turn_active`; marks current `game_words` and `turns` as `skipped` and draws a same-difficulty replacement word for the same player.
- **Bounded Undo:** Allowed only to reverse the latest judgment (`turn_judged`, `steal_window`, `steal_judged`) or `skipWord` (`turn_ready` before hints) prior to `revealWord` or advancing turns. Scored reversals append a negative `undo_reversal` row to `score_events` without deleting history.

## Concurrency & Public Payload Privacy

- Every mutation runs in a PostgreSQL transaction locking `games` `FOR UPDATE`, verifies `expectedStateVersion === games.state_version`, and increments `state_version` (`STATE_VERSION_CONFLICT` on mismatch).
- `serializePublicGameState` sets `spelling: null` and `exampleSentence: null` whenever `isWordRevealed === false`, strips unrevealed hints, omits upcoming words and admin sessions, and passes `pronunciationPayload` separately for browser `SpeechSynthesis`.
