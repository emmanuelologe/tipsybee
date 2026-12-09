export type GameEngineErrorCode =
  | "GAME_NOT_FOUND"
  | "STATE_VERSION_CONFLICT"
  | "INVALID_PHASE"
  | "GAME_PAUSED"
  | "GAME_NOT_PAUSED"
  | "INSUFFICIENT_WORD_POOL"
  | "WORD_POOL_EXHAUSTED"
  | "PLAYER_NOT_FOUND"
  | "INVALID_STEAL_VOLUNTEER"
  | "UNDO_NOT_ALLOWED"
  | "NO_ACTIVE_TURN"
  | "INVALID_HINT_SEQUENCE"
  | "INVALID_OPERATION"
  | "WORD_PACK_NOT_FOUND";

export class GameEngineError extends Error {
  readonly code: GameEngineErrorCode;
  readonly httpStatus: number;

  constructor(
    code: GameEngineErrorCode,
    message: string,
    httpStatus = 400,
  ) {
    super(message);
    this.name = "GameEngineError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}
