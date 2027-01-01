// The chart's touch surface: what opens, closes and restores a point, and
// how a screen reader walks through them.

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { AccessibilityActionEvent, GestureResponderEvent } from 'react-native';
import { useScrub } from '../useScrub';

// Twelve points, 10 px apart: point 5 sits at x = 50.
const XS = Array.from({ length: 12 }, (_, i) => i * 10);
const LAST = XS.length - 1;

let scrub: ReturnType<typeof useScrub>;
let renderer: TestRenderer.ReactTestRenderer;

function Probe({ xs }: { xs: number[] }) {
  scrub = useScrub(xs, 'Chart', (i) => `Point ${i}`);
  return null;
}

const at = (point: number) => ({ nativeEvent: { locationX: point * 10 } }) as unknown as GestureResponderEvent;

// One act per event, so each one sees the handlers of the latest render.
const grant = (point: number) => act(() => { scrub.surface.onResponderGrant?.(at(point)); });
const move = (point: number) => act(() => { scrub.surface.onResponderMove?.(at(point)); });
const release = (point: number) => act(() => { scrub.surface.onResponderRelease?.(at(point)); });
const terminate = (point: number) => act(() => { scrub.surface.onResponderTerminate?.(at(point)); });
const action = (actionName: 'increment' | 'decrement') =>
  act(() => {
    scrub.surface.onAccessibilityAction?.({ nativeEvent: { actionName } } as unknown as AccessibilityActionEvent);
  });
const tap = (point: number) => {
  grant(point);
  release(point);
};

beforeEach(() => {
  act(() => {
    renderer = TestRenderer.create(<Probe xs={XS} />);
  });
});
afterEach(() => {
  act(() => renderer.unmount());
});

describe('touch', () => {
  it('opens a point on tap and closes it on a second tap', () => {
    tap(5);
    expect(scrub.selected).toBe(5);
    tap(5);
    expect(scrub.selected).toBeNull();
  });

  it('puts the open point back when a scroll takes over', () => {
    tap(5);
    grant(8);
    move(9);
    expect(scrub.selected).toBe(9);
    terminate(9);
    expect(scrub.selected).toBe(5);
  });

  it('keeps the open point when a drag from elsewhere ends on it', () => {
    tap(5);
    grant(10);
    move(7);
    move(5);
    release(5);
    expect(scrub.selected).toBe(5);
  });

  it('keeps the open point when a drag leaves it and comes back', () => {
    tap(5);
    grant(5);
    move(7);
    move(5);
    release(5);
    expect(scrub.selected).toBe(5);
  });
});

describe('screen reader steps', () => {
  it('goes to the point before the newest on the first decrement', () => {
    action('decrement');
    expect(scrub.selected).toBe(LAST - 1);
    expect(scrub.surface['aria-valuetext']).toBe(`Point ${LAST - 1}`);
  });

  it('stays on the newest point on the first increment', () => {
    action('increment');
    expect(scrub.selected).toBe(LAST);
  });

  it('starts from the newest point again when the open one is gone', () => {
    tap(LAST);
    act(() => renderer.update(<Probe xs={XS.slice(0, 5)} />));
    expect(scrub.selected).toBeNull();
    action('decrement');
    expect(scrub.selected).toBe(3);
  });
});
