// The card that every dashboard panel uses: what is pressable, what color it
// takes, and which number a header shows.

import React from 'react';
import { Image, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import { THEMES, type ThemeId } from '../../theme/themes';
import { applyThemeColors, glassColors } from '../../theme/tokens';
import CardHeader from '../CardHeader';
import GlassCard from '../GlassCard';
import { PressableScale } from '../Motion';

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => true,
    useSharedValue: (value: number) => ({ value }),
    withSpring: (value: number) => value,
  };
});
jest.mock('../../theme/useTheme', () => ({ useTheme: () => undefined }));

let renderer: TestRenderer.ReactTestRenderer | null = null;

function mount(element: React.ReactElement): ReactTestInstance {
  act(() => {
    renderer = TestRenderer.create(element);
  });
  return (renderer as unknown as TestRenderer.ReactTestRenderer).root;
}

const setTheme = (id: ThemeId) => applyThemeColors(THEMES[id].colors);
const flat = (style: unknown): ViewStyle => StyleSheet.flatten(style as ViewStyle);
const texts = (root: ReactTestInstance): unknown[] => root.findAllByType(Text).map((n) => n.props.children);
const card = (root: ReactTestInstance): ViewStyle =>
  flat(root.findAll((n) => n.type === View && n.props.testID === 'card')[0].props.style);

beforeEach(() => setTheme('dusk'));
afterEach(() => {
  act(() => renderer?.unmount());
  renderer = null;
});

describe('GlassCard', () => {
  it('is a plain panel without onPress', () => {
    const root = mount(
      <GlassCard testID="card" style={{ marginTop: 5 }}>
        <Text>Hi</Text>
      </GlassCard>,
    );
    expect(root.findAllByType(PressableScale)).toHaveLength(0);
    // No elevation: Android would draw a grey box behind the glass.
    expect(card(root)).toMatchObject({ backgroundColor: glassColors().fill, borderRadius: 22, borderWidth: 1, elevation: 0, marginTop: 5 });
  });

  it('gives the hero a clearer fill', () => {
    const root = mount(
      <GlassCard testID="card" variant="hero">
        <Text>Hi</Text>
      </GlassCard>,
    );
    expect(card(root).backgroundColor).toBe(glassColors().hero);
  });

  it('is a labelled button with onPress, and changes color while pressed', () => {
    const onPress = jest.fn();
    const root = mount(
      <GlassCard onPress={onPress} accessibilityLabel="Open streak" style={{ flex: 1, margin: 3, paddingTop: 7 }}>
        <Text>Hi</Text>
      </GlassCard>,
    );
    const { props } = root.findByType(PressableScale);
    expect(props).toMatchObject({ accessibilityRole: 'button', accessibilityLabel: 'Open streak' });
    act(() => props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(flat(props.style({ pressed: false })).backgroundColor).toBe(glassColors().fill);
    expect(flat(props.style({ pressed: true })).backgroundColor).toBe(glassColors().pressed);
    // The touch area takes the place in the row, the glass keeps the padding.
    expect(flat(props.outerStyle)).toEqual({ flex: 1, margin: 3 });
    expect(flat(props.style({ pressed: false }))).toMatchObject({ flexGrow: 1, paddingTop: 7 });
    expect(flat(props.style({ pressed: false })).margin).toBeUndefined();
  });

  it('requires a label when it can be pressed', () => {
    // @ts-expect-error onPress without accessibilityLabel
    const element = <GlassCard onPress={() => undefined}>x</GlassCard>;
    expect(element).toBeTruthy();
  });

  it('draws the falloff on dark glass only', () => {
    const images = (id: ThemeId) => {
      setTheme(id);
      const count = mount(
        <GlassCard>
          <Text>Hi</Text>
        </GlassCard>,
      ).findAllByType(Image).length;
      act(() => renderer?.unmount());
      return count;
    };
    expect(images('dusk')).toBe(2);
    expect(images('parchment')).toBe(1);
  });
});

describe('CardHeader', () => {
  it('shows title, chip, number, unit and note', () => {
    const root = mount(<CardHeader title="Streak" chip="28 days" value="1,240" unit="XP" note="Best 9" />);
    expect(texts(root)).toEqual(['Streak', '28 days', '1,240', 'XP', 'Best 9']);
    expect(root.findAll((n) => n.type === Text && n.props.accessibilityRole === 'header')).toHaveLength(1);
  });

  it('is only the title row without a value', () => {
    expect(texts(mount(<CardHeader title="Streak" unit="XP" />))).toEqual(['Streak']);
  });

  it('shows a real zero', () => {
    expect(texts(mount(<CardHeader title="Streak" value="0" />))).toEqual(['Streak', '0']);
  });

  it('takes an element as the number and as the end side', () => {
    const root = mount(
      <CardHeader title="Streak" chip="Week" value={<Text>12</Text>} right={<Text>Total</Text>} />,
    );
    expect(texts(root)).toEqual(['Streak', 'Total', '12']);
  });
});
