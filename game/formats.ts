export const FORMATS = {
  quick: { id: "quick", label: "Quick", detail: "2 overs · 3 wickets", overs: 2, wickets: 3, innings: 1 },
  t5: { id: "t5", label: "T5", detail: "5 overs · 3 wickets", overs: 5, wickets: 3, innings: 1 },
  t10: { id: "t10", label: "T10", detail: "10 overs · 5 wickets", overs: 10, wickets: 5, innings: 1 },
  test: { id: "test", label: "Test", detail: "2 innings · 10 overs", overs: 10, wickets: 5, innings: 2 },
} as const;

export type FormatId = keyof typeof FORMATS;

export function isFormatId(value: string | null): value is FormatId {
  return value !== null && value in FORMATS;
}
