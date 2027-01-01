// StatTile: a half-width bento card with one number. The number counts up
// once, the first time it appears; later changes show at once.

import React, { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { appLocale } from '../i18n';
import { DURATION } from '../lib/motion';
import { colors, spacing } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import GlassCard from './GlassCard';
import { PressableScale } from './Motion';
import Txt, { type TxtVariant } from './Txt';

/** 0 to `value` in DURATION.max, once per mount. */
export function useCountUp(value: number): number {
  const reduceMotion = useReducedMotion();
  const played = useRef(reduceMotion || value === 0);
  const [shown, setShown] = useState(played.current ? value : 0);
  useEffect(() => {
    if (played.current) {
      // Nothing to count yet (still 0): the first real number may animate.
      if (value === 0 || shown !== 0 || reduceMotion) {
        setShown(value);
        return undefined;
      }
    }
    played.current = true;
    const start = Date.now();
    let frame = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / DURATION.max);
      setShown(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // `shown` is read once per new value, not followed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduceMotion]);
  return shown;
}

export function CountUp({
  value,
  variant = 'stat',
  style,
}: {
  value: number;
  variant?: TxtVariant;
  style?: StyleProp<TextStyle>;
}) {
  const shown = useCountUp(Math.round(value));
  return (
    <Txt variant={variant} style={style} numberOfLines={1}>
      {shown.toLocaleString(appLocale())}
    </Txt>
  );
}

export interface StatTileProps {
  label: string;
  /** Omit when `children` draw the number themselves (the score ring). */
  value?: number;
  /** Small word after the number, e.g. "days". */
  unit?: string;
  caption?: string;
  /** What a screen reader says for the whole tile. */
  accessibilityLabel: string;
  onPress?: () => void;
  children?: React.ReactNode;
  testID?: string;
}

export const StatTile = memo(function StatTile({
  label,
  value,
  unit,
  caption,
  accessibilityLabel,
  onPress,
  children,
  testID,
}: StatTileProps) {
  useTheme();
  const body = (
    <GlassCard style={styles.fill}>
      <Txt variant="meta" numberOfLines={1}>
        {label}
      </Txt>
      {value !== undefined ? (
        <View style={styles.numberRow}>
          <CountUp value={value} />
          {unit ? (
            <Txt variant="caption" style={styles.unit} numberOfLines={1}>
              {unit}
            </Txt>
          ) : null}
        </View>
      ) : null}
      {children}
      {caption ? (
        <Txt variant="caption" color={colors.inkSoft} numberOfLines={2} style={styles.caption}>
          {caption}
        </Txt>
      ) : null}
    </GlassCard>
  );
  if (!onPress) {
    return (
      <View testID={testID} style={styles.tile} accessible accessibilityRole="summary" accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      outerStyle={styles.tile}
      style={styles.fill}
    >
      {body}
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  tile: { flex: 1, flexBasis: 0, minWidth: 0 },
  fill: { flexGrow: 1 },
  numberRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: spacing.sm },
  unit: { marginStart: spacing.xs, flexShrink: 1 },
  caption: { marginTop: 'auto', paddingTop: spacing.sm },
});

export default StatTile;
