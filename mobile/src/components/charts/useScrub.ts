// One touch surface for a whole chart: tap or drag anywhere and the nearest
// point is picked. Twenty-eight points could never each have a 44 px target.
// Screen readers step through the points with increase/decrease, and the
// arrow keys do the same on web.

import { useCallback, useRef, useState } from 'react';
import { Platform, type AccessibilityActionEvent, type GestureResponderEvent, type ViewProps } from 'react-native';
import { nearestIndex } from './scale';

interface KeyEvent {
  key?: string;
  nativeEvent?: { key?: string };
  preventDefault?: () => void;
}

export function useScrub(
  xs: number[],
  label: string,
  describe: (index: number) => string,
): { selected: number | null; surface: ViewProps } {
  const [selected, setSelected] = useState<number | null>(null);
  const before = useRef<number | null>(null);
  // The touch began on the open point and has not left it.
  const stayed = useRef(false);
  const safe = selected !== null && selected < xs.length ? selected : null;

  const step = useCallback(
    (by: number) =>
      setSelected((cur) => {
        if (xs.length === 0) return null;
        // With nothing open the newest point is already announced: walk from it.
        const last = xs.length - 1;
        const from = cur === null || cur > last ? last : cur;
        return Math.max(0, Math.min(last, from + by));
      }),
    [xs.length],
  );

  const pick = (e: GestureResponderEvent) => {
    const i = nearestIndex(xs, e.nativeEvent.locationX);
    if (i >= 0) setSelected(i);
  };
  /** Is the finger on the point that was open when the touch began? */
  const isOpenPoint = (e: GestureResponderEvent) =>
    before.current !== null && before.current === nearestIndex(xs, e.nativeEvent.locationX);

  const web = Platform.OS === 'web'
    ? ({
        tabIndex: 0,
        onKeyDown: (e: KeyEvent) => {
          const key = e.key ?? e.nativeEvent?.key;
          if (key === 'ArrowRight' || key === 'ArrowLeft') {
            e.preventDefault?.();
            step(key === 'ArrowRight' ? 1 : -1);
          } else if (key === 'Escape') setSelected(null);
        },
      } as object)
    : null;

  return {
    selected: safe,
    surface: {
      accessible: true,
      accessibilityRole: 'adjustable',
      accessibilityLabel: label,
      'aria-valuemin': 0,
      'aria-valuemax': Math.max(0, xs.length - 1),
      'aria-valuenow': safe ?? Math.max(0, xs.length - 1),
      'aria-valuetext': xs.length > 0 ? describe(safe ?? xs.length - 1) : undefined,
      accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
      onAccessibilityAction: (e: AccessibilityActionEvent) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1),
      onStartShouldSetResponder: () => true,
      // A vertical drag is the page scrolling: let it win.
      onResponderTerminationRequest: () => true,
      onResponderGrant: (e: GestureResponderEvent) => {
        before.current = safe;
        stayed.current = isOpenPoint(e);
        pick(e);
      },
      onResponderMove: (e: GestureResponderEvent) => {
        if (!isOpenPoint(e)) stayed.current = false;
        pick(e);
      },
      // It was a scroll, not a pick: put back what was open before.
      onResponderTerminate: () => setSelected(before.current),
      onResponderRelease: (e: GestureResponderEvent) => {
        // Tapping the open point again closes its tooltip.
        if (stayed.current && isOpenPoint(e)) setSelected(null);
      },
      ...web,
    },
  };
}
