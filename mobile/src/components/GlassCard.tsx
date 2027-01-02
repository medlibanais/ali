// GlassCard: the frosted panel every dashboard card sits on. The glass is a
// translucent fill with baked light, not a real blur: a screen full of cards
// would need one blur layer each, which mid-range Android phones cannot draw
// at 60 fps. Only the floating dock really blurs.

import React, { memo } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import {
  borderWidth,
  colors,
  glassColors,
  isDarkPalette,
  layout,
  radius,
  softShadow,
  spacing,
  themed,
  withAlpha,
} from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { PressableScale } from './Motion';

interface GlassCardBase {
  children: React.ReactNode;
  /**
   * hero: clearer glass, for the one leading card of a screen.
   * stat: grows to the height of its neighbour in a BentoRow.
   * list: less space at the bottom, because rows bring their own height.
   */
  variant?: 'hero' | 'stat' | 'list';
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  testID?: string;
}

/** A card that can be pressed must say what it does. */
export type GlassCardProps = GlassCardBase &
  (
    | { onPress?: () => void; accessibilityLabel: string; accessibilityHint?: string }
    | { onPress?: undefined; accessibilityLabel?: undefined; accessibilityHint?: undefined }
  );

// Two tiny alpha masks, tinted with theme colors. Android draws every Svg into
// a bitmap of its full size (megabytes per card); these are decoded once,
// shared by all cards and stretched by the GPU.
/** 64x1: clear at both ends, full in the middle. */
const EDGE_MASK = {
  uri: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAAABCAQAAADEZGCcAAAAZ0lEQVR42nWNMRGAMAAD2zuWbqxd2WsAAxhAQR3goApwUAUYqAEMdGdlZevCXZ8YIGuSf4PBMuAY8UwEZhZWIhuJncxB4aRycfPQeOn8pattWt1aV72K3lmUJFoUdRE9yOJlc7JazAdouGSdYApcuQAAAABJRU5ErkJggg==',
};
/** 1x32: clear at the top, full at the bottom. */
const SHADE_MASK = {
  uri: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAgCAQAAAB57NqRAAAATElEQVR42nXCMRWCAABAwXsubo7sBiCBDWxgBCNQgQhGsIENLGAAZkc2Bj8JvHfi74OOOmnQWaMuuuqmuybNeuipl976aNFXqzb91A4I5yv22njuvQAAAABJRU5ErkJggg==',
};

/** The light on the top edge and, on dark glass, the falloff below it. The
 *  falloff only darkens, so it never costs text any contrast. */
function GlassLight() {
  const sheen = glassColors().sheen;
  return (
    <View pointerEvents="none" style={styles.light}>
      {isDarkPalette() ? (
        <Image source={SHADE_MASK} resizeMode="stretch" fadeDuration={0} tintColor={withAlpha(colors.paper, 0.22)} style={styles.shade} />
      ) : null}
      <Image source={EDGE_MASK} resizeMode="stretch" fadeDuration={0} tintColor={sheen} style={styles.sheen} />
    </View>
  );
}

// Where the card sits among its neighbours; everything else is its inside.
const PLACEMENT =
  /^(flex(Grow|Shrink|Basis)?|alignSelf|margin.*|(min|max)?([wW]idth|[hH]eight)|aspectRatio|position|top|bottom|left|right|start|end|zIndex)$/;

/** A pressable card is two views: the touch area takes the placement. */
function splitStyle(style: StyleProp<ViewStyle>): { outer: ViewStyle; inner: ViewStyle } {
  const entries = Object.entries(StyleSheet.flatten(style) ?? {});
  return {
    outer: Object.fromEntries(entries.filter(([key]) => PLACEMENT.test(key))) as ViewStyle,
    inner: Object.fromEntries(entries.filter(([key]) => !PLACEMENT.test(key))) as ViewStyle,
  };
}

export const GlassCard = memo(function GlassCard({
  children,
  variant,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  padded = true,
  testID,
}: GlassCardProps) {
  useTheme();
  const look = [
    styles.card,
    variant === 'hero' && styles.hero,
    padded && styles.padded,
    padded && variant === 'list' && styles.listPadding,
  ];
  const placed = [variant === 'stat' && styles.stat, style];

  if (!onPress) {
    return (
      <View
        testID={testID}
        style={[look, placed]}
        accessible={accessibilityLabel ? true : undefined}
        accessibilityRole={accessibilityLabel ? 'summary' : undefined}
        accessibilityLabel={accessibilityLabel}
      >
        <GlassLight />
        {children}
      </View>
    );
  }
  const { outer, inner } = splitStyle(placed);
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      outerStyle={outer}
      style={({ pressed }) => [look, styles.fill, inner, pressed && styles.pressed]}
    >
      <GlassLight />
      {children}
    </PressableScale>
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
    hero: { backgroundColor: glass.hero },
    pressed: { backgroundColor: glass.pressed },
    stat: { flexGrow: 1 },
    fill: { flexGrow: 1 },
    padded: { padding: spacing.lg },
    listPadding: { paddingBottom: spacing.sm },
    // Clips the light here, not on the card: a chart tooltip may leave the card.
    light: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: radius.card - borderWidth.hairline,
      overflow: 'hidden',
    },
    shade: {
      position: 'absolute',
      top: 0,
      start: 0,
      width: '100%',
      height: '100%',
    },
    // Starts where the round corner ends.
    sheen: {
      position: 'absolute',
      top: 0,
      start: radius.card,
      end: radius.card,
      height: 1,
    },
    row: {
      flexDirection: 'row',
      gap: layout.gap,
    },
  });
});

export default GlassCard;
