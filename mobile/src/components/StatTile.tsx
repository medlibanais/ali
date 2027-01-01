// StatTile: a half-width bento card with one number, in the same order as the
// big cards: CardHeader, then whatever the tile draws, then a caption.

import React, { memo, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import BigNumber from './BigNumber';
import CardHeader from './CardHeader';
import GlassCard from './GlassCard';
import { PressableScale } from './Motion';
import Txt from './Txt';

export interface StatTileProps {
  label: string;
  /** null shows "No data". Omit when `children` draw the number themselves. */
  value?: number | null;
  /** Small word after the number, e.g. "days". */
  unit?: string;
  /** One short word in the corner. */
  chip?: string;
  /** Counts up once per session under this name; unset: once per tile. */
  revealKey?: string;
  caption?: string;
  /** What a screen reader says for the whole tile. */
  accessibilityLabel: string;
  onPress?: () => void;
  /** Drawn behind everything in the card, e.g. a GlowBurst. */
  behind?: React.ReactNode;
  children?: React.ReactNode;
  testID?: string;
}

export const StatTile = memo(function StatTile({
  label,
  value,
  unit,
  chip,
  revealKey,
  caption,
  accessibilityLabel,
  onPress,
  behind,
  children,
  testID,
}: StatTileProps) {
  useTheme();
  // The tile changes its wrapper when it becomes pressable, which mounts the
  // number again. A name that stays keeps it from counting a second time.
  const ownKey = useId();
  const body = (
    <GlassCard style={styles.fill}>
      {behind}
      <CardHeader
        title={label}
        chip={chip}
        value={value === undefined ? null : <BigNumber value={value} size="statSmall" revealKey={revealKey ?? ownKey} />}
        unit={value === null ? undefined : unit}
      />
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
  caption: { marginTop: 'auto', paddingTop: spacing.sm },
});

export default StatTile;
