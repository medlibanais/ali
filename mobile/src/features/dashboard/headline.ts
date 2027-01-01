// The one sentence at the top of Today and Insights. Deterministic: the same
// scores always give the same sentence, and every number in it is real. The
// functions return a translation key and its values; the words (and which of
// them are highlighted) live in the locale files.

import { PILLARS, type Pillar } from '../../theme/tokens';
import type { PillarBalance } from './series';

/** "Above 70" is the bar the whole app uses for a strong pillar. */
export const STRONG_ABOVE = 70;

export type HeadlineKey =
  | 'dashboard.headline.noQuests'
  | 'dashboard.headline.failed'
  | 'dashboard.headline.waiting'
  | 'dashboard.headline.allStrong'
  | 'dashboard.headline.leadingStrong'
  | 'dashboard.headline.leading'
  | 'dashboard.headline.monthEmpty'
  | 'dashboard.headline.monthEven'
  | 'dashboard.headline.month';

export interface Headline {
  key: HeadlineKey;
  count?: number;
  value?: number;
  pillar?: Pillar;
  other?: Pillar;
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

export function todayHeadline(input: {
  scores: Partial<Record<Pillar, number>>;
  openQuests: number;
  totalQuests: number;
  /** The quests could not be loaded. */
  failed?: boolean;
  focus?: Pillar | null;
}): Headline {
  const { scores, openQuests, totalQuests, failed = false, focus = null } = input;
  if (totalQuests === 0 && failed) return { key: 'dashboard.headline.failed' };
  if (totalQuests === 0) return { key: 'dashboard.headline.noQuests' };
  const ranked = rank(PILLARS.map((pillar) => ({ pillar, value: Math.round(scores[pillar] ?? 0) })), focus);
  const top = ranked[0];
  if (top.value <= 0) return { key: 'dashboard.headline.waiting', count: openQuests };
  const strong = ranked.filter((p) => p.value > STRONG_ABOVE).length;
  if (strong === PILLARS.length) return { key: 'dashboard.headline.allStrong', value: STRONG_ABOVE };
  if (strong > 0) {
    return { key: 'dashboard.headline.leadingStrong', pillar: top.pillar, count: strong, value: STRONG_ABOVE };
  }
  return { key: 'dashboard.headline.leading', pillar: top.pillar, value: top.value };
}

export function monthHeadline(balance: PillarBalance[], focus: Pillar | null = null): Headline {
  const known = balance.flatMap((b) => (b.value === null ? [] : [{ pillar: b.pillar, value: b.value }]));
  const ranked = rank(known, focus);
  const top = ranked[0];
  if (!top || top.value <= 0) return { key: 'dashboard.headline.monthEmpty' };
  const low = ranked[ranked.length - 1];
  // Five points apart is noise, not a story.
  if (top.value - low.value < 5) return { key: 'dashboard.headline.monthEven', value: top.value };
  return { key: 'dashboard.headline.month', pillar: top.pillar, other: low.pillar, value: low.value };
}
