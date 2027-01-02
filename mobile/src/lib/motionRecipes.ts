// Motion recipes: the one list of how things move in GROW. Plain data and
// small worklet-safe helpers on top of lib/motion.ts, without React or
// Reanimated, so the store and jest can import them. lib/useReveal.ts plays
// them.
//
// Every recipe has three forms:
// - first: the full version, the first time something appears in a session.
//   Also the normal form for things the user does (dock, tooltip, check).
// - repeat: a shorter version for something already seen.
// - reduced: for "remove animations". A plain fade, or nothing at all.
//
// Limits: everyday motion stays at or under DURATION.max. Only a first view
// may take longer (FIRST_VIEW_MAX), because it never blocks a tap. Peaks
// (level-up, Perfect Day) are rare and may take up to PEAK_MAX.

import { DURATION, EASE_STANDARD, SPRING } from './motion';

export type Visit = 'first' | 'repeat' | 'reduced';

/** Longest first-view draw-in or count-up, in ms, whole group included. */
export const FIRST_VIEW_MAX = 700;
/** A headline is complete within this many ms, however long it is. */
export const HEADLINE_MAX = 600;
/** Longest single movement in a celebration, in ms. */
export const PEAK_MAX = 900;

export interface SpringForm {
  mass: number;
  stiffness: number;
  damping: number;
  /** Reanimated stops a spring this close to its target. */
  restDisplacementThreshold: number;
}

export interface MotionForm {
  /** Length for one item in ms; 0 = simply be there. */
  duration: number;
  /** Most time between two items of a group (words, bars), in ms. */
  step: number;
  /** A group of any size is complete within this many ms. */
  total: number;
  /** Starting offset below the final place, in px. */
  rise: number;
  /** Starting scale; 1 = no scaling. */
  scaleFrom: number;
  /** Set = play this spring. `duration` is then about how long it takes. */
  spring?: SpringForm;
}

export interface MotionRecipe extends Readonly<Record<Visit, Readonly<MotionForm>>> {
  kind: 'everyday' | 'firstView' | 'peak';
}

function form(duration: number, rest: Partial<MotionForm> = {}): MotionForm {
  return { duration, step: 0, total: duration, rise: 0, scaleFrom: 1, ...rest };
}

/** Reanimated's default threshold (0.01) would skip half of a 0.98 press. */
const FINE = { restDisplacementThreshold: 0.001 };
/** SPRING.settle with a barely visible overshoot (2 to 3 %). */
const SOFT: SpringForm = { ...SPRING.settle, damping: 22, ...FINE };
/** SPRING.pop, calmer: one small overshoot (about 8 %), no wobble. */
const POP: SpringForm = { ...SPRING.pop, damping: 18, ...FINE };
/** Press feedback, in and out: quick and without a bounce. */
export const PRESS_SPRING: SpringForm = { ...SPRING.press, ...FINE };

const FADE = form(DURATION.fast);
const NOTHING = form(0);

/** A card or block eases up into place. Used by FadeInUp. */
export const cardRise: MotionRecipe = {
  kind: 'everyday',
  first: form(DURATION.max, { rise: 12 }),
  repeat: form(DURATION.fast, { rise: 4 }),
  reduced: FADE,
};

/** Headline words fade in one after another; reduced = one fade. */
export const headlineWord: MotionRecipe = {
  kind: 'firstView',
  first: form(DURATION.base, { step: 45, total: HEADLINE_MAX, rise: 6 }),
  repeat: form(DURATION.fast, { step: 15, total: DURATION.max, rise: 2 }),
  reduced: FADE,
};

/** A number counts from 0 to its value. */
export const countUp: MotionRecipe = {
  kind: 'firstView',
  first: form(FIRST_VIEW_MAX),
  repeat: form(DURATION.base),
  reduced: NOTHING,
};

/** A chart line or ring draws itself. */
export const drawLine: MotionRecipe = {
  kind: 'firstView',
  first: form(FIRST_VIEW_MAX),
  repeat: form(DURATION.base),
  reduced: NOTHING,
};

/** Bars grow from the baseline, one after another. */
export const growBar: MotionRecipe = {
  kind: 'firstView',
  first: form(420, { step: 40, total: FIRST_VIEW_MAX }),
  repeat: form(DURATION.fast, { step: 15, total: DURATION.max }),
  reduced: NOTHING,
};

/** A tooltip springs in; repeat = it is open and moves to another point. */
export const tooltipSpring: MotionRecipe = {
  kind: 'everyday',
  first: form(DURATION.max, { rise: 4, scaleFrom: 0.92, spring: SOFT }),
  repeat: form(DURATION.base, { rise: 0, scaleFrom: 0.97, spring: PRESS_SPRING }),
  reduced: FADE,
};

/** The dock highlight slides to another tab. */
export const dockSlide: MotionRecipe = {
  kind: 'everyday',
  first: form(DURATION.max, { spring: SOFT }),
  repeat: form(DURATION.fast),
  reduced: NOTHING,
};

/** The dock leaves (1) or returns (0). Add the safe area to a `rise` above 0. */
export const dockHide: MotionRecipe = {
  kind: 'everyday',
  first: form(DURATION.base, { rise: 96 }),
  repeat: form(DURATION.fast, { rise: 96 }),
  reduced: FADE,
};

/** A checkbox pops as it is ticked. */
export const checkPop: MotionRecipe = {
  kind: 'everyday',
  first: form(DURATION.max, { scaleFrom: 0.7, spring: POP }),
  repeat: form(DURATION.base, { scaleFrom: 0.85, spring: PRESS_SPRING }),
  reduced: FADE,
};

/** One soft swell of light, there and back (use pulseAt). Never loops. */
export const glowPulse: MotionRecipe = {
  kind: 'peak',
  first: form(PEAK_MAX),
  repeat: form(480),
  reduced: NOTHING,
};

/** The main element of a rare moment: level-up, Perfect Day, share card. */
export const peakReveal: MotionRecipe = {
  kind: 'peak',
  first: form(600, { rise: 24, scaleFrom: 0.9 }),
  repeat: form(DURATION.max, { rise: 8, scaleFrom: 0.97 }),
  reduced: FADE,
};

// Reanimated turns worklets into constants, so each one below must come
// after the ones it calls.

const [X1, Y1, X2, Y2] = EASE_STANDARD;

/** EASE_STANDARD as a function of time 0..1, on either thread. */
export function easeStandard(t: number): number {
  'worklet';
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  // Newton: the curve parameter s where the bezier's x equals t.
  let s = t;
  for (let i = 0; i < 6; i++) {
    const r = 1 - s;
    const x = 3 * r * r * s * X1 + 3 * r * s * s * X2 + s * s * s;
    const slope = 3 * r * r * X1 + 6 * r * s * (X2 - X1) + 3 * s * s * (1 - X2);
    s -= (x - t) / slope;
  }
  const r = 1 - s;
  return 3 * r * r * s * Y1 + 3 * r * s * s * Y2 + s * s * s;
}

/** ms before item `index` of `count` starts. Big groups get smaller steps. */
export function itemDelay(f: MotionForm, index: number, count: number): number {
  'worklet';
  if (count <= 1) return 0;
  const step = Math.min(f.step, Math.max(0, f.total - f.duration) / (count - 1));
  return step * Math.max(0, Math.min(index, count - 1));
}

/** ms until the last of `count` items is in place. */
export function groupDuration(f: MotionForm, count: number): number {
  'worklet';
  return f.duration + itemDelay(f, count - 1, count);
}

/**
 * Eased 0..1 for one item of a group, from the group's shared `clock`
 * (0..1, linear, from useGroupReveal). One value moves all the items.
 */
export function itemProgress(clock: number, f: MotionForm, index: number, count: number): number {
  'worklet';
  if (f.duration <= 0 || clock >= 1) return 1;
  return easeStandard((clock * groupDuration(f, count) - itemDelay(f, index, count)) / f.duration);
}

/** glowPulse: 0..1 progress to a strength that swells and is gone again. */
export function pulseAt(progress: number): number {
  'worklet';
  if (progress <= 0 || progress >= 1) return 0;
  return Math.sin(Math.PI * progress);
}

// What this session has already shown. Memory only: a restart is a first
// visit again. accountScope clears it when the account ends.
const seen = new Set<string>();

/** Which form to play for `key`. A null key is never remembered. */
export function visitOf(key: string | null, reduceMotion: boolean): Visit {
  if (reduceMotion) return 'reduced';
  return key !== null && seen.has(key) ? 'repeat' : 'first';
}

export function markSeen(key: string): void {
  seen.add(key);
}

export function clearSeen(): void {
  seen.clear();
}
