// One touch surface for a whole chart: tap or drag anywhere and the nearest
// point is picked. Twenty-eight points could never each have a 44 px target.
// Screen readers step through the points with increase/decrease, and the
// arrow keys do the same on web.

import { useCallback, useRef, useState } from 'react';
import { Platform, type AccessibilityActionEvent, type GestureResponderEvent, type ViewProps } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { playHaptic } from '../../lib/haptics';
import { nearestIndex } from './scale';

interface KeyEvent {
  key?: string;
  nativeEvent?: { key?: string };
  preventDefault?: () => void;
}

/** `picked` while no point is open. */
export const NOTHING_PICKED = -1;
/** A sideways drag this long (px) is a scrub. Android starts to scroll at 8. */
const SCRUB_SLOP = 5;

export interface ScrubOptions {
  /** False = a point without data. Touch and steps jump to the nearest other. */
  usable?: boolean[];
  /** Receives the open index straight from the touch, before React renders. */
  picked?: SharedValue<number>;
}

export interface Scrub {
  selected: number | null;
  /** Goes on a childless view that covers the chart. */
  surface: ViewProps;
  /**
   * Optional, for the parent of that view: takes over once a drag is clearly
   * sideways and stops the page from scrolling until the finger lifts.
   */
  frame: ViewProps;
  /** Closes the open point, for example on a tap outside. */
  clear: () => void;
}

export function useScrub(
  xs: number[],
  label: string,
  describe: (index: number) => string,
  { usable, picked }: ScrubOptions = {},
): Scrub {
  const [selected, setSelected] = useState<number | null>(null);
  // Ahead of the state: several moves can arrive before the next render.
  const current = useRef<number | null>(null);
  const before = useRef<number | null>(null);
  // The touch began on the open point and has not left it.
  const stayed = useRef(false);
  const ticked = useRef(false);
  const scrubbing = useRef(false);
  const start = useRef({ x: 0, y: 0 });

  const stops = xs.map((_, i) => i).filter((i) => usable?.[i] !== false);
  const newest = stops.length > 0 ? stops[stops.length - 1] : null;
  const valid = (i: number | null) => (i !== null && stops.includes(i) ? i : null);
  const safe = valid(selected);

  const show = useCallback(
    (i: number | null) => {
      current.current = i;
      if (picked) picked.value = i ?? NOTHING_PICKED;
      setSelected(i);
    },
    [picked],
  );
  const clear = useCallback(() => show(null), [show]);

  const step = (by: number) => {
    // With nothing open the newest point is already announced: walk from it.
    const from = valid(current.current) ?? newest;
    if (from === null) return;
    show(stops[Math.max(0, Math.min(stops.length - 1, stops.indexOf(from) + by))]);
  };

  const at = (e: GestureResponderEvent) => nearestIndex(xs, e.nativeEvent.locationX, usable);
  const pick = (e: GestureResponderEvent): boolean => {
    const i = at(e);
    if (i < 0 || i === current.current) return false;
    show(i);
    return true;
  };
  const tick = () => {
    ticked.current = true;
    playHaptic('select');
  };
  /** Is the finger on the point that was open when the touch began? */
  const isOpenPoint = (e: GestureResponderEvent) => before.current !== null && before.current === at(e);

  const onMove = (e: GestureResponderEvent) => {
    if (!isOpenPoint(e)) stayed.current = false;
    if (pick(e)) tick();
  };
  const onRelease = (e: GestureResponderEvent) => {
    // Tapping the open point again closes its tooltip.
    if (stayed.current && isOpenPoint(e)) show(null);
    else if (!ticked.current && current.current !== before.current) tick();
  };
  const restore = () => show(before.current);

  const web = Platform.OS === 'web'
    ? ({
        tabIndex: 0,
        onKeyDown: (e: KeyEvent) => {
          const key = e.key ?? e.nativeEvent?.key;
          if (key === 'ArrowRight' || key === 'ArrowLeft') {
            e.preventDefault?.();
            step(key === 'ArrowRight' ? 1 : -1);
          } else if (key === 'Escape') show(null);
        },
      } as object)
    : null;

  const announced = safe ?? newest;
  return {
    selected: safe,
    clear,
    surface: {
      accessible: true,
      accessibilityRole: 'adjustable',
      accessibilityLabel: label,
      'aria-valuemin': 0,
      'aria-valuemax': Math.max(0, stops.length - 1),
      'aria-valuenow': announced === null ? 0 : stops.indexOf(announced),
      'aria-valuetext': announced === null ? undefined : describe(announced),
      accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
      onAccessibilityAction: (e: AccessibilityActionEvent) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1),
      onStartShouldSetResponder: () => true,
      // A vertical drag is the page scrolling: let it win.
      onResponderTerminationRequest: () => true,
      onResponderGrant: (e: GestureResponderEvent) => {
        before.current = valid(current.current);
        stayed.current = isOpenPoint(e);
        ticked.current = false;
        scrubbing.current = false;
        start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
        // No haptic yet: this may turn out to be the page scrolling.
        pick(e);
      },
      onResponderMove: onMove,
      // It was a scroll, not a pick: put back what was open before. When the
      // frame took over, the drag goes on.
      onResponderTerminate: () => {
        if (!scrubbing.current) restore();
      },
      onResponderRelease: onRelease,
      ...web,
    },
    frame: {
      onMoveShouldSetResponder: (e: GestureResponderEvent) => {
        const dx = Math.abs(e.nativeEvent.pageX - start.current.x);
        const dy = Math.abs(e.nativeEvent.pageY - start.current.y);
        scrubbing.current = dx > SCRUB_SLOP && dx > dy;
        return scrubbing.current;
      },
      // True keeps a native parent, the page's ScrollView, from taking the
      // touch: a thumb moves in an arc and would scroll halfway through.
      onResponderGrant: () => true,
      onResponderTerminationRequest: () => false,
      onResponderMove: onMove,
      onResponderRelease: onRelease,
      onResponderTerminate: restore,
    },
  };
}
