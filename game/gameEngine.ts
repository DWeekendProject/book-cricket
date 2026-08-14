import { FORMATS, type FormatId } from "./formats";
import { SCORING_PAGE_DIGITS, scoreForDigit, type BallResult } from "./scoring";

export type InningsScore = { runs: number; wickets: number; balls: number; wicketRuns: number[][] };
export type GameState = {
  formatId: FormatId;
  inningsIndex: number;
  innings: InningsScore[];
  complete: boolean;
};

const blankInnings = (): InningsScore => ({ runs: 0, wickets: 0, balls: 0, wicketRuns: [[]] });

export function createGame(formatId: FormatId): GameState {
  return { formatId, inningsIndex: 0, innings: [blankInnings()], complete: false };
}

export function playBall(state: GameState, result: BallResult): GameState {
  if (state.complete) return state;
  const format = FORMATS[state.formatId];
  const innings = state.innings.map((score) => ({ ...score, wicketRuns: score.wicketRuns.map((runs) => [...runs]) }));
  const current = innings[state.inningsIndex];
  current.balls += 1;
  if (result === "wicket") {
    current.wickets += 1;
    if (current.wickets < format.wickets) current.wicketRuns.push([]);
  } else {
    current.runs += result;
    current.wicketRuns[current.wicketRuns.length - 1].push(result);
  }

  const inningsEnded = current.balls >= format.overs * 6 || current.wickets >= format.wickets;
  if (!inningsEnded) return { ...state, innings };
  if (state.inningsIndex + 1 < format.innings) {
    innings.push(blankInnings());
    return { ...state, inningsIndex: state.inningsIndex + 1, innings };
  }
  return { ...state, innings, complete: true };
}

export function totalRuns(state: GameState): number {
  return state.innings.reduce((total, innings) => total + innings.runs, 0);
}

export function oversLabel(balls: number): string {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

export function simulateTarget(formatId: FormatId, random: () => number = Math.random): number {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    let game = createGame(formatId);
    while (!game.complete) {
      const index = Math.min(SCORING_PAGE_DIGITS.length - 1, Math.floor(random() * SCORING_PAGE_DIGITS.length));
      game = playBall(game, scoreForDigit(SCORING_PAGE_DIGITS[index]));
    }
    const target = totalRuns(game);
    if (target >= 6) return target;
  }
  return 6;
}

export function verdictForScores(runs: number, target: number): string {
  if (runs > target && (runs >= target * 2 || runs - target >= 20)) return "YOU DECIMATED THEM";
  if (runs > target) return "YOU WON";
  if (runs === target) return "DEAD EVEN";
  if (target - runs <= 6) return "SO CLOSE";
  return "YOU GOT SCHOOLED";
}
