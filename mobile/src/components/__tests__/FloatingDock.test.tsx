// The dock must send the same events as the standard tab bar: a listener can
// hold a tab switch (the avatar flight from Today to Profile does).

import React from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import TestRenderer, { act } from 'react-test-renderer';
import { Pressable } from 'react-native';
import themeReducer from '../../store/slices/themeSlice';

jest.mock('../../lib/supabase', () => ({ supabase: {} }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../Glass', () => ({ __esModule: true, default: () => null }));
jest.mock('@react-navigation/bottom-tabs', () => ({
  BottomTabBarHeightCallbackContext: jest.requireActual('react').createContext(undefined),
}));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: () => undefined },
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => true,
    useSharedValue: (value: number) => ({ value }),
    withTiming: (value: number) => value,
  };
});

// eslint-disable-next-line import/first
import FloatingDock, { type FloatingDockProps } from '../FloatingDock';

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
  const tab = (label: string) =>
    root.findAll((n) => n.type === Pressable && n.props.accessibilityLabel === label)[0];
  return { emit, dispatch, tab };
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
