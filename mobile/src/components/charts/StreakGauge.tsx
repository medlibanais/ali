// Circular gauge for the streak outlook: a 240-degree arc that fills to the
// predicted chance of keeping the streak tomorrow, colored red / yellow /
// green by risk band, with the percentage and band label in the middle.
// "Not enough data" draws only the empty track and a dash.
//
// The fill draws itself on the UI thread with the drawLine recipe; the
// percentage is always the exact number. One <Circle> per arc, drawn with a
// dash array, so it renders the same on Android and on web.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import Txt from '../Txt';
import { BAND_LABEL, streakBand, type StreakBand } from '../../features/analytics/streakPrediction';
import { drawLine } from '../../lib/motionRecipes';
import { useReveal } from '../../lib/useReveal';
import { colors, isDarkPalette, radius, spacing, withAlpha } from '../../theme/tokens';
import { RISK_COLORS } from '../../theme/themes';
import { useTheme } from '../../theme/useTheme';

const SWEEP = 240; // degrees of arc
const START = 150; // degrees, clockwise from 3 o'clock: the gap sits at the bottom

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface StreakGaugeProps {
  /** 0-100, or null for "Not enough data". */
  probability: number | null;
  size?: number;
  strokeWidth?: number;
}

export function bandColor(band: StreakBand): string {
  const set = isDarkPalette() ? RISK_COLORS.dark : RISK_COLORS.light;
  switch (band) {
    case 'high_risk':
      return set.high;
    case 'moderate':
      return set.moderate;
    case 'on_track':
      return set.onTrack;
    default:
      return colors.inkFaint;
  }
}

export function StreakGauge({ probability, size = 176, strokeWidth = 14 }: StreakGaugeProps) {
  const { t } = useTranslation();
  useTheme();
  const band = streakBand(probability);
  const color = bandColor(band);
  const target = probability === null ? 0 : Math.min(Math.max(probability, 0), 100) / 100;

  const r = (size - strokeWidth) / 2;
  const c = size / 2;
  const circumference = 2 * Math.PI * r;
  const arc = (circumference * SWEEP) / 360;
  const filled = arc * target;
  const { progress } = useReveal('insights.streakOutlook', drawLine, { ready: target > 0 });
  const fillProps = useAnimatedProps(() => ({ strokeDashoffset: arc - filled * progress.value }));

  return (
    <View style={styles.wrap} accessible={false}>
      <View style={{ width: size, height: size }}>
        <Svg
          width={size}
          height={size}
          style={styles.fromStart}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Circle
            cx={c}
            cy={c}
            r={r}
            stroke={withAlpha(colors.ink, 0.12)}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${arc} ${circumference}`}
            fill="none"
          />
          {band !== 'no_data' && filled > 0.5 ? (
            <AnimatedCircle
              cx={c}
              cy={c}
              r={r}
              stroke={color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${arc} ${circumference}`}
              fill="none"
              animatedProps={fillProps}
            />
          ) : null}
        </Svg>
        <View style={styles.center} pointerEvents="none">
          <Txt variant="display" color={band === 'no_data' ? colors.inkFaint : colors.ink}>
            {probability === null ? '—' : `${Math.round(target * 100)}%`}
          </Txt>
          <Txt variant="caption" color={colors.inkSoft}>
            {t('streakOutlook.tomorrow')}
          </Txt>
        </View>
      </View>
      <View style={[styles.pill, { backgroundColor: withAlpha(color, 0.16), borderColor: color }]}>
        <Txt variant="bodySemi" color={color}>
          {BAND_LABEL[band]}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
  },
  fromStart: {
    transform: [{ rotate: `${START}deg` }],
  },
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    marginTop: -spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});

export default StreakGauge;
