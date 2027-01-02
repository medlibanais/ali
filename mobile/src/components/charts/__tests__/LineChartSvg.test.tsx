// What the line chart draws for full, broken, short and empty months, and
// what it does under a finger.

import React from 'react';
import { Text, View, type GestureResponderEvent } from 'react-native';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import { clearSeen } from '../../../lib/motionRecipes';
import type { ChartTooltipProps } from '../ChartTooltip';
import LineChartSvg, { type ChartPoint, type LineChartSvgProps } from '../LineChartSvg';

const mockTiming = jest.fn();
let mockOutside: { active: boolean; close: () => void } = { active: false, close: () => undefined };

jest.mock('react-native-reanimated', () => {
  const { useState } = jest.requireActual('react');
  const { View: Box } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View: Box },
    ReduceMotion: { Never: 'never' },
    useAnimatedReaction: () => undefined,
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => false,
    useSharedValue: (value: number) => useState(() => ({ value }))[0],
    withDelay: (_delay: number, run: number) => run,
    withSpring: (to: number) => to,
    withTiming: (to: number, config: { duration: number }) => {
      mockTiming(config.duration);
      return to;
    },
  };
});
jest.mock('react-native-svg', () => {
  const { View: Box } = jest.requireActual('react-native');
  const names = ['Circle', 'Defs', 'Line', 'LinearGradient', 'Mask', 'Path', 'Rect', 'Stop'];
  const shape = (kind: string) => (props: object) => <Box {...props} kind={kind} />;
  return { __esModule: true, default: Box, ...Object.fromEntries(names.map((n) => [n, shape(n)])) };
});
jest.mock('react-i18next', () => ({
  // theme/tokens loads src/i18n, which needs the rest of the module.
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({ i18n: { language: 'en' } }),
}));
jest.mock('../../../theme/useTheme', () => ({ useTheme: () => undefined }));
jest.mock('../../../lib/haptics', () => ({ playHaptic: jest.fn() }));
jest.mock('../../../lib/tapOutside', () => ({
  useTapOutside: (_ref: object, active: boolean, close: () => void) => {
    mockOutside = { active, close };
  },
}));
jest.mock('../ChartTooltip', () => ({ __esModule: true, default: () => null }));

// eslint-disable-next-line import/first
import ChartTooltip from '../ChartTooltip';

const WIDTH = 300;
const month = (values: (number | null)[]): ChartPoint[] =>
  values.map((value, i) => ({ value, label: `D${i + 1}`, title: `Day ${i + 1}` }));
const format = (v: number | null) => (v === null ? 'No data' : `${v} of 100`);

let renderer: TestRenderer.ReactTestRenderer;
const element = (data: ChartPoint[], props: Partial<LineChartSvgProps> = {}) => (
  <LineChartSvg testID="line" data={data} accessibilityLabel="Life score" formatValue={format} {...props} />
);
function mount(values: (number | null)[], props: Partial<LineChartSvgProps> = {}) {
  act(() => {
    renderer = TestRenderer.create(element(month(values), props));
  });
  const root = renderer.root.findAll((n) => n.type === View && n.props.testID === 'line')[0];
  act(() => root.props.onLayout({ nativeEvent: { layout: { width: WIDTH, height: 190 } } }));
}
const shapes = (kind: string): ReactTestInstance[] => renderer.root.findAll((n) => n.type === View && n.props.kind === kind);
const paths = () => shapes('Path').map((n) => String(n.props.d));
const texts = () => renderer.root.findAllByType(Text).map((n) => n.props.children);
const surface = () => renderer.root.findAll((n) => n.type === View && n.props.accessibilityRole === 'adjustable')[0].props;
const tooltip = () => renderer.root.findAllByType(ChartTooltip)[0]?.props as ChartTooltipProps | undefined;
const tap = (locationX: number) => {
  const e = { nativeEvent: { locationX } } as unknown as GestureResponderEvent;
  act(() => surface().onResponderGrant(e));
  act(() => surface().onResponderRelease(e));
};

beforeEach(() => {
  clearSeen();
  mockTiming.mockClear();
});
afterEach(() => act(() => renderer.unmount()));

describe('what is drawn', () => {
  it.each(Array.from({ length: 28 }, (_, i) => i + 1))('%i days without a broken number', (days) => {
    mount(Array.from({ length: days }, (_, i) => (i * 37) % 101));
    expect(JSON.stringify(shapes('Path').concat(shapes('Circle')).map((n) => n.props))).not.toMatch(/NaN|null|Infinity/);
    expect(texts()).toContain('D1');
    expect(texts()).toContain(`D${days}`);
  });

  it('one line per run of days, a dot for a lone day and a hint over the gaps', () => {
    mount([60, 62, null, 70, null, null, 65, 66]);
    const [area, gaps, line] = paths();
    expect(area.match(/Z/g)).toHaveLength(2);
    expect(gaps.match(/M/g)).toHaveLength(2);
    expect(line.match(/M/g)).toHaveLength(2);
    expect(shapes('Circle')).toHaveLength(1);
  });

  it('three dates and the range of the axis', () => {
    mount([60, 62, 64, 66, 68]);
    expect(texts()).toEqual(['50', '60', '70', 'D1', 'D3', 'D5']);
  });

  it('a lone first day in the middle, as a dot', () => {
    mount([50]);
    expect(paths()).toEqual([]);
    expect(shapes('Circle')).toHaveLength(1);
  });

  it.each([[[]], [[null, null, null]]])('"No data" without any value, and nothing to pick', (values) => {
    mount(values);
    expect(texts()).toContain('No data');
    expect(paths()).toEqual([]);
    tap(150);
    expect(tooltip()).toBeUndefined();
  });

  it('a second line when asked', () => {
    mount([60, 62], { compare: { values: [70, null], label: 'Last month' } });
    tap(32);
    expect(tooltip()?.note).toBe('Last month: 70 of 100');
    tap(WIDTH);
    expect(tooltip()?.note).toBe('Last month: No data');
  });
});

describe('the draw-in', () => {
  it('plays once: not again for a new score, and short for a second visit', () => {
    mount([60, 62], { revealKey: 'test.line' });
    expect(mockTiming.mock.calls).toEqual([[700]]);
    act(() => renderer.update(element(month([60, 75]), { revealKey: 'test.line' })));
    expect(mockTiming).toHaveBeenCalledTimes(1);
    act(() => renderer.unmount());
    mount([60, 75], { revealKey: 'test.line' });
    expect(mockTiming.mock.calls).toEqual([[700], [240]]);
  });
});

describe('reading a day', () => {
  it('opens the tooltip on the nearest day with data, and a tap outside closes it', () => {
    mount([60, null, null, null, 70], { seriesLabel: 'Score' });
    expect(mockOutside.active).toBe(false);
    // Over the gap, closer to the last day.
    tap(200);
    expect(tooltip()).toMatchObject({
      title: 'Day 5',
      label: 'Score',
      value: '70 of 100',
      bounds: { width: WIDTH, height: 190 },
    });
    expect(mockOutside.active).toBe(true);
    act(() => mockOutside.close());
    expect(tooltip()).toBeUndefined();
  });

  it('is one adjustable element that starts on the newest known day', () => {
    mount([60, 64, null]);
    expect(surface()).toMatchObject({ accessible: true, accessibilityLabel: 'Life score', 'aria-valuetext': 'Day 2: 64 of 100' });
    act(() => surface().onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    expect(tooltip()?.title).toBe('Day 1');
  });
});
