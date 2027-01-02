// What the bar chart shows, moves and says. The maths is in barScale.test.ts.

import React from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import TestRenderer, { act } from 'react-test-renderer';
import { StyleSheet, type AccessibilityActionEvent, type GestureResponderEvent, type ViewProps } from 'react-native';
import themeReducer from '../../../store/slices/themeSlice';
import type { ChartTooltipProps } from '../ChartTooltip';
import { pastAverage, ZERO_LINE, type BarPoint } from '../barScale';

const mockPlayTo = jest.fn((target: number) => target);
const mockOutside: { active: boolean; close: () => void } = { active: false, close: () => undefined };

jest.mock('../../../lib/supabase', () => ({ supabase: {} }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../lib/haptics', () => ({ playHaptic: () => undefined }));
jest.mock('../../../lib/tapOutside', () => ({
  useTapOutside: (_ref: unknown, active: boolean, close: () => void) => {
    mockOutside.active = active;
    mockOutside.close = close;
  },
}));
jest.mock('../../../lib/useReveal', () => ({
  playTo: (target: number) => mockPlayTo(target),
  useGroupReveal: () => ({ visit: 'first', form: { duration: 420, step: 40, total: 700 }, clock: { value: 1 } }),
}));
jest.mock('../ChartTooltip', () => ({ __esModule: true, default: () => null }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: () => null, Line: () => null }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const { useRef } = jest.requireActual('react');
  return {
    __esModule: true,
    default: { View },
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => false,
    useSharedValue: (value: unknown) => useRef({ value }).current,
  };
});

/* eslint-disable import/first */
import BarChartSvg from '../BarChartSvg';
import ChartTooltip from '../ChartTooltip';
/* eslint-enable import/first */

const WIDTH = 294;
const DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const week = (...values: (number | null)[]): BarPoint[] =>
  values.map((value, i) => ({ label: DAYS[i], title: `${DAYS[i]}, full`, value }));
const WEEK = week(120, null, 0, 85, 150, 60, 40);

let renderer: TestRenderer.ReactTestRenderer;
const store = configureStore({ reducer: { theme: themeReducer } });

const chart = (data: BarPoint[], reference?: { value: number; label: string }) => (
  <Provider store={store}>
    <BarChartSvg
      testID="xp"
      data={data}
      reference={reference}
      tooltipLabel="Weekly XP"
      accessibilityLabel="XP per day"
      formatValue={(v) => (v === null ? 'No data' : `${v} XP`)}
    />
  </Provider>
);

function render(data: BarPoint[], reference?: { value: number; label: string }) {
  act(() => {
    renderer = TestRenderer.create(chart(data, reference));
  });
  const box = renderer.root.find((n) => typeof n.type === 'string' && Boolean(n.props.onLayout));
  act(() => box.props.onLayout({ nativeEvent: { layout: { width: WIDTH, height: 150 } } }));
}

const hosts = (test: (style: Record<string, unknown>) => boolean) =>
  renderer.root.findAll((n) => typeof n.type === 'string' && test(StyleSheet.flatten(n.props.style) ?? {}));
const bars = () =>
  hosts((s) => s.borderTopLeftRadius === 4).map((n) => {
    const style = StyleSheet.flatten(n.props.style);
    return { color: style.backgroundColor as string, height: style.height - style.transform[0].translateY };
  });
const texts = () =>
  renderer.root.findAll((n) => (n.type as unknown) === 'Text').map((n) => [n.props.children].flat().join(''));
const surface = (): ViewProps =>
  renderer.root.find((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'adjustable').props;
const tooltip = () => renderer.root.findAllByType(ChartTooltip).map((n) => n.props as ChartTooltipProps);
const tap = (bar: number) => {
  const event = {
    nativeEvent: { locationX: (WIDTH / 7) * (bar + 0.5), pageX: 0, pageY: 0 },
  } as unknown as GestureResponderEvent;
  act(() => surface().onResponderGrant?.(event));
  act(() => surface().onResponderRelease?.(event));
};

beforeEach(() => mockPlayTo.mockClear());
afterEach(() => act(() => renderer.unmount()));

it('makes only the current bar brighter, then the open one', () => {
  render(WEEK);
  const at = () => bars().map((b) => b.color);
  const [calm] = at();
  const bright = at()[6];
  expect(bright).not.toBe(calm);
  expect(at().filter((c) => c === bright)).toHaveLength(1);
  tap(3);
  expect(at()[3]).toBe(bright);
  expect(at()[6]).toBe(calm);
});

it('shows a tick for no data, a thin line for zero, and a value for the rest', () => {
  render(WEEK);
  expect(bars()[1].height).toBe(0);
  expect(bars()[2].height).toBe(ZERO_LINE);
  expect(hosts((s) => s.width === 2 && s.height === 5)).toHaveLength(1);
  expect(texts()).toEqual(['120', '0', '85', '150', '60', '40', ...DAYS]);
});

it('draws a week of zeros and a single bar', () => {
  render(week(0, 0, 0));
  expect(bars().map((b) => b.height)).toEqual([ZERO_LINE, ZERO_LINE, ZERO_LINE]);
  act(() => renderer.update(chart(week(80))));
  expect(bars()).toHaveLength(1);
});

it('moves only the bar whose value changed', () => {
  render(WEEK);
  act(() => renderer.update(chart(week(120, null, 0, 85, 150, 60, 70))));
  // The bar and the value that rides on it.
  expect(mockPlayTo).toHaveBeenCalledTimes(2);
});

it('moves all bars when the new value needs a taller scale', () => {
  render(WEEK);
  act(() => renderer.update(chart(week(120, null, 0, 85, 150, 60, 300))));
  expect(mockPlayTo.mock.calls.length).toBeGreaterThan(2);
});

it('opens the tooltip on the bar and closes it on a tap outside', () => {
  render(WEEK);
  expect(mockOutside.active).toBe(false);
  tap(0);
  expect(tooltip()).toHaveLength(1);
  expect(tooltip()[0]).toMatchObject({ title: 'Sat, full', label: 'Weekly XP', value: '120 XP', x: WIDTH / 14 });
  // The bubble says it now.
  expect(texts()).not.toContain('120');
  expect(mockOutside.active).toBe(true);
  act(() => mockOutside.close());
  expect(tooltip()).toHaveLength(0);
});

it('says "No data" for a day without data, never 0', () => {
  render(WEEK);
  tap(1);
  expect(tooltip()[0]).toMatchObject({ value: 'No data', color: undefined });
});

it('is one element for screen readers, with the average and the current bar', () => {
  render(WEEK, { value: pastAverage(WEEK) ?? 0, label: 'Past average: 83 XP' });
  expect(surface().accessibilityLabel).toBe('XP per day. Past average: 83 XP');
  expect(surface()['aria-valuetext']).toBe('Fri, full: 40 XP');
  const action = { nativeEvent: { actionName: 'decrement' } } as unknown as AccessibilityActionEvent;
  act(() => surface().onAccessibilityAction?.(action));
  expect(surface()['aria-valuetext']).toBe('Thu, full: 60 XP');
  expect(renderer.root.findAll((n) => typeof n.type === 'string' && n.props.accessible === true)).toHaveLength(1);
});
