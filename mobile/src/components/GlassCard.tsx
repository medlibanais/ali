// GlassCard: the frosted panel every dashboard card sits on. The glass is a
// translucent fill with a light top edge, not a real blur: a screen full of
// cards would need one blur layer each, which mid-range Android phones
// cannot draw at 60 fps. Only the floating dock really blurs.

import React, { memo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { borderWidth, glassColors, isDarkPalette, layout, radius, softShadow, spacing, themed } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

export interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  testID?: string;
}

export const GlassCard = memo(function GlassCard({ children, style, padded = true, testID }: GlassCardProps) {
  useTheme();
  return (
    <View testID={testID} style={[styles.card, padded && styles.padded, style]}>
      <View pointerEvents="none" style={styles.sheen} />
      {children}
    </View>
  );
});

/** Two cards side by side; each takes half of the row. */
export function BentoRow({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

const styles = themed(() => {
  const glass = glassColors();
  const dark = isDarkPalette();
  return StyleSheet.create({
    card: {
      borderRadius: radius.card,
      borderWidth: dark ? borderWidth.hairline : 0,
      borderColor: glass.border,
      backgroundColor: glass.fill,
      ...softShadow(1),
      // Android draws elevation as a grey box behind a see-through fill.
      ...(dark ? { elevation: 0 } : null),
    },
    padded: {
      padding: spacing.lg,
    },
    sheen: {
      position: 'absolute',
      top: 0,
      // Inset past the rounded corners, so the light follows the edge.
      start: radius.card * 0.7,
      end: radius.card * 0.7,
      height: 1,
      backgroundColor: glass.sheen,
    },
    row: {
      flexDirection: 'row',
      gap: layout.gap,
    },
  });
});

export default GlassCard;
