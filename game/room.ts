/**
 * The contract between the two desks and the room that sits between them.
 *
 * Both the browser and the Durable Object import this file, so a change to a
 * message shape breaks the build on both sides at once rather than at runtime
 * on somebody's phone.
 */

import type { BookId } from "../data/books";
import type { FormatId } from "./formats";
import type { BallResult } from "./scoring";

export const ROOM_CODE_LENGTH = 6;
/** No O/0, no I/1 — these codes get read aloud across a classroom. */
const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;

/** An abandoned room is worth nothing an hour later. */
export const ROOM_LIFETIME_MS = 60 * 60 * 1000;

export function createRoomCode(random: () => number = Math.random): string {
  const bytes = globalThis.crypto?.getRandomValues?.(new Uint8Array(ROOM_CODE_LENGTH));
  return Array.from({ length: ROOM_CODE_LENGTH }, (_, index) =>
    ROOM_ALPHABET[(bytes ? bytes[index] : Math.floor(random() * ROOM_ALPHABET.length)) % ROOM_ALPHABET.length],
  ).join("");
}

export function isRoomCode(value: string | null | undefined): value is string {
  return typeof value === "string" && ROOM_CODE_PATTERN.test(value);
}

/** What one player looks like to the other. Deliberately not the whole
 *  GameState — the opponent never needs your ball-by-ball breakdown, and
 *  sending less keeps the hibernating socket cheap. */
export type RoomPlayer = {
  id: string;
  name: string;
  /** Dealt by the room on arrival, never chosen. */
  book: BookId | null;
  runs: number;
  wickets: number;
  balls: number;
  /** Their last ball, so the other desk can animate it as it happens. */
  lastFlip: { page: number; facingPage: number; result: BallResult } | null;
  /** Innings over: all out, or out of overs. */
  done: boolean;
  connected: boolean;
};

export type RoomStatus = "waiting" | "playing" | "complete";

export type RoomState = {
  code: string;
  format: FormatId;
  status: RoomStatus;
  players: RoomPlayer[];
  /** Player id, or "tie". Only set once status is "complete". */
  winner: string | null;
};

/* -------------------------------------------------------------------------- */

export type ClientMessage =
  | { type: "hello"; playerId: string; name: string }
  | { type: "flip" }
  | { type: "rename"; name: string };

export type ServerMessage =
  | { type: "state"; state: RoomState }
  /** Sent alongside state so the flipping desk can animate before revealing. */
  | { type: "ball"; playerId: string; page: number; facingPage: number; result: BallResult }
  | { type: "full" }
  | { type: "error"; message: string };

/** Both innings finished. Higher score wins; a tie is a tie, which in a
 *  classroom meant you played again immediately. */
export function decideWinner(players: RoomPlayer[]): string | null {
  if (players.length < 2 || !players.every((player) => player.done)) return null;
  const [a, b] = players;
  if (a.runs === b.runs) return "tie";
  return a.runs > b.runs ? a.id : b.id;
}
