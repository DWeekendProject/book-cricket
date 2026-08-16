export const FORMATS = {
  quick: { id: "quick", label: "Quick", detail: "2 overs · 3 wickets", overs: 2, wickets: 3, innings: 1 },
  medium: { id: "medium", label: "Medium", detail: "5 overs · 6 wickets", overs: 5, wickets: 6, innings: 1 },
  long: { id: "long", label: "Long", detail: "10 overs · 10 wickets", overs: 10, wickets: 10, innings: 1 },
} as const;

export type FormatId = keyof typeof FORMATS;

export function isFormatId(value: string | null): value is FormatId {
  return value !== null && value in FORMATS;
}
