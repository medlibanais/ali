// The one sentence at the top of Today and Insights, and the quiet facts
// under it. Deterministic: the same numbers on the same day always give the
// same sentence, and every number in it is real. What is not known (null or
// left out) is never mentioned. The functions return translation keys and
// values; the words (and which of them are highlighted) live in the locales.

import i18n from '../../i18n';
import { PILLAR_LABELS, PILLARS, type Pillar } from '../../theme/tokens';
import type { DayPoint, PillarBalance } from './series';

/** "Above 70" is the bar the whole app uses for a strong pillar. */
export const STRONG_ABOVE = 70;
/** A shorter streak is a start, not yet something to lead with. */
const ROLL_FROM = 3;
const MORNING = { from: 5, to: 12 };
const EVENING_FROM = 18;

// Sentences that say the same thing. The day picks one, see pick().
const SAME = {
  waiting: ['dashboard.headline.waiting', 'dashboard.headline.waiting2'],
  morning: ['dashboard.headline.morning', 'dashboard.headline.morning2'],
  streak: ['dashboard.headline.streak', 'dashboard.headline.streak2'],
  allDone: ['dashboard.headline.allDone', 'dashboard.headline.allDone2'],
  allStrong: ['dashboard.headline.allStrong', 'dashboard.headline.allStrong2'],
  nearly: ['dashboard.headline.nearly', 'dashboard.headline.nearly2'],
  roll: ['dashboard.headline.roll', 'dashboard.headline.roll2'],
  month: ['dashboard.headline.month', 'dashboard.headline.month2'],
} as const;

export type HeadlineKey =
  | (typeof SAME)[keyof typeof SAME][number]
  | 'dashboard.headline.noQuests'
  | 'dashboard.headline.failed'
  | 'dashboard.headline.evening'
  | 'dashboard.headline.leadingStrong'
  | 'dashboard.headline.leading'
  | 'dashboard.headline.next'
  | 'dashboard.headline.monthEmpty'
  | 'dashboard.headline.monthEven';

export interface Headline {
  key: HeadlineKey;
  count?: number;
  value?: number;
  pillar?: Pillar;
  other?: Pillar;
}

export interface TodayInput {
  scores: Partial<Record<Pillar, number>>;
  openQuests: number;
  totalQuests: number;
  /** The quests could not be loaded. */
  failed?: boolean;
  focus?: Pillar | null;
  /** Days; null while unknown. */
  streak?: number | null;
  /**
   * Pillars that still have an open quest. Needed to name a weakest one: a
   * pillar without quests today also scores 0.
   */
  openPillars?: readonly Pillar[];
  /** Hour of the user's day, 0 to 23. */
  hour?: number | null;
  /** yyyy-mm-dd, chooses between sentences that say the same. */
  date?: string;
}

interface Ranked {
  pillar: Pillar;
  value: number;
}

/** Highest first. Ties go to the focus pillar, then to the usual order. */
function rank(items: Ranked[], focus: Pillar | null): Ranked[] {
  const order = (p: Pillar) => (p === focus ? -1 : PILLARS.indexOf(p));
  return [...items].sort((a, b) => b.value - a.value || order(a.pillar) - order(b.pillar));
}

function rankScores(scores: TodayInput['scores'], focus: Pillar | null): Ranked[] {
  return rank(PILLARS.map((pillar) => ({ pillar, value: Math.round(scores[pillar] ?? 0) })), focus);
}

/** Another choice every day, the same all day. Without a date: the first. */
function pick<T>(choices: readonly T[], date: string | undefined): T {
  const day = date ? Date.parse(`${date}T00:00:00Z`) / 86400000 : 0;
  return choices[Number.isInteger(day) ? Math.abs(day) % choices.length : 0];
}

export function todayHeadline(input: TodayInput): Headline {
  const { scores, openQuests, totalQuests, failed = false, focus = null, date } = input;
  const { streak = null, hour = null, openPillars = [] } = input;
  if (totalQuests === 0 && failed) return { key: 'dashboard.headline.failed' };
  if (totalQuests === 0) return { key: 'dashboard.headline.noQuests' };
  if (openQuests <= 0) return { key: pick(SAME.allDone, date), count: totalQuests };

  const done = totalQuests - openQuests;
  const ranked = rankScores(scores, focus);
  const top = ranked[0];
  if (done <= 0 && top.value <= 0) {
    if (hour !== null && hour >= EVENING_FROM) {
      // After a freeze the streak is already safe and the app cannot tell, so
      // the sentence invites and never says that the streak is in danger.
      return streak !== null && streak > 1
        ? { key: pick(SAME.streak, date), count: streak }
        : { key: 'dashboard.headline.evening' };
    }
    const morning = hour !== null && hour >= MORNING.from && hour < MORNING.to;
    return { key: pick(morning ? SAME.morning : SAME.waiting, date), count: openQuests };
  }

  const strong = ranked.filter((p) => p.value > STRONG_ABOVE).length;
  if (strong === PILLARS.length) return { key: pick(SAME.allStrong, date), value: STRONG_ABOVE };
  if (openQuests <= 2 && done >= openQuests * 2) return { key: pick(SAME.nearly, date), count: openQuests };
  // Quests are done but their scores are not known yet.
  if (top.value <= 0) return { key: pick(SAME.waiting, date), count: openQuests };
  if (strong === 0 && streak !== null && streak >= ROLL_FROM) return { key: pick(SAME.roll, date), count: streak };

  const leading: Headline =
    strong > 0
      ? { key: 'dashboard.headline.leadingStrong', pillar: top.pillar, count: strong, value: STRONG_ABOVE }
      : { key: 'dashboard.headline.leading', pillar: top.pillar, value: top.value };
  const open = ranked.filter((p) => openPillars.includes(p.pillar) && p.value < top.value);
  if (open.length === 0) return leading;
  const lowest = open[open.length - 1].value;
  // find, so a tie goes to the focus pillar here as well.
  const weakest = open.find((p) => p.value === lowest)?.pillar;
  return pick<Headline>([leading, { key: 'dashboard.headline.next', pillar: top.pillar, other: weakest }], date);
}

export function monthHeadline(balance: PillarBalance[], focus: Pillar | null = null, date?: string): Headline {
  const known = balance.flatMap((b) => (b.value === null ? [] : [{ pillar: b.pillar, value: b.value }]));
  const ranked = rank(known, focus);
  const top = ranked[0];
  if (!top || top.value <= 0) return { key: 'dashboard.headline.monthEmpty' };
  const low = ranked[ranked.length - 1];
  // Five points apart is noise, not a story.
  if (top.value - low.value < 5) return { key: 'dashboard.headline.monthEven', value: top.value };
  return { key: pick(SAME.month, date), pillar: top.pillar, other: low.pillar, value: low.value };
}

export type Fact =
  | { key: 'dashboard.facts.questsDone'; count: number; total: number }
  | { key: 'dashboard.facts.xpToday'; xp: number }
  | { key: 'dashboard.facts.monthQuests'; count: number }
  | { key: 'dashboard.facts.activeDays'; count: number }
  | { key: 'dashboard.balanceValue'; pillar: Pillar; value: number };

/** The best pillar with its score, unless another one is just as good. */
function bestPillar([top, second]: Ranked[]): Fact[] {
  if (!top || top.value <= 0 || second?.value === top.value) return [];
  return [{ key: 'dashboard.balanceValue', pillar: top.pillar, value: top.value }];
}

/** What the headline does not say already. The streak is in the date line above it. */
export function todayFacts(input: TodayInput & { xpToday?: number | null }, headline: Headline): Fact[] {
  const { scores, openQuests, totalQuests, focus = null, xpToday = null } = input;
  const facts: Fact[] = [];
  const done = totalQuests - openQuests;
  if (done > 0 && openQuests > 0) facts.push({ key: 'dashboard.facts.questsDone', count: done, total: totalQuests });
  if (totalQuests > 0 && headline.key !== 'dashboard.headline.leading') facts.push(...bestPillar(rankScores(scores, focus)));
  if (xpToday !== null && xpToday > 0) facts.push({ key: 'dashboard.facts.xpToday', xp: xpToday });
  return facts;
}

/** Facts of the last 28 days; `points` must be exactly those days. The pillars are in the headline. */
export function monthFacts(points: DayPoint[]): Fact[] {
  const perDay = points.map((p) => p.day?.completed ?? 0).filter((completed) => completed > 0);
  if (perDay.length === 0) return [];
  return [
    { key: 'dashboard.facts.monthQuests', count: perDay.reduce((sum, completed) => sum + completed, 0) },
    { key: 'dashboard.facts.activeDays', count: perDay.length },
  ];
}

/** The headline in the current language, with its <a> markers. Callers use useTranslation() to follow it. */
export function headlineText({ key, count, value, pillar, other }: Headline): string {
  return i18n.t(key, {
    count,
    value,
    // With its article where the language needs one ("la santé").
    pillar: pillar && i18n.t(`dashboard.pillarThe.${pillar}`),
    other: other && i18n.t(`dashboard.pillarThe.${other}`),
  });
}

export function factTexts(facts: Fact[]): string[] {
  return facts.map((fact) =>
    fact.key === 'dashboard.balanceValue'
      ? i18n.t(fact.key, { pillar: PILLAR_LABELS[fact.pillar], value: fact.value })
      : i18n.t(fact.key, fact),
  );
}
