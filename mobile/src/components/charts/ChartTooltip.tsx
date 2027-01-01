// The small card that springs in next to a picked point.

import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { SPRING } from '../../lib/motion';
import { borderWidth, colors, radius, spacing, themed } from '../../theme/tokens';
import Txt from '../Txt';

export const TOOLTIP_WIDTH = 136;

export interface ChartTooltipProps {
  title: string;
  value: string;
  /** A second small line under the value. */
  note?: string;
  /** Middle of the tooltip; it is kept inside 0..maxWidth. */
  center: number;
  top: number;
  maxWidth: number;
}

export function ChartTooltip({ title, value, note, center, top, maxWidth }: ChartTooltipProps) {
  const reduceMotion = useReducedMotion();
  const shown = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!reduceMotion) shown.value = withSpring(1, SPRING.settle);
  }, [reduceMotion, shown]);
  const animated = useAnimatedStyle(() => ({
    opacity: Math.min(1, shown.value * 1.4),
    transform: [{ scale: 0.86 + 0.14 * shown.value }],
  }));
  const left = Math.max(0, Math.min(maxWidth - TOOLTIP_WIDTH, center - TOOLTIP_WIDTH / 2));
  return (
    <Animated.View pointerEvents="none" style={[styles.box, { left, top }, animated]}>
      <Txt variant="caption" color={colors.inkSoft} align="center" numberOfLines={1} style={styles.title}>
        {title}
      </Txt>
      <Txt variant="bodySemi" align="center" numberOfLines={1}>
        {value}
      </Txt>
      {note ? (
        <Txt variant="caption" color={colors.inkSoft} align="center" numberOfLines={1} style={styles.title}>
          {note}
        </Txt>
      ) : null}
    </Animated.View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: {
      position: 'absolute',
      width: TOOLTIP_WIDTH,
      paddingVertical: spacing.xs + 2,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.sm,
      borderWidth: borderWidth.hairline,
      borderColor: colors.outline ?? colors.line,
      backgroundColor: colors.paperAlt,
      zIndex: 2,
    },
    title: { fontSize: 12, lineHeight: 16 },
  }),
);

export default ChartTooltip;
