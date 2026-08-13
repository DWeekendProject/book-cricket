export type GameEvent =
  | "site_opened" | "format_selected" | "book_selected" | "game_started"
  | "ball_played" | "wicket" | "game_completed" | "replay_started"
  | "challenge_shared" | "challenge_opened" | "challenge_completed";

export function track(event: GameEvent, data: Record<string, unknown> = {}) {
  if (process.env.NODE_ENV === "development") console.debug(`[book-cricket] ${event}`, data);
}
