// Series behind the dashboard cards. Everything comes from daily_scores;
// today's row is replaced by what the app already knows, so the numbers move
// the moment a quest is done instead of after the next refetch.
// A day without a row is a gap (null), never a zero.

import { addDays } from '../analytics/yearHeatmap';
import type { DayScore, ScoredDay } from '../analytics/api';
import { PILLARS, type Pillar } from '../../theme/tokens';
import { STRONG_ABOVE } from './headline';

/** A day of the board. Today's XP is null while it is still unknown. */
export type BoardDay = ScoredDay & { xp: number | null };

export interface DayPoint {
  date: string;
  day: BoardDay | null;
}

/** Live numbers for today from the store. */
export interface LiveDay {
  date: string;
  overall: number;
  pillars: Partial<Record<Pillar, number>>;
  assigned: number;
  completed: number;
  /** Null until the XP of the day is known. */
  xp: number | null;
}

export function withLiveDay(rows: DayScore[], live: LiveDay | null, today: string): BoardDay[] {
  if (!live || live.date !== today || live.assigned === 0) return rows;
  const saved = rows.find((r) => r.date === today);
  const merged: BoardDay = {
    date: today,
    overall: Math.round(live.overall),
    health: live.pillars.health ?? 0,
    family: live.pillars.family ?? 0,
    work: live.pillars.work ?? 0,
    fun: live.pillars.fun ?? 0,
    spirituality: live.pillars.spirituality ?? 0,
    assigned: live.assigned,
    completed: live.completed,
    skipped: saved?.skipped ?? 0,
    xp: live.xp ?? saved?.xp ?? null,
  };
  return [...rows.filter((r) => r.date !== today), merged];
}

/** One point per calendar day, oldest first, ending today. */
export function lastDays(rows: BoardDay[], today: string, count: number): DayPoint[] {
  const byDate = new Map(rows.map((r) => [r.date, r]));
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(today, i - count + 1);
    return { date, day: byDate.get(date) ?? null };
  });
}

/** A day counts as scored once it had quests. */
export function scored(point: DayPoint): boolean {
  return point.day !== null && point.day.assigned > 0;
}

export interface WeekTotal {
  /** First day of the 7-day block. */
  start: string;
  end: string;
  /** Null when the whole block has no data. */
  xp: number | null;
}

/** XP per 7-day block, oldest first; the last block ends today. */
export function weekTotals(rows: BoardDay[], today: string, weeks: number): WeekTotal[] {
  const days = lastDays(rows, today, weeks * 7);
  return Array.from({ length: weeks }, (_, w) => {
    const block = days.slice(w * 7, w * 7 + 7);
    const known = block.flatMap((p) => (p.day === null || p.day.xp === null ? [] : [p.day.xp]));
    return {
      start: block[0].date,
      end: block[6].date,
      xp: known.length > 0 ? known.reduce((sum, xp) => sum + xp, 0) : null,
    };
  });
}

export interface PillarBalance {
  pillar: Pillar;
  /** Average score over the scored days, null without any. */
  value: number | null;
  /** How many days that average is made of. */
  days: number;
  /** How many of them were above STRONG_ABOVE. */
  strongDays: number;
}

export function pillarBalance(points: DayPoint[]): PillarBalance[] {
  const days = points.filter(scored).map((p) => p.day as BoardDay);
  return PILLARS.map((pillar) => ({
    pillar,
    value: days.length > 0 ? Math.round(days.reduce((sum, d) => sum + d[pillar], 0) / days.length) : null,
    days: days.length,
    strongDays: days.filter((d) => d[pillar] > STRONG_ABOVE).length,
  }));
}
