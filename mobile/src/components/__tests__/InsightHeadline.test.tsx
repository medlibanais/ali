// The sentence is complete for tests and screen readers from the first frame,
// and the word copies on top of it are gone once the words are in.

import React from 'react';
import { StyleSheet, View, type TextStyle } from 'react-native';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import i18n from '../../i18n';
import { clearSeen, markSeen } from '../../lib/motionRecipes';
import { accentInk, colors } from '../../theme/tokens';
import InsightHeadline, { type InsightHeadlineProps } from '../InsightHeadline';
import Txt from '../Txt';

let mockFinish: () => void = () => undefined;
let mockReduceMotion = false;

jest.mock('react-native-reanimated', () => {
  const { View: MockView } = jest.requireActual('react-native');
  const { useRef } = jest.requireActual('react');
  return {
    __esModule: true,
    default: { View: MockView },
    ReduceMotion: { Never: 'never' },
    runOnJS: (fn: unknown) => fn,
    useAnimatedReaction: (_prepare: () => boolean, react: (now: boolean, before: boolean) => void) => {
      mockFinish = () => react(true, false);
    },
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => mockReduceMotion,
    useSharedValue: (value: number) => useRef({ value }).current,
    withDelay: (_delay: number, value: number) => value,
    withSpring: (value: number) => value,
    // The clock stays at 0 until mockFinish().
    withTiming: () => 0,
  };
});
jest.mock('../../theme/useTheme', () => ({ useTheme: () => undefined }));

const TEXT = 'Led by <a>Health</a>. Go on';
let renderer: TestRenderer.ReactTestRenderer | null = null;

function show(props: Partial<InsightHeadlineProps> = {}): ReactTestInstance {
  act(() => {
    renderer = TestRenderer.create(<InsightHeadline testID="headline" text={TEXT} {...props} />);
  });
  return (renderer as unknown as TestRenderer.ReactTestRenderer).root;
}

const textOf = (node: ReactTestInstance | string): string =>
  typeof node === 'string' ? node : node.children.map(textOf).join('');
const colorOf = (node: ReactTestInstance): unknown => (StyleSheet.flatten(node.props.style) as TextStyle).color;
const headline = (root: ReactTestInstance) =>
  root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'headline')[0];
/** The layer that holds the copies. */
const layers = (root: ReactTestInstance) => root.findAll((n) => n.type === View && n.props['aria-hidden'] === true);
beforeEach(() => {
  clearSeen();
  mockReduceMotion = false;
});
afterEach(async () => {
  act(() => renderer?.unmount());
  renderer = null;
  await i18n.changeLanguage('en');
});

describe('InsightHeadline', () => {
  it('is simply there without a revealKey', () => {
    const root = show();
    expect(layers(root)).toHaveLength(0);
    expect(textOf(headline(root))).toBe('Led by Health. Go on');
    const accent = headline(root).findAll((n) => typeof n.type === 'string' && colorOf(n) === accentInk());
    expect(accent.map(textOf)).toEqual(['Health']);
  });

  it('is one header with the full sentence, and the copies are hidden', () => {
    const root = show({ revealKey: 'today' });
    expect(headline(root).props).toMatchObject({ accessibilityRole: 'header', accessibilityLabel: 'Led by Health. Go on' });
    expect(textOf(headline(root))).toBe('Led by Health. Go on');
    expect(layers(root)[0].props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('holds its place invisibly while the words come in, then takes over', () => {
    const root = show({ revealKey: 'today' });
    expect(colorOf(headline(root))).toBe('transparent');
    expect(layers(root)).toHaveLength(1);
    act(() => mockFinish());
    expect(layers(root)).toHaveLength(0);
    expect(colorOf(headline(root))).toBe(colors.ink);
  });

  it('lays out the whole sentence in every copy, so no word can move', () => {
    const copies = layers(show({ revealKey: 'today' }))[0].findAllByType(Txt).map(textOf);
    // Led, by, Health., Go, on
    expect(copies).toEqual(Array(5).fill('Led by Health. Go on'));
  });

  it('plays once per session and key', () => {
    markSeen('today');
    expect(layers(show({ revealKey: 'today' }))).toHaveLength(0);
    act(() => renderer?.unmount());
    expect(layers(show({ revealKey: 'insights' }))).toHaveLength(1);
  });

  it('starts when the key arrives, so a loading sentence does not use it up', () => {
    const root = show({ text: 'Loading' });
    expect(layers(root)).toHaveLength(0);
    act(() => renderer?.update(<InsightHeadline testID="headline" text={TEXT} revealKey="today" />));
    expect(layers(root)).toHaveLength(1);
  });

  it('does not move with reduced motion', () => {
    mockReduceMotion = true;
    const moves = layers(show({ revealKey: 'today' }))[0]
      .findAll((n) => n.type === View)
      .map((n) => StyleSheet.flatten(n.props.style)?.transform)
      .filter(Boolean);
    expect(moves.length).toBeGreaterThan(0);
    for (const move of moves) expect(move).toEqual([{ translateY: 0 }]);
  });

  it('keeps French punctuation on its line', async () => {
    await i18n.changeLanguage('fr');
    expect(textOf(headline(show({ text: 'En tête : <a>la santé</a>.' })))).toBe('En tête\u00A0: la santé.');
  });
});

describe('the facts', () => {
  const line = (root: ReactTestInstance) => root.findAll((n) => n.type === View && n.props.accessible === true);

  it('are read as one line', () => {
    const [facts] = line(show({ facts: ['4 of 10 quests done', 'Health: 80'] }));
    expect(facts.props.accessibilityLabel).toBe('4 of 10 quests done. Health: 80');
    expect(textOf(facts)).toBe('/4 of 10 quests done/Health: 80');
  });

  it('are left out when unset, and keep their place while loading', () => {
    expect(textOf(show())).toBe('Led by Health. Go on');
    act(() => renderer?.unmount());
    const root = show({ facts: [] });
    expect(line(root)).toHaveLength(0);
    expect(textOf(root)).toBe('Led by Health. Go on ');
  });
});
