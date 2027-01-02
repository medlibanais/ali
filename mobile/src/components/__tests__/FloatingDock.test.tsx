// The dock must send the same events as the standard tab bar: a listener can
// hold a tab switch (the avatar flight from Today to Profile does).

import React from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import TestRenderer, { act } from 'react-test-renderer';
import { Pressable, StyleSheet } from 'react-native';
import themeReducer from '../../store/slices/themeSlice';

jest.mock('../../lib/supabase', () => ({ supabase: {} }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../Glass', () => ({ __esModule: true, default: () => null }));
jest.mock('@react-navigation/bottom-tabs', () => ({
  BottomTabBarHeightContext: jest.requireActual('react').createContext(undefined),
  BottomTabBarHeightCallbackContext: jest.requireActual('react').createContext(undefined),
}));
let mockReaction: (() => void) | null = null;
jest.mock('../HorizonBackground', () => ({ __esModule: true, default: () => null }));
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View, ScrollView: View },
    ReduceMotion: { Never: 'never' },
    makeMutable: (value: unknown) => ({ value }),
    runOnJS: (fn: unknown) => fn,
    useFrameCallback: () => ({ setActive: () => undefined }),
    useAnimatedReaction: (read: () => unknown, react: (now: unknown, last: unknown) => void) => {
      mockReaction = () => react(read(), null);
    },
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => mockReduce,
    useSharedValue: (value: number) => useRef({ value }).current,
    withTiming: (value: number) => value,
    withSpring: (value: number) => value,
  };
});

let mockReduce = true;

/* eslint-disable import/first */
import FloatingDock, { type FloatingDockProps } from '../FloatingDock';
import { dockScroll } from '../Screen';
/* eslint-enable import/first */

const state: FloatingDockProps['state'] = {
  type: 'tab',
  stale: false,
  key: 'tab-state',
  index: 0,
  routeNames: ['Today', 'Profile'],
  routes: [
    { key: 'today-key', name: 'Today' },
    { key: 'profile-key', name: 'Profile' },
  ],
  history: [{ type: 'route', key: 'today-key' }],
};
const descriptors = {
  'today-key': { options: { title: 'Today' } },
  'profile-key': { options: { title: 'Profile' } },
} as unknown as FloatingDockProps['descriptors'];
const icons: FloatingDockProps['icons'] = { Today: () => <></>, Profile: () => <></> };

let renderer: TestRenderer.ReactTestRenderer | null = null;

/** Mounts the dock on Today; `prevented` is what a tabPress listener decided. */
function setup(prevented = false) {
  const emit = jest.fn(() => ({ defaultPrevented: prevented }));
  const dispatch = jest.fn();
  const navigation = { emit, dispatch } as unknown as FloatingDockProps['navigation'];
  const store = configureStore({ reducer: { theme: themeReducer } });
  act(() => {
    renderer = TestRenderer.create(
      <Provider store={store}>
        <FloatingDock
          state={state}
          descriptors={descriptors}
          navigation={navigation}
          insets={{ top: 0, right: 0, bottom: 0, left: 0 }}
          icons={icons}
        />
      </Provider>,
    );
  });
  const { root } = renderer as unknown as TestRenderer.ReactTestRenderer;
  const again = () =>
    act(() => {
      renderer?.update(
        <Provider store={store}>
          <FloatingDock
            state={{ ...state }}
            descriptors={descriptors}
            navigation={navigation}
            insets={{ top: 0, right: 0, bottom: 0, left: 0 }}
            icons={icons}
          />
        </Provider>,
      );
    });
  const bar = () => StyleSheet.flatten(root.findAll((n) => n.props.accessibilityRole === 'tablist')[0].props.style);
  const tab = (label: string) =>
    root.findAll((n) => n.type === Pressable && n.props.accessibilityLabel === label)[0];
  return { emit, dispatch, tab, again, bar };
}

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = null;
});

it('switches tab when no listener prevents the press', () => {
  const { emit, dispatch, tab } = setup();
  act(() => tab('Profile').props.onPress());
  expect(emit).toHaveBeenCalledTimes(1);
  expect(emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'profile-key', canPreventDefault: true });
  expect(dispatch).toHaveBeenCalledTimes(1);
  expect(dispatch).toHaveBeenCalledWith({
    type: 'NAVIGATE',
    payload: { name: 'Profile', merge: true },
    target: 'tab-state',
  });
});

it('stays put when a listener prevents the press', () => {
  const { emit, dispatch, tab } = setup(true);
  act(() => tab('Profile').props.onPress());
  expect(emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'profile-key', canPreventDefault: true });
  expect(dispatch).not.toHaveBeenCalled();
});

it('only emits when the focused tab is pressed', () => {
  const { emit, dispatch, tab } = setup();
  act(() => tab('Today').props.onPress());
  expect(emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'today-key', canPreventDefault: true });
  expect(dispatch).not.toHaveBeenCalled();
});

it('emits tabLongPress without switching tab', () => {
  const { emit, dispatch, tab } = setup();
  act(() => {
    tab('Profile').props.onLongPress();
  });
  expect(emit).toHaveBeenCalledTimes(1);
  expect(emit).toHaveBeenCalledWith({ type: 'tabLongPress', target: 'profile-key' });
  expect(dispatch).not.toHaveBeenCalled();
});

describe('hiding', () => {
  /** What the dock does after the page scrolled this way. */
  const scrolled = (direction: -1 | 0 | 1, reduce: boolean) => {
    mockReduce = reduce;
    const dock = setup();
    dockScroll.value = { offset: 300, direction };
    mockReaction?.();
    dock.again();
    return dock;
  };
  afterEach(() => {
    mockReduce = true;
  });

  it('slides away going down and is there going up', () => {
    const shift = (d: -1 | 0 | 1) => (scrolled(d, false).bar().transform as { translateY: number }[])[0].translateY;
    expect(shift(1)).toBeGreaterThan(60);
    expect(shift(-1)).toBe(0);
  });

  it('fades without motion, out of reach once it is gone', () => {
    const style = scrolled(1, true).bar();
    expect(style.opacity).toBe(0);
    expect((style.transform as { translateY: number }[])[0].translateY).toBeGreaterThan(60);
  });

  it('comes back when a tab gets the keyboard focus', () => {
    const { tab } = scrolled(1, false);
    act(() => tab('Today').props.onFocus());
    expect(dockScroll.value).toEqual({ offset: 0, direction: 0 });
  });
});
