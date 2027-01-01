// Real blur behind the dock on Android. Other platforms blur by themselves.
//
// Android 12 and later blur on the graphics chip. Older versions do it on the
// processor, which is slow and can fail on photos, so they keep the plain
// translucent dock. So does a phone that cannot hold its frame rate with it:
// once per app start the first seconds are timed.

import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { runOnJS, useFrameCallback, useSharedValue } from 'react-native-reanimated';

/** Android 12, the first version with blur on the graphics chip. */
const FIRST_API = 31;
/** Opening the app is always busy: leave those frames out. */
const SKIP = 90;
const SAMPLE = 120;
/** Slower than about 45 frames per second on average. */
const SLOW_MS = 22;

export function blurSupported(os: string, version: string | number): boolean {
  return os === 'android' && Number(version) >= FIRST_API;
}

/** Whether `frames` frames that took `total` ms are too slow for the blur. */
export function tooSlow(total: number, frames: number): boolean {
  'worklet';
  return frames > 0 && total / frames > SLOW_MS;
}

// For the whole session: a new mount does not measure again.
let verdict: 'unknown' | 'fast' | 'slow' = 'unknown';

/** True when the dock may use the real blur on this Android phone. */
export function useDockBlur(): boolean {
  const supported = blurSupported(Platform.OS, Platform.Version);
  const [slow, setSlow] = useState(verdict === 'slow');
  const seen = useSharedValue(0);
  const total = useSharedValue(0);

  const decide = useCallback((isSlow: boolean) => {
    verdict = isSlow ? 'slow' : 'fast';
    setSlow(isSlow);
  }, []);

  const timer = useFrameCallback(({ timeSincePreviousFrame }) => {
    if (timeSincePreviousFrame === null || seen.value >= SKIP + SAMPLE) return;
    seen.value += 1;
    if (seen.value <= SKIP) return;
    // A single long pause (app in the background) is not a slow phone.
    total.value += Math.min(timeSincePreviousFrame, 100);
    if (seen.value === SKIP + SAMPLE) runOnJS(decide)(tooSlow(total.value, SAMPLE));
  }, false);

  const measuring = supported && verdict === 'unknown';
  useEffect(() => {
    timer.setActive(measuring);
    return () => timer.setActive(false);
  }, [timer, measuring, slow]);

  return supported && !slow;
}
