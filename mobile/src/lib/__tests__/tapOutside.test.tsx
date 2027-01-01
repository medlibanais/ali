// Which touches close an open tooltip.

import React, { useRef } from 'react';
import { Platform, type GestureResponderEvent, type View } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { handleTapCapture, useTapOutside } from '../tapOutside';

type Measured = [x?: number, y?: number, width?: number, height?: number, pageX?: number, pageY?: number];
type Measure = (done: (...rect: Measured) => void) => void;

/** A chart of 200 x 100 at (20, 300) on the page. */
const onPage: Measure = (done) => done(0, 0, 200, 100, 20, 300);

const onOutside = jest.fn();
let renderers: TestRenderer.ReactTestRenderer[] = [];

interface ProbeProps {
  active?: boolean;
  view?: object;
  close?: () => void;
}

function Probe({ active = true, view = { measure: onPage }, close = onOutside }: ProbeProps) {
  const ref = useRef(view as View);
  useTapOutside(ref, active, close);
  return null;
}

function mount(props: ProbeProps = {}): TestRenderer.ReactTestRenderer {
  let renderer: TestRenderer.ReactTestRenderer | undefined;
  act(() => {
    renderer = TestRenderer.create(<Probe {...props} />);
  });
  renderers.push(renderer as TestRenderer.ReactTestRenderer);
  return renderer as TestRenderer.ReactTestRenderer;
}

const tap = (pageX: number, pageY: number) =>
  handleTapCapture({ nativeEvent: { pageX, pageY } } as unknown as GestureResponderEvent);

beforeEach(() => onOutside.mockClear());
afterEach(() => {
  act(() => renderers.forEach((r) => r.unmount()));
  renderers = [];
});

describe('on Android', () => {
  it('closes on a touch outside', () => {
    mount();
    tap(100, 200);
    expect(onOutside).toHaveBeenCalledTimes(1);
  });

  it('keeps it open on a touch inside, edges included', () => {
    mount();
    for (const [x, y] of [[120, 350], [20, 300], [220, 400], [19.6, 400.4]]) tap(x, y);
    expect(onOutside).not.toHaveBeenCalled();
  });

  it('never claims the touch', () => {
    expect(tap(0, 0)).toBe(false);
    mount();
    expect(tap(0, 0)).toBe(false);
    expect(tap(120, 350)).toBe(false);
  });

  it('asks nothing while inactive', () => {
    const measure = jest.fn(onPage);
    const probe = mount({ active: false, view: { measure } });
    tap(0, 0);
    expect(measure).not.toHaveBeenCalled();
    act(() => probe.update(<Probe active view={{ measure }} />));
    act(() => probe.update(<Probe active={false} view={{ measure }} />));
    tap(0, 0);
    expect(onOutside).not.toHaveBeenCalled();
  });

  it('forgets an unmounted chart, also while it is being measured', () => {
    let answer: (() => void) | undefined;
    const probe = mount({ view: { measure: ((done) => { answer = () => onPage(done); }) as Measure } });
    tap(0, 0);
    act(() => probe.unmount());
    answer?.();
    tap(0, 0);
    expect(onOutside).not.toHaveBeenCalled();
  });

  it('keeps it open when the view cannot be measured', () => {
    mount({ view: { measure: ((done) => done()) as Measure } });
    tap(0, 0);
    expect(onOutside).not.toHaveBeenCalled();
  });

  it('uses the touch position even if the event is reused before the answer', () => {
    let answer: (() => void) | undefined;
    mount({ view: { measure: ((done) => { answer = () => onPage(done); }) as Measure } });
    const nativeEvent = { pageX: 120, pageY: 350 };
    handleTapCapture({ nativeEvent } as unknown as GestureResponderEvent);
    nativeEvent.pageY = 0;
    answer?.();
    expect(onOutside).not.toHaveBeenCalled();
  });

  it('calls the callback of the latest render', () => {
    const latest = jest.fn();
    const probe = mount();
    act(() => probe.update(<Probe close={latest} />));
    tap(0, 0);
    expect(onOutside).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
  });

  it('closes only the chart that was not touched', () => {
    const other = jest.fn();
    mount();
    mount({ view: { measure: ((done) => done(0, 0, 200, 100, 20, 500)) as Measure }, close: other });
    tap(120, 350);
    expect(onOutside).not.toHaveBeenCalled();
    expect(other).toHaveBeenCalledTimes(1);
  });
});

describe('on web', () => {
  const native = Platform.OS;
  const setPlatform = (os: string) => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
  const scope = globalThis as unknown as { document?: unknown };
  const before = scope.document;
  const listeners = new Map<string, (event: object) => void>();
  const inside = {};
  const view = { contains: (target: unknown) => target === inside };

  beforeEach(() => {
    listeners.clear();
    setPlatform('web');
    scope.document = {
      addEventListener: (type: string, fn: (event: object) => void) => listeners.set(type, fn),
      removeEventListener: (type: string) => listeners.delete(type),
    };
  });
  // Runs before the afterEach above, so the probes must go first.
  afterEach(() => {
    act(() => renderers.forEach((r) => r.unmount()));
    renderers = [];
    setPlatform(native);
    scope.document = before;
  });

  it('closes on a pointer outside and on Escape, not inside', () => {
    mount({ view });
    listeners.get('pointerdown')?.({ target: inside });
    listeners.get('keydown')?.({ key: 'a' });
    expect(onOutside).not.toHaveBeenCalled();
    listeners.get('pointerdown')?.({ target: {} });
    expect(onOutside).toHaveBeenCalledTimes(1);
    listeners.get('keydown')?.({ key: 'Escape' });
    expect(onOutside).toHaveBeenCalledTimes(2);
  });

  it('listens only while something is open', () => {
    expect(listeners.size).toBe(0);
    const a = mount({ view });
    const b = mount({ view });
    act(() => a.unmount());
    expect(listeners.size).toBe(2);
    act(() => b.unmount());
    expect(listeners.size).toBe(0);
  });

  it('leaves the touches of Screen alone', () => {
    mount({ view });
    expect(tap(0, 0)).toBe(false);
    expect(onOutside).not.toHaveBeenCalled();
  });
});
