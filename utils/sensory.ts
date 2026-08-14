import type { BallResult } from "../game/scoring";

/** A line has an id as well as words, because the id is the filename of the
 *  recording that says it. Change an id and you rename an audio file. */
export type ClassroomLine = { id: string; text: string };

/** What gets whispered across the desk while you are supposed to be reading.
 *  Two rows deep, never loud enough for the front bench to hear. */
export const CLASSROOM_MURMURS: readonly ClassroomLine[] = [
  { id: "mera-pen", text: "Arre, mera pen dena." },
  { id: "homework", text: "Kal ka homework kiya kya?" },
  { id: "games-period", text: "Last period games hai na?" },
  { id: "corridor", text: "Shhh… koi corridor mein hai." },
  { id: "compass-box", text: "Tera compass box de na." },
  { id: "bell-bajne", text: "Bell bajne wali hai." },
  { id: "tiffin", text: "Chal, tiffin ab kholte hain." },
  { id: "monitor", text: "Monitor naam likh raha hai." },
  { id: "reynolds", text: "Reynolds ki refill khatam ho gayi." },
  { id: "sunday-match", text: "Sunday ko match dekha tha?" },
] as const;

/** The two seconds where the whole room pretends to be reading. */
export const TEACHER_ALARM: ClassroomLine = { id: "madam-aa-gayi", text: "Oye, madam aa gayi!" };
export const TEACHER_ALL_CLEAR: ClassroomLine = { id: "aayi-nahi", text: "Nahi nahi, aayi nahi abhi." };

export function giveBallHaptic(result: BallResult) {
  if (!("vibrate" in navigator) || document.visibilityState !== "visible") return;
  if (result === "wicket") navigator.vibrate([14, 22, 12, 26, 10]);
  else if (result === 6) navigator.vibrate([10, 8, 26]);
  else if (result === 4) navigator.vibrate([8, 9, 16]);
  else navigator.vibrate(6);
}
