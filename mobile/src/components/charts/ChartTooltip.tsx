// ChartTooltip: the near-black bubble that names a picked point. It measures
// itself while invisible, springs in from the point, and glides when the
// point changes. Position is in px from the parent's top left corner in every
// language, like the charts; only the text inside mirrors in Arabic.
//
// For the charts that use it:
// - Mount it while something is selected and keep it mounted: no `key` per
//   point, or it springs in again instead of gliding.
// - Last child of a `position: relative` view. It may rise above that view,
//   so no parent up to the card may set overflow: 'hidden',
//   needsOffscreenAlphaCompositing, renderToHardwareTextureAndroid or
//   removeClippedSubviews. Below the card the next card covers it.
// - Screen readers: pass every new point, also during a drag. The bubble
//   speaks only after it has shown the same text for SPEAK_AFTER ms, so a
//   drag is silent and the point where it rests is read once. Keep the
//   chart's aria-valuetext, but add no other live region or announcement.

import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { isRtlLanguage } from '../../i18n/languages';
import { tooltipSpring } from '../../lib/motionRecipes';
import { playTo, useReveal } from '../../lib/useReveal';
import { borderWidth, colors, glassColors, isDarkPalette, radius, spacing, themed } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import Txt from '../Txt';

export interface ChartTooltipProps {
  /** Bold first line: "Health", "Dec 18". */
  title: string;
  /** Quiet text after the dot: "Score, 28 days". */
  label?: string;
  /** Already formatted, or "No data". */
  value: string;
  /** Color of the dot; no dot when unset. */
  color?: string;
  /** One more quiet line. */
  note?: string;
  /** The touched point, in px inside the parent. */
  x: number;
  y: number;
  /** Size of the parent. The bubble stays inside it sideways. */
  bounds: { width: number; height: number };
}

const MIN_WIDTH = 120;
const MAX_WIDTH = 220;
/** Distance to the point, so the finger does not cover the bubble. */
const OFFSET = 14;
/** How far it may rise above the parent: about a card header with its number. */
const HEADROOM = 96;
/** How far it may hang below the parent: the padding of a card. */
const FOOTROOM = spacing.lg;
/** The card header and the text grow with the phone's font size up to here. */
const MAX_FONT_SCALE = 1.3;
/** ms without a change before a screen reader hears the point. */
export const SPEAK_AFTER = 300;

interface Size {
  width: number;
  height: number;
}

/** Where the bubble goes: above the point, or below it when only that fits. */
export function placeTooltip(
  point: { x: number; y: number },
  size: Size,
  bounds: Size,
  headroom = HEADROOM,
): { left: number; top: number; below: boolean } {
  const left = Math.max(0, Math.min(bounds.width - size.width, point.x - size.width / 2));
  const above = point.y - OFFSET - size.height;
  const under = point.y + OFFSET;
  const below = above < -headroom && under + size.height <= bounds.height + FOOTROOM;
  return { left: Math.round(left), top: Math.round(below ? under : Math.max(-headroom, above)), below };
}

/** What a screen reader says: "Health, Score, 82, 5 days above 70". */
export function tooltipText({ title, label, value, note }: Pick<ChartTooltipProps, 'title' | 'label' | 'value' | 'note'>): string {
  return [title, label, value, note].filter(Boolean).join(', ');
}

export function ChartTooltip({ title, label, value, color, note, x, y, bounds }: ChartTooltipProps) {
  useTheme();
  const { i18n } = useTranslation();
  const fontScale = Math.max(1, Math.min(MAX_FONT_SCALE, useWindowDimensions().fontScale));
  const reduceMotion = useReducedMotion();

  const [size, setSize] = useState<Size | null>(null);
  const measure = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((cur) => (cur && cur.width === width && cur.height === height ? cur : { width, height }));
  };
  const width = size?.width ?? 0;
  const { left, top, below } = placeTooltip({ x, y }, size ?? { width: 0, height: 0 }, bounds, HEADROOM * fontScale);

  const atX = useSharedValue(0);
  const atY = useSharedValue(0);
  const placed = useRef(false);
  const ready = size !== null;
  useEffect(() => {
    if (!ready) return;
    const glide = placed.current && !reduceMotion;
    placed.current = true;
    // The recipe's spring keeps its speed when a drag changes the target; a
    // timing would start from zero at every point and fall behind.
    atX.value = glide ? playTo(left, tooltipSpring, 'repeat') : left;
    atY.value = glide ? playTo(top, tooltipSpring, 'repeat') : top;
  }, [ready, left, top, reduceMotion, atX, atY]);

  // Plays once per mount, so a glide never replays it.
  const { form, progress } = useReveal(null, tooltipSpring, { ready });
  const maxLeft = Math.max(0, bounds.width - width);
  const place = useAnimatedStyle(() => ({
    transform: [{ translateX: Math.max(0, Math.min(maxLeft, atX.value)) }, { translateY: atY.value }],
  }));
  const rise = below ? -form.rise : form.rise;
  const { scaleFrom } = form;
  const enter = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, progress.value)),
    transform: [
      { translateY: (1 - progress.value) * rise },
      { scale: scaleFrom + (1 - scaleFrom) * progress.value },
    ],
  }));
  // Whole px only: React Native does not parse decimals here.
  const originX = Math.round(Math.max(0, Math.min(width, x - left)));

  const text = tooltipText({ title, label, value, note });
  const [spoken, setSpoken] = useState<string>();
  useEffect(() => {
    const timer = setTimeout(() => setSpoken(text), SPEAK_AFTER);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <Animated.View
      pointerEvents="none"
      onLayout={measure}
      style={[
        styles.place,
        { minWidth: Math.min(MIN_WIDTH, bounds.width), maxWidth: Math.min(MAX_WIDTH * fontScale, bounds.width) },
        place,
      ]}
    >
      {/* A live region without children: Android reads it out once for each
          new label. Around the texts it would speak for every one of them. */}
      <View
        accessible={spoken !== undefined}
        accessibilityLabel={spoken}
        accessibilityLiveRegion="polite"
        style={StyleSheet.absoluteFill}
      />
      <Animated.View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.bubble,
          // The charts around it are always left to right.
          { direction: isRtlLanguage(i18n.language) ? 'rtl' : 'ltr', transformOrigin: `${originX}px ${below ? '0%' : '100%'}` },
          enter,
        ]}
      >
        <Txt variant="bodySemi" numberOfLines={2} style={styles.hug}>
          {title}
        </Txt>
        <View style={styles.row}>
          {color ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
          {label ? (
            <Txt variant="caption" numberOfLines={2} style={styles.label}>
              {label}
            </Txt>
          ) : null}
          <Txt variant="bodySemi" numberOfLines={1} style={styles.value}>
            {value}
          </Txt>
        </View>
        {note ? (
          <Txt variant="caption" numberOfLines={2} style={styles.hug}>
            {note}
          </Txt>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    place: { position: 'absolute', left: 0, top: 0, zIndex: 10 },
    // No shadow: Android would draw it as a grey box behind the bubble.
    bubble: {
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.sm,
      borderWidth: borderWidth.hairline,
      // Light glass has no border, and there the bubble is as white as the card.
      borderColor: isDarkPalette() ? glassColors().border : colors.line,
      backgroundColor: glassColors().tooltip,
      gap: 2,
    },
    hug: { alignSelf: 'flex-start' },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    // Takes the free space, which puts the value at the end.
    label: { flexGrow: 1, flexShrink: 1, marginEnd: spacing.sm },
    value: { flexShrink: 0, fontVariant: ['tabular-nums'] },
  }),
);

export default ChartTooltip;
