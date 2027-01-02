// "Tap anywhere else to close", for chart tooltips.
//
// On Android no view hears about touches that land outside it, so Screen
// passes every touch that starts on it to handleTapCapture(). That only looks
// and never claims the touch: buttons, scrolling and chart drags work as
// before. On web the document is listened to instead, and Escape closes too.
//
// Starting to scroll outside the chart also closes the tooltip. On Android,
// touches on the dock or in a screen without Screen are not seen.

import { useEffect, useRef, type RefObject } from 'react';
import { Platform, type GestureResponderEvent, type View } from 'react-native';

interface Entry {
  ref: RefObject<View>;
  close: () => void;
}

const open = new Set<Entry>();

/** Touches and measurements are rounded differently; the edge counts as inside. */
const SLOP = 1;

/** For onStartShouldSetResponderCapture. Always false: the touch goes on to its target. */
export function handleTapCapture(event: GestureResponderEvent): boolean {
  if (Platform.OS === 'web' || open.size === 0) return false;
  // Read now: the answer to measure() comes after the event has been reused.
  const { pageX, pageY } = event.nativeEvent;
  open.forEach((entry) => {
    // measure() and not measureInWindow(): touches count from the root view,
    // measureInWindow() from below the status bar.
    entry.ref.current?.measure((_x, _y, width, height, left, top) => {
      // Closed in the meantime, or (undefined sizes) there is nothing to measure.
      if (!open.has(entry) || !(width > 0 && height > 0)) return;
      const inside =
        pageX >= left - SLOP &&
        pageX <= left + width + SLOP &&
        pageY >= top - SLOP &&
        pageY <= top + height + SLOP;
      if (!inside) entry.close();
    });
  });
  return false;
}

function onPointerDown(event: PointerEvent) {
  const target = event.target as Node | null;
  open.forEach((entry) => {
    // On web the ref holds the DOM element.
    const element = entry.ref.current as unknown as Node | null;
    if (element && !element.contains(target)) entry.close();
  });
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') open.forEach((entry) => entry.close());
}

function add(entry: Entry) {
  open.add(entry);
  if (open.size > 1 || Platform.OS !== 'web' || typeof document === 'undefined') return;
  // Capture: also hears what a component keeps from bubbling.
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('keydown', onKeyDown, true);
}

function remove(entry: Entry) {
  open.delete(entry);
  if (open.size > 0 || Platform.OS !== 'web' || typeof document === 'undefined') return;
  document.removeEventListener('pointerdown', onPointerDown, true);
  document.removeEventListener('keydown', onKeyDown, true);
}

/**
 * Calls `onOutside` when a touch starts outside `ref` while `active`.
 *
 * `ref` must cover everything that can change the selection (a body map and
 * its rows): otherwise a tap on a row first closes and then opens again. Give
 * that view `collapsable={false}`, or Android may leave it out of the native
 * tree and it cannot be measured; then nothing closes.
 */
export function useTapOutside(ref: RefObject<View>, active: boolean, onOutside: () => void): void {
  const latest = useRef(onOutside);
  useEffect(() => {
    latest.current = onOutside;
  });
  useEffect(() => {
    if (!active) return undefined;
    const entry: Entry = { ref, close: () => latest.current() };
    add(entry);
    return () => remove(entry);
  }, [ref, active]);
}
