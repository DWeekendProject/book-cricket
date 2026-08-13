export const SCORE_BY_DIGIT = ["wicket", 1, 2, 3, 4, 5, 6, 1, 2, 3] as const;
export type BallResult = (typeof SCORE_BY_DIGIT)[number];

export function scoreForDigit(digit: number): BallResult {
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) {
    throw new RangeError("Digit must be an integer from 0 to 9");
  }
  return SCORE_BY_DIGIT[digit];
}

export function validPagesForDigit(pageCount: number, digit: number): number[] {
  if (!Number.isInteger(pageCount) || pageCount < 1) return [];
  return Array.from({ length: pageCount }, (_, index) => index + 1).filter(
    (page) => page % 10 === digit,
  );
}

export function flipPage(pageCount: number, random: () => number = Math.random) {
  const digit = Math.min(9, Math.floor(random() * 10));
  const candidates = validPagesForDigit(pageCount, digit);
  if (candidates.length === 0) {
    throw new RangeError(`Book needs a valid page ending in ${digit}`);
  }
  const candidateIndex = Math.min(candidates.length - 1, Math.floor(random() * candidates.length));
  const page = candidates[candidateIndex];
  return { page, digit, result: scoreForDigit(digit) };
}
