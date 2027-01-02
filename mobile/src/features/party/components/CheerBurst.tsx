// In-party cheers: each emoji pops in, floats up and fades out over the
// screen of every member. Reanimated runs it on the UI thread. With reduced
// motion the emoji stands still and only fades.

import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Txt from '../../../components/Txt';
import { DURATION } from '../../../lib/motion';
import { checkPop, easeStandard, PEAK_MAX } from '../../../lib/motionRecipes';
import { playTo } from '../../../lib/useReveal';
import { colors, glassColors, radius, spacing, themed } from '../../../theme/tokens';
import { useTheme } from '../../../theme/useTheme';
import type { PartyCheer } from '../logic';

const RISE = 220;
/** Long enough to read the name before it fades. */
const HOLD_MS = 1300;

function Bubble({
  cheer,
  label,
  onDone,
}: {
  cheer: PartyCheer;
  label: string;
  onDone: (id: string) => void;
}) {
  // Spread bubbles across the width so bursts don't stack. At most 56%, so
  // the widest name still fits on a 320 dp screen.
  const left = useMemo(() => {
    let h = 0;
    for (let i = 0; i < cheer.id.length; i += 1) h = (h * 31 + cheer.id.charCodeAt(i)) % 997;
    return 4 + (h % 53);
  }, [cheer.id]);
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(reduceMotion ? 1 : checkPop.first.scaleFrom);
  const rise = useSharedValue(0);
  const fade = useSharedValue(1);

  useEffect(() => {
    if (!reduceMotion) {
      scale.value = playTo(1, checkPop, 'first');
      rise.value = withTiming(-RISE, { duration: PEAK_MAX, easing: easeStandard });
    }
    // Never skipped: reduced motion would drop the wait as well, and the
    // cheer would be gone before anyone saw it.
    fade.value = withDelay(
      HOLD_MS,
      withTiming(
        0,
        { duration: DURATION.max, easing: easeStandard, reduceMotion: ReduceMotion.Never },
        (finished) => {
          if (finished) runOnJS(onDone)(cheer.id);
        },
      ),
      ReduceMotion.Never,
    );
  }, [cheer.id, fade, onDone, reduceMotion, rise, scale]);

  const style = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: rise.value }, { scale: scale.value }],
  }));

  return (
    <Animated.View style={[styles.bubble, { left: `${left}%` }, style]}>
      <Txt variant="stat" style={styles.emoji}>
        {cheer.emoji}
      </Txt>
      <View style={styles.from}>
        <Txt variant="caption" color={colors.ink} numberOfLines={1}>
          {label}
        </Txt>
      </View>
    </Animated.View>
  );
}

export interface CheerBurstProps {
  cheers: PartyCheer[];
  nameOf: (userId: string) => string;
  onDone: (id: string) => void;
}

/** Full-screen overlay; never takes touches. */
export function CheerBurst({ cheers, nameOf, onDone }: CheerBurstProps) {
  useTheme();
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {cheers.map((c) => (
        <Bubble key={c.id} cheer={c} label={nameOf(c.from)} onDone={onDone} />
      ))}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    bubble: {
      position: 'absolute',
      bottom: 120,
      alignItems: 'center',
    },
    // Android's emoji are taller than the digits this step is made for.
    emoji: {
      lineHeight: 60,
    },
    from: {
      maxWidth: 120,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: radius.pill,
      backgroundColor: glassColors().tooltip,
    },
  }),
);

export default CheerBurst;
