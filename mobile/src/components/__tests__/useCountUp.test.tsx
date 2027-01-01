// The big number counts up once, rolls from old to new, and always ends on the
// real value. What a screen reader or a test reads is never a number on the way.

import React from 'react';
import { Platform, StyleSheet, Text, TextInput, View, type TextStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import i18n from '../../i18n';
import { clearSeen } from '../../lib/motionRecipes';
import { THEMES, type ThemeId } from '../../theme/themes';
import { applyThemeColors } from '../../theme/tokens';
import BigNumber, { type BigNumberProps } from '../BigNumber';
import StatTile from '../StatTile';

let mockReduceMotion = false;

interface MockRun {
  to: number;
  duration: number;
  easing: (t: number) => number;
}

// Shared values that follow the (fake) clock, so a test can look at any moment
// of an animation. A text field's animated `text` is worked out when read.
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual('react');
  const { View: MockView } = jest.requireActual('react-native');
  class Shared {
    private from: number;
    private run: MockRun | null = null;
    private start = 0;
    constructor(initial: number) {
      this.from = initial;
    }
    get value(): number {
      if (!this.run) return this.from;
      const t = (Date.now() - this.start) / this.run.duration;
      return t >= 1 ? this.run.to : this.from + (this.run.to - this.from) * this.run.easing(t);
    }
    set value(next: number | MockRun) {
      this.from = typeof next === 'number' ? next : this.value;
      this.run = typeof next === 'number' ? null : next;
      this.start = Date.now();
    }
  }
  return {
    __esModule: true,
    default: {
      View: MockView,
      createAnimatedComponent: (component: unknown) => component,
      addWhitelistedNativeProps: jest.fn(),
    },
    ReduceMotion: { Never: 'never' },
    useReducedMotion: () => mockReduceMotion,
    useSharedValue: (initial: number) => {
      const ref = useRef(null);
      if (ref.current === null) ref.current = new Shared(initial);
      return ref.current;
    },
    useAnimatedProps: (updater: () => { text: string }) => ({
      get text() {
        return updater().text;
      },
    }),
    withTiming: (to: number, config: object) => ({ to, ...config }),
    withDelay: (_ms: number, run: MockRun) => run,
    withSpring: (to: number) => to,
  };
});
jest.mock('../../theme/useTheme', () => ({ useTheme: () => undefined }));
jest.mock('../Motion', () => {
  const { Pressable } = jest.requireActual('react-native');
  return { PressableScale: Pressable };
});

const wait = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

let open: TestRenderer.ReactTestRenderer[] = [];

function mount(element: React.ReactElement) {
  let tree: TestRenderer.ReactTestRenderer | null = null;
  act(() => {
    tree = TestRenderer.create(element);
  });
  const renderer = tree as unknown as TestRenderer.ReactTestRenderer;
  open.push(renderer);
  return {
    root: renderer.root,
    update: (next: React.ReactElement) => act(() => renderer.update(next)),
  };
}

const big = (value: number | null, props: Partial<BigNumberProps> = {}) => (
  <BigNumber testID="n" value={value} {...props} />
);
const texts = (root: ReactTestInstance): unknown[] => root.findAllByType(Text).map((n) => n.props.children);
const field = (root: ReactTestInstance): ReactTestInstance | undefined => root.findAllByType(TextInput)[0];
/** The number on the way, or null when the number stands still. */
const rolling = (root: ReactTestInstance): string | null => field(root)?.props.animatedProps.text ?? null;
const number = (root: ReactTestInstance) => root.findAll((n) => n.type === Text && n.props.testID === 'n')[0];
const look = (node: ReactTestInstance): TextStyle => StyleSheet.flatten(node.props.style as TextStyle);

beforeEach(() => {
  jest.useFakeTimers();
  mockReduceMotion = false;
  clearSeen();
  applyThemeColors(THEMES.dusk.colors);
});
afterEach(async () => {
  act(() => open.forEach((r) => r.unmount()));
  open = [];
  jest.restoreAllMocks();
  jest.useRealTimers();
  if (i18n.language !== 'en') await i18n.changeLanguage('en');
});

describe('BigNumber', () => {
  it('tells Android to accept text from the UI thread', () => {
    expect(Animated.addWhitelistedNativeProps).toHaveBeenCalledWith({ text: true });
  });

  it('counts from 0 to the first value', () => {
    const { root } = mount(big(1420));
    expect(rolling(root)).toBe('0');
    wait(300);
    const midway = Number(rolling(root)?.replace(',', ''));
    expect(midway).toBeGreaterThan(0);
    expect(midway).toBeLessThan(1420);
    wait(1000);
    expect(rolling(root)).toBeNull();
    expect(texts(root)).toEqual(['1,420']);
  });

  it('keeps the real number and its width in place while it counts', () => {
    const { root } = mount(big(1420));
    wait(200);
    expect(number(root).props.children).toBe('1,420');
    // Transparent, not opacity 0, which Android hides from screen readers.
    expect(look(number(root))).toMatchObject({ color: 'transparent' });
    expect(look(number(root)).opacity).toBeUndefined();
    wait(1000);
    expect(look(number(root)).color).not.toBe('transparent');
  });

  it('never offers the moving number as a text field', () => {
    const { root } = mount(big(5));
    expect(field(root)?.props).toMatchObject({ editable: false, focusable: false, accessible: false });
    const cover = root.findAll((n) => n.type === View && n.props.pointerEvents === 'none')[0];
    expect(cover.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(cover.findAllByType(TextInput)).toHaveLength(1);
  });

  it('shows a real 0, and saves the entrance for the first real number', () => {
    const { root, update } = mount(big(0));
    expect(rolling(root)).toBeNull();
    expect(texts(root)).toEqual(['0']);
    wait(1000);
    update(big(100));
    expect(rolling(root)).toBe('0');
    wait(500);
    expect(rolling(root)).not.toBe('100');
    wait(500);
    expect(texts(root)).toEqual(['100']);
  });

  it('rolls up from the old to the new value', () => {
    const { root, update } = mount(big(40));
    wait(1000);
    update(big(60));
    expect(rolling(root)).toBe('40');
    wait(120);
    expect(Number(rolling(root))).toBeGreaterThan(40);
    expect(Number(rolling(root))).toBeLessThan(60);
    wait(1000);
    expect(texts(root)).toEqual(['60']);
  });

  it('rolls down, and holds the width of the longer number until it rests', () => {
    const { root, update } = mount(big(100));
    wait(1000);
    update(big(-5));
    expect(rolling(root)).toBe('100');
    expect(texts(root)).toEqual(['-5', '100']);
    wait(120);
    expect(Number(rolling(root))).toBeLessThan(100);
    expect(Number(rolling(root))).toBeGreaterThan(-5);
    wait(1000);
    expect(texts(root)).toEqual(['-5']);
  });

  it('compares widths, not lengths: an Arabic -5 has an invisible mark', async () => {
    await act(async () => {
      await i18n.changeLanguage('ar');
    });
    const { root, update } = mount(big(100));
    wait(1000);
    update(big(-5));
    expect(texts(root)).toEqual(['\u200E-5', '100']);
  });

  it('goes on from where it is when the value changes while it counts', () => {
    const { root, update } = mount(big(100));
    wait(300);
    const before = Number(rolling(root));
    const start = field(root)?.props.defaultValue;
    update(big(40));
    expect(Number(rolling(root))).toBe(before);
    // A new text from React would overwrite the running number.
    expect(field(root)?.props.defaultValue).toBe(start);
    wait(1000);
    expect(rolling(root)).toBeNull();
    expect(texts(root)).toEqual(['40']);
  });

  it('counts up once per session under one name', () => {
    mount(big(64, { revealKey: 'today.score' }));
    wait(1000);
    const { root } = mount(big(64, { revealKey: 'today.score' }));
    expect(rolling(root)).toBeNull();
    expect(texts(root)).toEqual(['64']);
  });

  it('says "No data" for null and for a broken number, never 0', () => {
    const { root, update } = mount(big(null));
    expect(texts(root)).toEqual(['No data']);
    // The testID marks a real number only.
    expect(number(root)).toBeUndefined();
    update(big(NaN));
    expect(texts(root)).toEqual(['No data']);
    update(big(8));
    wait(1000);
    expect(texts(root)).toEqual(['8']);
  });

  it('never moves with reduced motion', () => {
    mockReduceMotion = true;
    const { root, update } = mount(big(7));
    expect(rolling(root)).toBeNull();
    expect(texts(root)).toEqual(['7']);
    update(big(9));
    expect(rolling(root)).toBeNull();
    expect(texts(root)).toEqual(['9']);
  });

  it('never moves with animate={false}', () => {
    const { root, update } = mount(big(1420, { animate: false }));
    expect(rolling(root)).toBeNull();
    expect(number(root).props.children).toBe('1,420');
    update(big(1430, { animate: false }));
    expect(rolling(root)).toBeNull();
    expect(number(root).props.children).toBe('1,430');
  });

  it('shows the final number at once on web', () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const { root } = mount(big(1420));
    expect(rolling(root)).toBeNull();
    expect(texts(root)).toEqual(['1,420']);
  });

  it('does not count where the full size does not fit', () => {
    const { root } = mount(big(1420));
    const layout = (width: number) => {
      const box = root.findAll((n) => n.type === View && n.props.onLayout !== undefined)[0];
      act(() => box.props.onLayout({ nativeEvent: { layout: { width } } }));
    };
    layout(160);
    expect(rolling(root)).toBe('0');
    layout(90);
    expect(rolling(root)).toBeNull();
    expect(look(number(root)).color).not.toBe('transparent');
  });

  it.each<[ThemeId, string]>([
    ['dusk', 'en'],
    ['neon', 'fr'],
    ['parchment', 'ar'],
  ])('looks the same moving and still: %s, %s', async (theme, language) => {
    applyThemeColors(THEMES[theme].colors);
    await act(async () => {
      await i18n.changeLanguage(language);
    });
    for (const size of ['stat', 'statSmall'] as const) {
      const { root } = mount(big(1420, { size }));
      const input = field(root) as ReactTestInstance;
      const moving = look(input);
      const scale = input.props.maxFontSizeMultiplier;
      wait(1000);
      const still = look(number(root));
      for (const key of ['fontFamily', 'fontSize', 'lineHeight', 'letterSpacing', 'fontVariant', 'color'] as const) {
        expect([key, moving[key]]).toEqual([key, still[key]]);
      }
      expect(scale).toBe(number(root).props.maxFontSizeMultiplier);
      // Android adds its own padding to a text field.
      expect(moving.padding).toBe(0);
    }
  });
});

describe('StatTile', () => {
  const press = () => undefined;
  const tile = (value: number | null) => (
    <StatTile label="Streak" value={value} unit="days" accessibilityLabel="Streak: x" onPress={value ? press : undefined} />
  );

  it('does not count again when it becomes pressable and back', () => {
    const { root, update } = mount(tile(0));
    update(tile(1));
    wait(1000);
    expect(texts(root)).toEqual(['Streak', '1', 'days']);
    update(tile(0));
    expect(rolling(root)).toBeNull();
    expect(texts(root)).toEqual(['Streak', '0', 'days']);
    update(tile(1));
    expect(rolling(root)).toBeNull();
    expect(texts(root)).toEqual(['Streak', '1', 'days']);
  });

  it('puts no unit after "No data"', () => {
    expect(texts(mount(tile(null)).root)).toEqual(['Streak', 'No data']);
  });

  it('draws no number of its own without a value', () => {
    const { root } = mount(
      <StatTile label="Score" unit="points" accessibilityLabel="Score: 64">
        <Text>64</Text>
      </StatTile>,
    );
    expect(texts(root)).toEqual(['Score', '64']);
    expect(root.findAll((n) => n.type === View && n.props.accessibilityLabel === 'Score: 64')).toHaveLength(1);
  });
});
