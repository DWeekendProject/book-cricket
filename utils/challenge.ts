import { getBook, type BookId } from "../data/books";
import { isFormatId, type FormatId } from "../game/formats";

export const CHALLENGE_LIFETIME_MS = 60 * 60 * 1000;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type Challenge = { target: number; format: FormatId; book: BookId; code: string; expires: number };

export function createChallengeCode(random?: () => number): string {
  if (random) return Array.from({ length: 8 }, () => CODE_ALPHABET[Math.min(CODE_ALPHABET.length - 1, Math.floor(random() * CODE_ALPHABET.length))]).join("");
  if (globalThis.crypto?.getRandomValues) {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(8));
    return Array.from(bytes, (value) => CODE_ALPHABET[value % CODE_ALPHABET.length]).join("");
  }
  return createChallengeCode(Math.random);
}

export function makeChallenge(target: number, format: FormatId, book: BookId, now = Date.now(), random?: () => number): Challenge {
  return { target, format, book, code: createChallengeCode(random), expires: Math.floor((now + CHALLENGE_LIFETIME_MS) / 1000) };
}

export function parseChallenge(input: string | URLSearchParams, now = Date.now()): Challenge | null {
  const params = typeof input === "string" ? new URLSearchParams(input.startsWith("?") ? input.slice(1) : input) : input;
  const rawTarget = params.get("challenge");
  const format = params.get("format");
  const book = getBook(params.get("book"));
  const code = params.get("code");
  const rawExpires = params.get("expires");
  if (!rawTarget || !/^\d{1,4}$/.test(rawTarget) || !isFormatId(format) || !book || !code || !/^[A-HJ-NP-Z2-9]{8}$/.test(code) || !rawExpires || !/^\d{10}$/.test(rawExpires)) return null;
  const target = Number(rawTarget);
  const expires = Number(rawExpires);
  if (!Number.isSafeInteger(target) || target < 0 || !Number.isSafeInteger(expires) || expires * 1000 <= now) return null;
  return { target, format, book: book.id, code, expires };
}

export function challengeUrl(base: string, challenge: Challenge): string {
  const url = new URL(base);
  url.search = new URLSearchParams({
    challenge: String(challenge.target),
    format: challenge.format,
    book: challenge.book,
    code: challenge.code,
    expires: String(challenge.expires),
  }).toString();
  return url.toString();
}
