// The chart's touch surface: what opens, closes and restores a point, and
// how a screen reader walks through them.

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { AccessibilityActionEvent, GestureResponderEvent } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { playHaptic } from '../../../lib/haptics';
import { NOTHING_PICKED, useScrub, type ScrubOptions } from '../useScrub';

jest.mock('../../../lib/haptics', () => ({ playHaptic: jest.fn() }));

// Twelve points, 10 px apart: point 5 sits at x = 50.
const XS = Array.from({ length: 12 }, (_, i) => i * 10);
const LAST = XS.length - 1;

let scrub: ReturnType<typeof useScrub>;
let renderer: TestRenderer.ReactTestRenderer;

let renders = 0;
function Probe({ xs, options }: { xs: number[]; options?: ScrubOptions }) {
  renders += 1;
  scrub = useScrub(xs, 'Chart', (i) => `Point ${i}`, options);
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
  jest.mocked(playHaptic).mockClear();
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

describe('haptics', () => {
  const ticks = () => jest.mocked(playHaptic).mock.calls.length;

  it('ticks once per new point during a drag, and only then', () => {
    grant(5);
    expect(ticks()).toBe(0);
    move(5);
    expect(ticks()).toBe(0);
    move(6);
    move(6);
    move(7);
    expect(ticks()).toBe(2);
    release(7);
    expect(ticks()).toBe(2);
  });

  it('ticks once for a tap, when the finger lifts', () => {
    tap(5);
    expect(ticks()).toBe(1);
  });

  it('is silent when the touch was the page scrolling', () => {
    grant(5);
    terminate(5);
    expect(scrub.selected).toBeNull();
    expect(ticks()).toBe(0);
  });

  it('does not tick twice for two moves before a render', () => {
    grant(5);
    act(() => {
      scrub.surface.onResponderMove?.(at(6));
      scrub.surface.onResponderMove?.(at(6));
    });
    expect(ticks()).toBe(1);
  });
});

it('renders only when the point changes', () => {
  grant(5);
  const before = renders;
  for (const x of [51, 52, 48, 54]) {
    act(() => { scrub.surface.onResponderMove?.({ nativeEvent: { locationX: x } } as unknown as GestureResponderEvent); });
  }
  expect(renders).toBe(before);
});

describe('points without data', () => {
  // Data on 0 to 3, 8 and 9 only.
  const usable = XS.map((_, i) => i <= 3 || i === 8 || i === 9);
  const picked = { value: NOTHING_PICKED } as SharedValue<number>;
  const use = (options: ScrubOptions) => act(() => renderer.update(<Probe xs={XS} options={options} />));

  beforeEach(() => {
    picked.value = NOTHING_PICKED;
    use({ usable, picked });
  });

  it('jump to the nearest point with data, and the shared value follows', () => {
    grant(5);
    expect([scrub.selected, picked.value]).toEqual([3, 3]);
    move(6);
    expect([scrub.selected, picked.value]).toEqual([8, 8]);
    move(LAST);
    expect(scrub.selected).toBe(9);
    terminate(LAST);
    expect([scrub.selected, picked.value]).toEqual([null, NOTHING_PICKED]);
  });

  it('are skipped by a screen reader, which starts from the newest known one', () => {
    expect(scrub.surface).toMatchObject({ 'aria-valuetext': 'Point 9', 'aria-valuenow': 5, 'aria-valuemax': 5 });
    action('decrement');
    expect(scrub.selected).toBe(8);
    action('decrement');
    expect(scrub.selected).toBe(3);
    expect(scrub.surface['aria-valuetext']).toBe('Point 3');
  });

  it('close the open point when its data is gone', () => {
    tap(8);
    use({ usable: usable.map((u, i) => u && i !== 8), picked });
    expect(scrub.selected).toBeNull();
  });

  it('leave nothing to pick when all are empty', () => {
    use({ usable: XS.map(() => false), picked });
    tap(5);
    action('decrement');
    expect([scrub.selected, picked.value]).toEqual([null, NOTHING_PICKED]);
    expect(scrub.surface['aria-valuetext']).toBeUndefined();
  });

  it('clear() closes', () => {
    tap(8);
    act(() => scrub.clear());
    expect([scrub.selected, picked.value]).toEqual([null, NOTHING_PICKED]);
  });
});

describe('the frame around the surface', () => {
  const drag = (point: number, pageX: number, pageY: number) =>
    ({ nativeEvent: { locationX: point * 10, pageX, pageY } }) as unknown as GestureResponderEvent;
  const begin = () => act(() => { scrub.surface.onResponderGrant?.(drag(5, 100, 100)); });

  it('leaves a small or vertical movement to the page', () => {
    begin();
    expect(scrub.frame.onMoveShouldSetResponder?.(drag(5, 104, 100))).toBe(false);
    expect(scrub.frame.onMoveShouldSetResponder?.(drag(6, 110, 130))).toBe(false);
    act(() => { scrub.surface.onResponderTerminate?.(drag(6, 110, 130)); });
    expect(scrub.selected).toBeNull();
  });

  it('takes a sideways drag over from the surface and keeps the point', () => {
    begin();
    expect(scrub.frame.onMoveShouldSetResponder?.(drag(6, 110, 103))).toBe(true);
    act(() => { scrub.surface.onResponderTerminate?.(drag(6, 110, 103)); });
    expect(scrub.selected).toBe(5);
    act(() => { scrub.frame.onResponderMove?.(drag(8, 130, 130)); });
    act(() => { scrub.frame.onResponderRelease?.(drag(8, 130, 130)); });
    expect(scrub.selected).toBe(8);
  });
});
