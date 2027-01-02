// Plays the recipes of lib/motionRecipes.ts on the UI thread.
// - useReveal(key, recipe): one entrance, as a shared value from 0 to 1.
// - useGroupReveal(key, recipe, count): one clock for many items (headline
//   words, bars); each item reads it through itemProgress().
// - playTo(target, recipe, visit): for things the user does (dock, check).
//
// An entrance plays once per mount. A new render, new data or a tab getting
// focus again never replays it. A later mount with the same key is a
// 'repeat' and plays the shorter form, until the account ends (clearSeen).
// Give every moving thing its own key: a number and a line in one card are
// 'insights.score' and 'insights.line'.

import { useEffect, useRef, useState } from 'react';
import {
  ReduceMotion,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {
  easeStandard,
  groupDuration,
  markSeen,
  visitOf,
  type MotionForm,
  type MotionRecipe,
  type Visit,
} from './motionRecipes';

export interface RevealOptions {
  /** False while there is nothing to show yet (loading, width unknown). */
  ready?: boolean;
  /** Wait in ms before a first visit, e.g. staggerDelay(2). */
  delay?: number;
}

interface RevealBase {
  visit: Visit;
  /** The form being played: take rise, scaleFrom and step from here. */
  form: Readonly<MotionForm>;
}

export interface Reveal extends RevealBase {
  /** 0 to 1, already eased. 1 from the start when nothing should move. */
  progress: SharedValue<number>;
}

export interface GroupReveal extends RevealBase {
  /** 0 to 1, linear. Read it through itemProgress(). */
  clock: SharedValue<number>;
}

function linear(t: number): number {
  'worklet';
  return t;
}

/**
 * The value to assign to a shared value to move it to `target`. Call it from
 * an effect or an event handler, not inside a worklet.
 */
export function playTo(target: number, recipe: MotionRecipe, visit: Visit): number {
  const f = recipe[visit];
  if (f.duration <= 0) return target;
  if (f.spring) return withSpring(target, f.spring);
  return withTiming(target, {
    duration: f.duration,
    easing: easeStandard,
    // Reduced forms only fade; Reanimated would skip the fade as well.
    reduceMotion: visit === 'reduced' ? ReduceMotion.Never : undefined,
  });
}

function usePlayOnce(
  key: string | null,
  recipe: MotionRecipe,
  count: number | null,
  { ready = true, delay = 0 }: RevealOptions,
) {
  const reduceMotion = useReducedMotion();
  const [visit] = useState(() => visitOf(key, reduceMotion));
  const f = recipe[visit];
  const value = useSharedValue(f.duration > 0 ? 0 : 1);
  const played = useRef(false);

  useEffect(() => {
    if (!ready || played.current) return;
    played.current = true;
    if (key !== null) markSeen(key);
    if (f.duration <= 0) return;
    const run =
      count === null
        ? playTo(1, recipe, visit)
        : withTiming(1, {
            duration: groupDuration(f, count),
            easing: linear,
            reduceMotion: visit === 'reduced' ? ReduceMotion.Never : undefined,
          });
    value.value = visit === 'first' && delay > 0 ? withDelay(delay, run) : run;
  }, [ready, key, recipe, visit, f, count, delay, value]);

  return { visit, form: f, value };
}

/** One entrance. `key` names it for the session; null = always a first visit. */
export function useReveal(key: string | null, recipe: MotionRecipe, options: RevealOptions = {}): Reveal {
  const { visit, form, value } = usePlayOnce(key, recipe, null, options);
  return { visit, form, progress: value };
}

/** One entrance shared by `count` items that start one after another. */
export function useGroupReveal(
  key: string | null,
  recipe: MotionRecipe,
  count: number,
  options: RevealOptions = {},
): GroupReveal {
  const { visit, form, value } = usePlayOnce(key, recipe, count, options);
  return { visit, form, clock: value };
}
