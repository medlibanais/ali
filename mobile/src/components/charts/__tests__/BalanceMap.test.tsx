// The body map: what a screen reader finds, what a tap selects, and that an
// unknown score never looks like a real one.

import React from 'react';
import { Dimensions, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import type { PillarBalance } from '../../../features/dashboard/series';
import { THEMES } from '../../../theme/themes';
import { applyThemeColors, heatColor, PILLARS, type Pillar } from '../../../theme/tokens';
import type { ChartTooltipProps } from '../ChartTooltip';

let mockOutside: { active: boolean; close: () => void } = { active: false, close: () => undefined };

jest.mock('../../../lib/supabase', () => ({ supabase: {} }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-reanimated', () => {
  const { useState } = jest.requireActual('react');
  const { View: Box } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View: Box },
    useAnimatedStyle: (style: () => object) => style(),
    useSharedValue: (value: number) => useState(() => ({ value }))[0],
    withTiming: (to: number) => to,
  };
});
jest.mock('react-native-svg', () => {
  const { View: Box } = jest.requireActual('react-native');
  const shape = (kind: string) => (props: object) => <Box {...props} kind={kind} />;
  return {
    __esModule: true,
    default: Box,
    Defs: shape('Defs'),
    LinearGradient: shape('LinearGradient'),
    Path: shape('Path'),
    Stop: shape('Stop'),
  };
});
jest.mock('../../../theme/useTheme', () => ({ useTheme: () => undefined }));
jest.mock('../../../lib/haptics', () => ({ playHaptic: jest.fn() }));
jest.mock('../../../lib/tapOutside', () => ({
  useTapOutside: (_ref: object, active: boolean, close: () => void) => {
    mockOutside = { active, close };
  },
}));
jest.mock('../ChartTooltip', () => ({ __esModule: true, default: () => null }));

/* eslint-disable import/first */
import BalanceMap, { type BalanceMapProps } from '../BalanceMap';
import { BODY_GROOVES, BODY_H, BODY_REGIONS, BODY_VIEWS, BODY_W, SILHOUETTE } from '../bodyShapes';
import ChartTooltip from '../ChartTooltip';
/* eslint-enable import/first */

const SCORES: Record<Pillar, number> = { spirituality: 73, health: 80, work: 70, family: 63, fun: 55 };
const balance = (unknown: Pillar[] = []): PillarBalance[] =>
  PILLARS.map((pillar) => (unknown.includes(pillar) ? { pillar, value: null, days: 0, strongDays: 0 } : { pillar, value: SCORES[pillar], days: 28, strongDays: 5 }));

let renderer: TestRenderer.ReactTestRenderer | null = null;
function mount(props: Partial<BalanceMapProps> = {}): ReactTestInstance {
  act(() => {
    renderer = TestRenderer.create(<BalanceMap balance={balance()} {...props} />);
  });
  return (renderer as unknown as TestRenderer.ReactTestRenderer).root;
}
const flat = (style: unknown): ViewStyle => StyleSheet.flatten(style as ViewStyle);
const rows = (root: ReactTestInstance) =>
  root.findAll((n) => n.type === Pressable && n.props.accessibilityRole === 'button');
const row = (root: ReactTestInstance, name: string) =>
  rows(root).filter((n) => String(n.props.accessibilityLabel).startsWith(`${name}:`))[0];
const zone = (root: ReactTestInstance, pillar: Pillar) =>
  root.findAll((n) => n.type === Pressable && n.props.testID === `balance-map-${pillar}`)[0];
const press = (node: ReactTestInstance) => act(() => node.props.onPress());
const tooltip = (root: ReactTestInstance) => root.findAllByType(ChartTooltip)[0]?.props as ChartTooltipProps | undefined;
const fills = (root: ReactTestInstance) =>
  root.findAll((n) => n.type === View && n.props.kind === 'Path').map((n) => n.props.fill);

// The jest preset pretends the font scale is 2.
const setWindow = (fontScale: number) =>
  act(() => Dimensions.set({ window: { width: 360, height: 800, scale: 2, fontScale } }));

beforeEach(() => {
  setWindow(1);
  applyThemeColors(THEMES.dusk.colors);
});
afterEach(() => {
  act(() => renderer?.unmount());
  renderer = null;
});

describe('for screen readers', () => {
  it('has five stops, each with its score and days', () => {
    const root = mount({ notes: { fun: '5 days above 70' } });
    expect(rows(root).map((n) => n.props.accessibilityLabel)).toEqual([
      'Spirituality: 73 out of 100, over 28 days',
      'Health: 80 out of 100, over 28 days',
      'Work: 70 out of 100, over 28 days',
      'Family: 63 out of 100, over 28 days',
      'Fun: 55 out of 100, over 28 days, 5 days above 70',
    ]);
  });

  it('hides the figure and everything in it', () => {
    const root = mount();
    const figure = root.findAll((n) => n.type === View && n.props.importantForAccessibility === 'no-hide-descendants')[0];
    expect(figure.props['aria-hidden']).toBe(true);
    const inside = figure.findAllByType(Pressable);
    expect(inside.length).toBeGreaterThan(5);
    expect(inside.every((n) => n.props.accessible === false && n.props.tabIndex === -1)).toBe(true);
    // Nothing outside the figure is pressable except the five rows.
    expect(root.findAllByType(Pressable)).toHaveLength(inside.length + 5);
  });
});

describe('an unknown score', () => {
  it('says No data and gets no heat color', () => {
    const root = mount({ balance: balance(['work']), notes: { work: '0 days above 70' } });
    expect(row(root, 'Work').props.accessibilityLabel).toBe('Work: No data');
    const shown = row(root, 'Work').findAllByType(Text).map((n) => n.props.children);
    expect(shown).toEqual(['Work', 'No data']);
    expect(fills(root)).toContain(heatColor(SCORES.fun));
    expect(fills(root)).not.toContain(heatColor(0));
    expect(fills(root)).not.toContain(heatColor(SCORES.work));

    press(zone(root, 'work'));
    expect(tooltip(root)).toMatchObject({ title: 'Work', value: 'No data', color: undefined, label: undefined, note: undefined });
  });
});

describe('selecting', () => {
  it('opens from a region, moves, and closes on a second tap', () => {
    const root = mount({ notes: { health: '5 days above 70' } });
    expect(tooltip(root)).toBeUndefined();
    press(zone(root, 'health'));
    expect(tooltip(root)).toMatchObject({
      title: 'Health',
      label: 'over 28 days',
      value: '80',
      color: heatColor(80),
      note: '5 days above 70',
    });
    expect(row(root, 'Health').props.accessibilityState).toEqual({ selected: true });

    press(row(root, 'Fun'));
    expect(tooltip(root)?.title).toBe('Fun');
    expect(row(root, 'Health').props.accessibilityState).toEqual({ selected: false });

    press(row(root, 'Fun'));
    expect(tooltip(root)).toBeUndefined();
  });

  it('closes on a tap outside, and only listens while open', () => {
    const root = mount();
    expect(mockOutside.active).toBe(false);
    press(zone(root, 'family'));
    expect(mockOutside.active).toBe(true);
    act(() => mockOutside.close());
    expect(tooltip(root)).toBeUndefined();
  });

  it('points at the back for the Work row and at the touched side for a region', () => {
    const root = mount();
    press(row(root, 'Work'));
    const { x, bounds } = tooltip(root) as ChartTooltipProps;
    expect(x).toBeGreaterThan(bounds.width / 2);
    press(row(root, 'Work'));
    press(zone(root, 'work'));
    expect(tooltip(root)?.x).toBeLessThan(bounds.width / 2);
  });
});

describe('layout', () => {
  const resize = (root: ReactTestInstance, width: number) => {
    const area = root.findAll((n) => n.type === View && n.props.collapsable === false && n.props.onLayout)[0];
    act(() => area.props.onLayout({ nativeEvent: { layout: { width, height: 500 } } }));
  };

  it.each([256, 296, 348])('keeps the named touch areas at 44 dp in a %i dp card', (width) => {
    const root = mount();
    resize(root, width);
    for (const pillar of PILLARS) {
      const { width: w, height: h, left } = flat(zone(root, pillar).props.style) as Record<string, number>;
      expect(w).toBeGreaterThanOrEqual(44);
      expect(h).toBeGreaterThanOrEqual(44);
      expect(left).toBeGreaterThanOrEqual(0);
    }
    rows(root).forEach((n) => expect(flat(n.props.style).minHeight).toBe(44));
  });

  it('leaves no thin touch area on a 360 dp phone', () => {
    const root = mount();
    resize(root, 296);
    const figure = root.findAll((n) => n.type === View && n.props.importantForAccessibility === 'no-hide-descendants')[0];
    const areas = figure.findAllByType(Pressable).map((n) => flat(n.props.style) as Record<string, number>);
    // The four areas over the hands only continue the arm above them.
    const thin = areas.filter((a) => a.width < 44 || a.height < 44);
    expect(thin).toHaveLength(4);
    for (const hand of thin) {
      const arm = areas.find(
        (a) => a.top + a.height === hand.top && a.left <= hand.left && a.left + a.width >= hand.left + hand.width && a.width < 60,
      );
      expect(arm).toBeDefined();
    }
  });

  it('uses two columns when they fit, one on a narrow phone, with large text or with No data', () => {
    const rowWidth = (root: ReactTestInstance) => flat(rows(root)[0].props.style).width;
    const root = mount();
    resize(root, 296);
    expect(rowWidth(root)).toBe('50%');
    resize(root, 256);
    expect(rowWidth(root)).toBe('100%');
    act(() => renderer?.unmount());

    const gap = mount({ balance: balance(['fun']) });
    resize(gap, 296);
    expect(rowWidth(gap)).toBe('100%');
    act(() => renderer?.unmount());

    setWindow(1.3);
    const large = mount();
    resize(large, 296);
    expect(rowWidth(large)).toBe('100%');
  });
});

describe('the drawing', () => {
  it('has regions for every pillar, and the back repeats all but Health', () => {
    const on = (view: string) => new Set(BODY_REGIONS.filter((r) => r.view === view).map((r) => r.pillar));
    expect(on('front')).toEqual(new Set(PILLARS));
    expect(on('back')).toEqual(new Set(PILLARS.filter((p) => p !== 'health')));
  });

  it('stays inside the view box, each figure in its own half', () => {
    const all = [
      ...BODY_VIEWS.map((view) => ({ view, d: SILHOUETTE[view] })),
      ...BODY_REGIONS,
      ...BODY_GROOVES,
    ];
    for (const { view, d } of all) {
      expect(d).toMatch(/^[MCZ\d\s.-]+$/);
      // A curve never leaves the box around its control points.
      const numbers = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
      expect(numbers.length % 2).toBe(0);
      const xs = numbers.filter((_, i) => i % 2 === 0);
      const ys = numbers.filter((_, i) => i % 2 === 1);
      expect(Math.min(...xs)).toBeGreaterThan(view === 'front' ? 0 : BODY_W / 2);
      expect(Math.max(...xs)).toBeLessThan(view === 'front' ? BODY_W / 2 : BODY_W);
      expect(Math.min(...ys)).toBeGreaterThan(0);
      expect(Math.max(...ys)).toBeLessThan(BODY_H);
    }
  });
});
