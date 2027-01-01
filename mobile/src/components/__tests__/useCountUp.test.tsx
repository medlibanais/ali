// The number on a tile counts up once and always ends on the real value.

import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import { StatTile, useCountUp } from '../StatTile';

let mockReduceMotion = false;

jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => mockReduceMotion }));
jest.mock('../../theme/useTheme', () => ({ useTheme: () => undefined }));
jest.mock('../Motion', () => {
  const { Pressable } = jest.requireActual('react-native');
  return { PressableScale: Pressable };
});

/** Every number drawn, in order. */
let drawn: number[] = [];

function Probe({ value }: { value: number }) {
  const shown = useCountUp(value);
  drawn.push(shown);
  return <Text>{shown}</Text>;
}

const last = () => drawn[drawn.length - 1];
const wait = (ms: number) => act(() => {
  jest.advanceTimersByTime(ms);
});

function mount(element: React.ReactElement) {
  let tree: TestRenderer.ReactTestRenderer | null = null;
  act(() => {
    tree = TestRenderer.create(element);
  });
  const renderer = tree as unknown as TestRenderer.ReactTestRenderer;
  return {
    root: renderer.root,
    update: (next: React.ReactElement) => act(() => renderer.update(next)),
    unmount: () => act(() => renderer.unmount()),
  };
}

function textOf(node: ReactTestInstance): string {
  return node.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join(' ');
}

beforeEach(() => {
  jest.useFakeTimers();
  mockReduceMotion = false;
  drawn = [];
});
afterEach(() => jest.useRealTimers());

describe('useCountUp', () => {
  it('counts from 0 to the first value', () => {
    const view = mount(<Probe value={100} />);
    expect(last()).toBe(0);
    wait(100);
    expect(last()).toBeGreaterThan(0);
    expect(last()).toBeLessThan(100);
    wait(1000);
    expect(last()).toBe(100);
    view.unmount();
  });

  it('animates the first real number after a 0', () => {
    const view = mount(<Probe value={0} />);
    wait(1000);
    expect(last()).toBe(0);
    view.update(<Probe value={100} />);
    expect(last()).toBe(0);
    wait(1000);
    expect(last()).toBe(100);
    view.unmount();
  });

  it('does not play again after going back to 0', () => {
    const view = mount(<Probe value={0} />);
    view.update(<Probe value={1} />);
    expect(last()).toBe(0);
    wait(1000);
    expect(last()).toBe(1);
    view.update(<Probe value={0} />);
    expect(last()).toBe(0);
    // No timer has moved: the 1 is there at once.
    view.update(<Probe value={1} />);
    expect(last()).toBe(1);
    wait(1000);
    expect(last()).toBe(1);
    view.unmount();
  });

  it('ends on the new value when it changes halfway', () => {
    const view = mount(<Probe value={100} />);
    wait(100);
    view.update(<Probe value={40} />);
    wait(1000);
    expect(last()).toBe(40);
    view.unmount();
  });

  it('never animates with reduced motion', () => {
    mockReduceMotion = true;
    const view = mount(<Probe value={7} />);
    expect(drawn.every((n) => n === 7)).toBe(true);
    view.update(<Probe value={9} />);
    expect(last()).toBe(9);
    wait(1000);
    expect(drawn.every((n) => n === 7 || n === 9)).toBe(true);
    view.unmount();
  });
});

it('does not replay on a tile that becomes pressable and back', () => {
  const press = () => undefined;
  const tile = (value: number) => (
    <StatTile label="Streak" value={value} accessibilityLabel="Streak" onPress={value > 0 ? press : undefined} />
  );
  const view = mount(tile(0));
  view.update(tile(1));
  wait(1000);
  expect(textOf(view.root)).toContain('1');
  view.update(tile(0));
  expect(textOf(view.root)).toContain('0');
  view.update(tile(1));
  expect(textOf(view.root)).toContain('1');
  view.unmount();
});
