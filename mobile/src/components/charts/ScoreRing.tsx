// The life score as a ring that fills clockwise from 12 o'clock.

import React, { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { DURATION, EASE_STANDARD } from '../../lib/motion';
import { colors, withAlpha } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import BigNumber from '../BigNumber';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const EASE = Easing.bezier(...EASE_STANDARD);

export const ScoreRing = memo(function ScoreRing({ value, size = 100 }: { value: number; size?: number }) {
  useTheme();
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const stroke = 8;
  const r = (size - stroke) / 2;
  const around = 2 * Math.PI * r;
  const reduceMotion = useReducedMotion();
  const fill = useSharedValue(reduceMotion ? clamped / 100 : 0);
  useEffect(() => {
    fill.value = reduceMotion ? clamped / 100 : withTiming(clamped / 100, { duration: DURATION.max, easing: EASE });
  }, [clamped, fill, reduceMotion]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: around * (1 - fill.value) }));
  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Svg width={size} height={size} style={[StyleSheet.absoluteFill, styles.fromTop]}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={withAlpha(colors.ink, 0.1)} strokeWidth={stroke} fill="none" />
        {clamped > 0 ? (
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={colors.accent}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${around} ${around}`}
            fill="none"
            animatedProps={animatedProps}
          />
        ) : null}
      </Svg>
      <BigNumber value={clamped} size="statSmall" revealKey="today.lifeScore" />
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  fromTop: { transform: [{ rotate: '-90deg' }] },
});

export default ScoreRing;
