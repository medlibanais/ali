// The sky behind every screen, and the scroll position Screen shares with the
// sky and the dock.

import React from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import TestRenderer, { act } from 'react-test-renderer';
import { Dimensions, Image, RefreshControl, StyleSheet, Text } from 'react-native';
import themeReducer from '../../store/slices/themeSlice';
import type { ThemeId } from '../../theme/themes';

type Reaction = (offset: number, last: number | null) => void;

let mockReduceMotion = false;
let mockReaction: Reaction = () => undefined;
let mockTabBarHeight: number | undefined;

jest.mock('../../lib/supabase', () => ({ supabase: {} }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../Ambient', () => ({ __esModule: true, default: () => 'ambient' }));
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: () => null,
  Defs: () => null,
  LinearGradient: () => null,
  Rect: () => null,
  Stop: () => null,
}));
jest.mock('@react-navigation/bottom-tabs', () => ({
  BottomTabBarHeightContext: jest.requireActual('react').createContext(undefined),
}));
jest.mock('react-native-reanimated', () => {
  const { ScrollView, View } = jest.requireActual('react-native');
  const { useRef } = jest.requireActual('react');
  return {
    __esModule: true,
    default: { ScrollView, View },
    makeMutable: (value: unknown) => ({ value }),
    useAnimatedReaction: (_prepare: () => number, react: Reaction) => {
      mockReaction = react;
    },
    useAnimatedStyle: (style: () => object) => style(),
    useAnimatedRef: () => ({ current: null }),
    useReducedMotion: () => mockReduceMotion,
    useSharedValue: (value: unknown) => useRef({ value }).current,
  };
});

/* eslint-disable import/first */
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import HorizonBackground, { DRIFT, skyDrift } from '../HorizonBackground';
import Screen, { dockDirection, dockScroll, useScreenScroll } from '../Screen';
/* eslint-enable import/first */

let renderer: TestRenderer.ReactTestRenderer | null = null;

function render(element: React.ReactElement, themeId: ThemeId = 'dusk') {
  const store = configureStore({
    reducer: { theme: themeReducer },
    preloadedState: { theme: { themeId, hydrated: true } },
  });
  act(() => {
    renderer = TestRenderer.create(
      <Provider store={store}>
        <BottomTabBarHeightContext.Provider value={mockTabBarHeight}>{element}</BottomTabBarHeightContext.Provider>
      </Provider>,
    );
  });
  return (renderer as unknown as TestRenderer.ReactTestRenderer).root;
}

const sky = (offset: number, themeId?: ThemeId) =>
  render(<HorizonBackground scrollY={{ value: offset } as React.ComponentProps<typeof HorizonBackground>['scrollY']} />, themeId);

/** The vertical shift of the view that holds the sky image. */
function shift(root: TestRenderer.ReactTestInstance): number | undefined {
  for (let node = root.findAllByType(Image)[0].parent; node; node = node.parent) {
    const style = StyleSheet.flatten(node.props.style) as { transform?: { translateY?: number }[] } | undefined;
    const y = style?.transform?.[0]?.translateY;
    if (y !== undefined) return y;
  }
  return undefined;
}

beforeEach(() => {
  mockReduceMotion = false;
  mockTabBarHeight = undefined;
  dockScroll.value = { offset: 0, direction: 0 };
});

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = null;
});

describe('HorizonBackground', () => {
  it('covers the window and the distance it drifts', () => {
    const [image, grain] = sky(0).findAllByType(Image);
    const { width, height } = Dimensions.get('window');
    const style = StyleSheet.flatten(image.props.style) as { width: number; height: number };
    expect(style.width).toBe(width);
    expect(style.height).toBeGreaterThanOrEqual(height + DRIFT);
    expect(image.props.fadeDuration).toBe(0);
    expect(grain.props.resizeMode).toBe('repeat');
  });

  it('keeps the ambient glows on a theme without a horizon', () => {
    const root = sky(0, 'neon');
    expect(root.findAllByType(Image)).toHaveLength(0);
    expect(renderer?.toJSON()).toBe('ambient');
  });

  it('drifts up slowly and never past its spare height', () => {
    expect(skyDrift(-80)).toBeCloseTo(0);
    expect(skyDrift(600)).toBeCloseTo(-DRIFT / 2);
    expect(skyDrift(9000)).toBe(-DRIFT);
    expect(shift(sky(600))).toBeCloseTo(-DRIFT / 2);
  });

  it('stays still with reduced motion', () => {
    mockReduceMotion = true;
    expect(shift(sky(600))).toBe(0);
  });
});

describe('Screen', () => {
  it('keeps the scroll view props that callers and Detox rely on', () => {
    const root = render(
      <Screen scroll testID="today-scroll" refreshControl={<RefreshControl refreshing={false} />}>
        <Text>content</Text>
      </Screen>,
    );
    const scroll = root.findAll((n) => n.props.testID === 'today-scroll' && n.props.scrollViewOffset)[0];
    expect(scroll.props.refreshControl.type).toBe(RefreshControl);
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    expect(root.findAllByType(Image)).toHaveLength(2);
  });

  it('draws the sky behind a screen that brings its own list', () => {
    const root = render(<Screen><Text>list</Text></Screen>);
    expect(root.findAllByType(Image)).toHaveLength(2);
  });

  it('gives its children the scroll offset of its own scroll view', () => {
    let seen: unknown;
    const Child = () => {
      seen = useScreenScroll();
      return null;
    };
    const root = render(<Screen scroll testID="s"><Child /></Screen>);
    const scroll = root.findAll((n) => n.props.testID === 's' && n.props.scrollViewOffset)[0];
    expect(seen).toBe(scroll.props.scrollViewOffset);
  });

  it('tells the dock about tab screens only', () => {
    render(<Screen scroll><Text>pushed screen</Text></Screen>);
    mockReaction(40, 0);
    expect(dockScroll.value).toEqual({ offset: 0, direction: 0 });
    act(() => renderer?.unmount());

    mockTabBarHeight = 80;
    render(<Screen scroll><Text>tab</Text></Screen>);
    mockReaction(40, 0);
    expect(dockScroll.value).toEqual({ offset: 40, direction: 1 });
    mockReaction(37, 40);
    expect(dockScroll.value.direction).toBe(1);
    mockReaction(30, 37);
    expect(dockScroll.value.direction).toBe(-1);
    mockReaction(0, 30);
    expect(dockScroll.value).toEqual({ offset: 0, direction: 0 });
  });

  it('turns only after a clear move', () => {
    expect(dockDirection(0, 100, 7)).toBe(0);
    expect(dockDirection(0, 100, 8)).toBe(1);
    expect(dockDirection(1, 100, -8)).toBe(-1);
    expect(dockDirection(1, 0, 20)).toBe(0);
  });
});
