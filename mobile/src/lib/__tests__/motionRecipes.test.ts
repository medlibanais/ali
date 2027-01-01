import { createElement } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { SharedValue } from 'react-native-reanimated';
import { DURATION } from '../motion';
import * as recipes from '../motionRecipes';
import {
  checkPop,
  clearSeen,
  countUp,
  drawLine,
  easeStandard,
  FIRST_VIEW_MAX,
  groupDuration,
  growBar,
  HEADLINE_MAX,
  headlineWord,
  itemDelay,
  itemProgress,
  markSeen,
  PEAK_MAX,
  PRESS_SPRING,
  pulseAt,
  tooltipSpring,
  visitOf,
  type MotionRecipe,
  type SpringForm,
} from '../motionRecipes';
import { playTo, useGroupReveal, useReveal, type RevealOptions } from '../useReveal';

let mockReduceMotion = false;

// Animations become plain objects, so a test can read what would play.
jest.mock('react-native-reanimated', () => {
  const { useState } = jest.requireActual('react');
  return {
    ReduceMotion: { Never: 'never' },
    useReducedMotion: () => mockReduceMotion,
    useSharedValue: (value: number) => useState(() => ({ value }))[0],
    withDelay: (delay: number, run: object) => ({ ...run, delay }),
    withSpring: (to: number, spring: object) => ({ to, spring }),
    withTiming: (to: number, config: object) => ({ to, ...config }),
  };
});

const isRecipe = (v: unknown): v is MotionRecipe => typeof v === 'object' && v !== null && 'kind' in v;
const ALL = Object.entries(recipes).filter((e): e is [string, MotionRecipe] => isRecipe(e[1]));
const VISITS = ['first', 'repeat', 'reduced'] as const;

beforeEach(() => {
  clearSeen();
  mockReduceMotion = false;
});

describe('recipe limits', () => {
  it('covers every recipe', () => {
    expect(ALL.map(([name]) => name).sort()).toEqual([
      'cardRise', 'checkPop', 'countUp', 'dockHide', 'dockSlide', 'drawLine',
      'glowPulse', 'growBar', 'headlineWord', 'peakReveal', 'tooltipSpring',
    ]);
  });

  it.each(ALL)('%s keeps its time limit in all three forms', (_name, recipe) => {
    const limit = { everyday: DURATION.max, firstView: FIRST_VIEW_MAX, peak: PEAK_MAX }[recipe.kind];
    for (const visit of VISITS) {
      for (const count of [1, 2, 8, 30]) {
        expect(groupDuration(recipe[visit], count)).toBeLessThanOrEqual(limit);
      }
    }
  });

  it.each(ALL)('%s is shorter on a repeat visit', (_name, recipe) => {
    expect(recipe.repeat.duration).toBeLessThan(recipe.first.duration);
    if (recipe.kind !== 'peak') {
      expect(groupDuration(recipe.repeat, 30)).toBeLessThanOrEqual(DURATION.max);
    }
  });

  it.each(ALL)('%s never moves with reduced motion', (_name, { reduced }) => {
    expect(reduced).toMatchObject({ rise: 0, scaleFrom: 1, step: 0 });
    expect(reduced.spring).toBeUndefined();
    expect(reduced.duration).toBeLessThanOrEqual(DURATION.fast);
  });

  it('completes a headline of any length in time', () => {
    for (const words of [1, 5, 12, 40]) {
      expect(groupDuration(headlineWord.first, words)).toBeLessThanOrEqual(HEADLINE_MAX);
    }
  });
});

describe('springs', () => {
  /** Overshoot (share of the way) and ms until within 3 % of the target. */
  function measure({ mass, stiffness, damping }: SpringForm) {
    let x = 0;
    let v = 0;
    let peak = 0;
    let settled = 0;
    for (let ms = 0; ms < 2000; ms += 0.1) {
      v += ((stiffness * (1 - x) - damping * v) / mass) * 0.0001;
      x += v * 0.0001;
      peak = Math.max(peak, x);
      if (Math.abs(1 - x) > 0.03) settled = ms;
    }
    return { overshoot: peak - 1, settled };
  }

  it('settle in time and barely overshoot', () => {
    const springs = [...ALL.flatMap(([, r]) => VISITS.map((visit) => r[visit].spring)), PRESS_SPRING];
    for (const spring of springs) {
      if (!spring) continue;
      const { overshoot, settled } = measure(spring);
      expect(overshoot).toBeLessThan(0.1);
      expect(settled).toBeLessThanOrEqual(DURATION.max);
    }
    expect(measure(tooltipSpring.first.spring as SpringForm).overshoot).toBeLessThan(0.03);
    expect(measure(PRESS_SPRING).overshoot).toBeLessThan(0.005);
  });
});

describe('group helpers', () => {
  it('eases like cubic-bezier(0.4, 0, 0.2, 1)', () => {
    expect(easeStandard(-1)).toBe(0);
    expect(easeStandard(0)).toBe(0);
    expect(easeStandard(1)).toBe(1);
    expect(easeStandard(2)).toBe(1);
    // The curve at s = 0.5: x = 0.35, y = 0.5.
    expect(easeStandard(0.35)).toBeCloseTo(0.5, 5);
    for (let t = 0.01; t <= 1; t += 0.01) expect(easeStandard(t)).toBeGreaterThan(easeStandard(t - 0.01));
  });

  it('starts items one after another and ends them all', () => {
    const f = growBar.first;
    expect(itemDelay(f, 0, 8)).toBe(0);
    expect(itemDelay(f, 3, 8)).toBeGreaterThan(itemDelay(f, 2, 8));
    expect(itemDelay(f, 0, 1)).toBe(0);
    expect(itemProgress(0, f, 0, 8)).toBe(0);
    expect(itemProgress(0.5, f, 0, 8)).toBeGreaterThan(itemProgress(0.5, f, 7, 8));
    for (let i = 0; i < 8; i++) expect(itemProgress(1, f, i, 8)).toBe(1);
    expect(itemProgress(0, growBar.reduced, 7, 8)).toBe(1);
  });

  it('pulses there and back', () => {
    expect(pulseAt(0)).toBe(0);
    expect(pulseAt(0.5)).toBe(1);
    expect(pulseAt(1)).toBe(0);
  });
});

describe('session memory', () => {
  it('gives first, then repeat, until it is cleared', () => {
    expect(visitOf('insights.line', false)).toBe('first');
    expect(visitOf('insights.line', false)).toBe('first');
    markSeen('insights.line');
    expect(visitOf('insights.line', false)).toBe('repeat');
    expect(visitOf('insights.bars', false)).toBe('first');
    clearSeen();
    expect(visitOf('insights.line', false)).toBe('first');
  });

  it('reduced motion wins, and no key means no memory', () => {
    markSeen('a');
    expect(visitOf('a', true)).toBe('reduced');
    expect(visitOf(null, false)).toBe('first');
  });
});

describe('useReveal', () => {
  interface Played {
    visit: string;
    value: SharedValue<number>;
  }

  function mount(key: string | null, recipe: MotionRecipe, options?: RevealOptions, count?: number) {
    let last: Played | null = null;
    function Probe({ opts }: { opts?: RevealOptions }) {
      const one = useReveal(key, recipe, count === undefined ? opts : { ready: false });
      const group = useGroupReveal(key, recipe, count ?? 1, count === undefined ? { ready: false } : opts);
      last = count === undefined ? { visit: one.visit, value: one.progress } : { visit: group.visit, value: group.clock };
      return null;
    }
    let renderer: TestRenderer.ReactTestRenderer | null = null;
    act(() => {
      renderer = TestRenderer.create(createElement(Probe, { opts: options }));
    });
    const tree = renderer as unknown as TestRenderer.ReactTestRenderer;
    return {
      now: () => last as unknown as Played,
      update: (opts?: RevealOptions) => act(() => tree.update(createElement(Probe, { opts }))),
      unmount: () => act(() => tree.unmount()),
    };
  }

  it('plays in full once, then in short after a remount', () => {
    const a = mount('line', drawLine, { delay: 70 });
    expect(a.now().visit).toBe('first');
    expect(a.now().value.value).toMatchObject({ to: 1, duration: drawLine.first.duration, delay: 70 });
    a.unmount();
    const b = mount('line', drawLine, { delay: 70 });
    expect(b.now().visit).toBe('repeat');
    expect(b.now().value.value).toMatchObject({ to: 1, duration: drawLine.repeat.duration });
    expect(b.now().value.value).not.toHaveProperty('delay');
    b.unmount();
  });

  it('does not replay on a new render or when data reloads', () => {
    const view = mount('line', drawLine);
    view.now().value.value = 0.5;
    view.update({ delay: 10 });
    view.update({ ready: false });
    view.update({ ready: true });
    expect(view.now().value.value).toBe(0.5);
    expect(view.now().visit).toBe('first');
    view.unmount();
  });

  it('waits until there is something to show', () => {
    const loading = mount('line', drawLine, { ready: false });
    expect(loading.now().value.value).toBe(0);
    loading.unmount();
    // Never shown, so still a first visit.
    const view = mount('line', drawLine, { ready: false });
    expect(view.now().visit).toBe('first');
    view.update({ ready: true });
    expect(view.now().value.value).toMatchObject({ to: 1 });
    view.unmount();
  });

  it('with reduced motion is either simply there or a fade that really plays', () => {
    mockReduceMotion = true;
    const line = mount('line', drawLine);
    expect(line.now()).toMatchObject({ visit: 'reduced', value: { value: 1 } });
    line.unmount();
    const words = mount('words', headlineWord, { delay: 70 }, 9);
    expect(words.now().value.value).toMatchObject({ duration: DURATION.fast, reduceMotion: 'never' });
    expect(words.now().value.value).not.toHaveProperty('delay');
    words.unmount();
  });

  it('runs a group on one clock', () => {
    const bars = mount('bars', growBar, undefined, 8);
    expect(bars.now().value.value).toMatchObject({ to: 1, duration: groupDuration(growBar.first, 8) });
    bars.unmount();
  });

  it('playTo picks a spring, a timing or the end value', () => {
    expect(playTo(1, checkPop, 'first')).toEqual({ to: 1, spring: checkPop.first.spring });
    expect(playTo(0, countUp, 'first')).toMatchObject({ to: 0, duration: FIRST_VIEW_MAX });
    expect(playTo(42, recipes.dockSlide, 'reduced')).toBe(42);
  });
});
