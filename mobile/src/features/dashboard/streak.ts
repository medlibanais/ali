// What the streak card says under its bars. Pure, so the rules are tested.
//
// Tone: a streak is something you have, never something you are about to
// lose by failing. So no countdown, no red, and nothing at all while the
// numbers are unknown or the day is still long.

import { HIGH_RISK_BELOW, type StreakPrediction } from '../analytics/streakPrediction';

export const MILESTONES = [7, 30, 100] as const;

/** From this hour on, an untouched day gets a gentle word. */
const EVENING = 18;

export type StreakWord = 'milestone' | 'today' | 'tomorrow' | null;

export function streakWord(input: {
  streak: number;
  /** A quest was finished today; null while the list is unknown. */
  doneToday: boolean | null;
  hour: number;
  /** yyyy-mm-dd in the user's timezone. */
  today: string;
  prediction: Pick<StreakPrediction, 'probability' | 'forDay'> | null | undefined;
}): StreakWord {
  const { streak, doneToday, hour, today, prediction } = input;
  if (streak <= 0 || doneToday === null) return null;
  if (!doneToday) return hour >= EVENING ? 'today' : null;
  if (MILESTONES.some((m) => m === streak)) return 'milestone';
  // The forecast is about one day. An old one says nothing about tomorrow.
  const known = prediction?.probability ?? null;
  const ahead = prediction?.forDay ? prediction.forDay > today : false;
  return known !== null && ahead && known < HIGH_RISK_BELOW ? 'tomorrow' : null;
}
