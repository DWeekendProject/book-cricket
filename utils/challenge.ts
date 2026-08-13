import { getBook, type BookId } from "../data/books";
import { isFormatId, type FormatId } from "../game/formats";

export type Challenge = { target: number; format: FormatId; book: BookId };

export function parseChallenge(input: string | URLSearchParams): Challenge | null {
  const params = typeof input === "string" ? new URLSearchParams(input.startsWith("?") ? input.slice(1) : input) : input;
  const rawTarget = params.get("challenge");
  const format = params.get("format");
  const book = getBook(params.get("book"));
  if (!rawTarget || !/^\d{1,4}$/.test(rawTarget) || !isFormatId(format) || !book) return null;
  const target = Number(rawTarget);
  if (!Number.isSafeInteger(target) || target < 0) return null;
  return { target, format, book: book.id };
}

export function challengeUrl(base: string, challenge: Challenge): string {
  const url = new URL(base);
  url.search = new URLSearchParams({
    challenge: String(challenge.target),
    format: challenge.format,
    book: challenge.book,
  }).toString();
  return url.toString();
}
