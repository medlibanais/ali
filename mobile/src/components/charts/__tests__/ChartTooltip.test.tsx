// Where the tooltip goes, when it moves, and what a screen reader hears.

import React from 'react';
import { StyleSheet, Text, type ViewStyle } from 'react-native';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import ChartTooltip, { placeTooltip, SPEAK_AFTER, tooltipText, type ChartTooltipProps } from '../ChartTooltip';

let mockReduceMotion = false;
let mockLanguage = 'en';
const mockSpring = jest.fn();
const mockTiming = jest.fn();

// Animations land at once and are noted down.
jest.mock('react-native-reanimated', () => {
  const { useState } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    ReduceMotion: { Never: 'never' },
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => mockReduceMotion,
    useSharedValue: (value: number) => useState(() => ({ value }))[0],
    withDelay: (_delay: number, run: number) => run,
    withSpring: (to: number) => {
      mockSpring(to);
      return to;
    },
    withTiming: (to: number) => {
      mockTiming(to);
      return to;
    },
  };
});
jest.mock('react-i18next', () => ({
  // theme/tokens loads src/i18n, which needs the rest of the module.
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: mockLanguage } }),
}));
jest.mock('../../../theme/useTheme', () => ({ useTheme: () => undefined }));

const BOUNDS = { width: 300, height: 190 };
const SIZE = { width: 140, height: 64 };
const PROPS: ChartTooltipProps = { title: 'Health', label: 'Score', value: '82', color: 'red', x: 150, y: 120, bounds: BOUNDS };

let renderer: TestRenderer.ReactTestRenderer;
const first = (test: (n: ReactTestInstance) => boolean) => renderer.root.findAll(test)[0];
const region = () => first((n) => n.props.accessibilityLiveRegion === 'polite').props;
const place = () => first((n) => typeof n.props.onLayout === 'function').props;
const bubble = (): ViewStyle => StyleSheet.flatten(first((n) => n.props['aria-hidden'] === true).props.style);

function mount(props: Partial<ChartTooltipProps> = {}) {
  act(() => {
    renderer = TestRenderer.create(<ChartTooltip {...PROPS} {...props} />);
  });
}
function update(props: Partial<ChartTooltipProps>) {
  act(() => renderer.update(<ChartTooltip {...PROPS} {...props} />));
}
function layout(size = SIZE) {
  act(() => place().onLayout({ nativeEvent: { layout: { x: 0, y: 0, ...size } } }));
}
const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

beforeEach(() => {
  jest.useFakeTimers();
  mockReduceMotion = false;
  mockLanguage = 'en';
  mockSpring.mockClear();
  mockTiming.mockClear();
});
afterEach(() => {
  act(() => renderer?.unmount());
  jest.useRealTimers();
});

describe('placeTooltip', () => {
  it('sits centered above the point, clear of the finger', () => {
    expect(placeTooltip({ x: 150, y: 120 }, SIZE, BOUNDS)).toEqual({ left: 80, top: 42, below: false });
  });

  it('stays inside at the left and right edge', () => {
    expect(placeTooltip({ x: 4, y: 120 }, SIZE, BOUNDS).left).toBe(0);
    expect(placeTooltip({ x: 296, y: 120 }, SIZE, BOUNDS).left).toBe(160);
  });

  it('starts at the left edge when it is as wide as the parent or wider', () => {
    expect(placeTooltip({ x: 80, y: 120 }, { width: 170, height: 64 }, { width: 160, height: 300 }).left).toBe(0);
  });

  it('may rise over the card header', () => {
    expect(placeTooltip({ x: 150, y: 12 }, SIZE, BOUNDS)).toMatchObject({ top: -66, below: false });
  });

  it('flips below when the header is too short for it', () => {
    expect(placeTooltip({ x: 150, y: 12 }, { width: 140, height: 110 }, BOUNDS)).toMatchObject({ top: 26, below: true });
  });

  it('stays at the top limit when neither side has room', () => {
    expect(placeTooltip({ x: 150, y: 12 }, { width: 140, height: 110 }, { width: 300, height: 60 })).toMatchObject({
      top: -96,
      below: false,
    });
  });
});

describe('motion', () => {
  it('waits for its size, then springs in from the point', () => {
    mount({ x: 290 });
    expect(bubble().opacity).toBe(0);
    expect(mockSpring).not.toHaveBeenCalled();
    layout();
    // Only the entrance: the first place is set, not travelled to.
    expect(mockSpring.mock.calls).toEqual([[1]]);
    update({ x: 290 });
    expect(bubble().opacity).toBe(1);
    expect(bubble().transformOrigin).toBe('130px 100%');
    expect(StyleSheet.flatten(place().style).transform).toEqual([{ translateX: 160 }, { translateY: 42 }]);
  });

  it('glides to a new point without a second entrance', () => {
    mount();
    layout();
    mockSpring.mockClear();
    update({ x: 200, y: 140, value: '64' });
    expect(mockSpring.mock.calls).toEqual([[130], [62]]);
  });

  it('does not move again when only the value changes', () => {
    mount();
    layout();
    mockSpring.mockClear();
    update({ value: '64' });
    layout();
    expect(mockSpring).not.toHaveBeenCalled();
  });

  it('only fades with reduced motion', () => {
    mockReduceMotion = true;
    mount();
    expect(bubble().transform).toEqual([{ translateY: 0 }, { scale: 1 }]);
    layout();
    update({ x: 200 });
    expect(mockSpring).not.toHaveBeenCalled();
    expect(mockTiming.mock.calls).toEqual([[1]]);
    update({ x: 200, value: '64' });
    expect(StyleSheet.flatten(place().style).transform).toEqual([{ translateX: 130 }, { translateY: 42 }]);
  });
});

describe('content', () => {
  const texts = () => renderer.root.findAllByType(Text).map((n) => n.props.children);

  it('shows title, label, value and note in this order', () => {
    mount({ note: '5 days above 70' });
    expect(texts()).toEqual(['Health', 'Score', '82', '5 days above 70']);
  });

  it('leaves out the dot, label and note that are not given', () => {
    mount({ label: undefined, color: undefined });
    expect(texts()).toEqual(['Health', '82']);
    expect(renderer.root.findAll((n) => StyleSheet.flatten(n.props.style)?.backgroundColor === 'red')).toHaveLength(0);
  });

  it('mirrors the text in Arabic but not the place', () => {
    mockLanguage = 'ar';
    mount({ x: 4 });
    layout();
    update({ x: 4 });
    expect(bubble().direction).toBe('rtl');
    expect(StyleSheet.flatten(place().style)).toMatchObject({ left: 0, transform: [{ translateX: 0 }, { translateY: 42 }] });
  });
});

describe('screen reader', () => {
  it('joins what is there', () => {
    expect(tooltipText({ title: 'Health', label: 'Score', value: '82', note: '5 days above 70' })).toBe(
      'Health, Score, 82, 5 days above 70',
    );
    expect(tooltipText({ title: 'Dec 18', value: 'No data' })).toBe('Dec 18, No data');
  });

  it('names the point only once the region is on screen', () => {
    mount();
    expect(region().accessibilityLabel).toBeUndefined();
    wait(SPEAK_AFTER);
    expect(region()).toMatchObject({ accessible: true, accessibilityLabel: 'Health, Score, 82' });
  });

  it('is silent during a drag and reads the point where it rests', () => {
    mount({ title: 'Dec 1' });
    wait(SPEAK_AFTER);
    for (const title of ['Dec 2', 'Dec 3', 'Dec 4']) {
      update({ title });
      wait(SPEAK_AFTER / 2);
      expect(region().accessibilityLabel).toBe('Dec 1, Score, 82');
    }
    wait(SPEAK_AFTER);
    expect(region().accessibilityLabel).toBe('Dec 4, Score, 82');
  });
});
