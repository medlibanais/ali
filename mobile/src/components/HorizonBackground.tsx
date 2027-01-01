// HorizonBackground: the dusk sky behind every screen. A small photographic
// image covers the window, never the scroll content, and drifts a little when
// the screen scrolls. Themes without a horizon keep their soft ambient glows.
//
// Cost: each mounted screen has its own views, but the Android image cache
// shares one decoded sky between them. The gradients and the grain get a
// bitmap as large as their view, so they are laid out small and scaled up.

import React, { memo, useId } from 'react';
import {
  Dimensions,
  Image,
  PixelRatio,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
} from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { HorizonColors } from '../theme/themes';
import { useTheme } from '../theme/useTheme';
import Ambient from './Ambient';

const SKY = require('../../assets/images/horizon-dusk.webp') as ImageSourcePropType;
const GRAIN = require('../../assets/images/grain.webp') as ImageSourcePropType;
/** Height over width of the sky image. */
const SKY_RATIO = 1600 / 720;
const GRAIN_OPACITY = 0.5;
const BANDS_SCALE = 4;

/** The furthest the sky moves, and the scroll distance that takes it there. */
export const DRIFT = 24;
const DRIFT_SCROLL = 1200;

/** How far the sky has moved up at a scroll offset: 0 to -DRIFT. */
export function skyDrift(offset: number): number {
  'worklet';
  return -DRIFT * Math.min(1, Math.max(0, offset / DRIFT_SCROLL));
}

/** Fills width x height with a view laid out `by` times smaller. */
function scaledUp(width: number, height: number, by: number) {
  const w = Math.ceil(width / by);
  const h = Math.ceil(height / by);
  return {
    position: 'absolute' as const,
    width: w,
    height: h,
    left: (width - w) / 2,
    top: (height - h) / 2,
    transform: [{ scale: by }],
  };
}

type Band = [offset: number, color: string, opacity: number];

/** The sky in plain gradients, for the moment before the image is decoded. */
const skyBands = (h: HorizonColors, paper: string): Band[] => [
  [0, h.sky, 0.6],
  [0.28, h.sky, 0.95],
  [0.41, h.haze, 0.95],
  [0.46, h.rose, 0.6],
  [0.48, h.amber, 0.6],
  [0.52, h.sky, 0.4],
  [0.64, h.amber, 0.14],
  [1, paper, 1],
];

// The least shade that keeps `ink` at 4.5:1 or more on the brightest part of
// the image, measured on a 360x800 screen. It darkens the band, not the sea.
const shadeBands = (paper: string): Band[] => [
  [0, paper, 0],
  [0.12, paper, 0.1],
  [0.32, paper, 0.1],
  [0.4, paper, 0.19],
  [0.455, paper, 0.31],
  [0.49, paper, 0.31],
  [0.53, paper, 0],
];

function Bands({ width, height, bands }: { width: number; height: number; bands: Band[] }) {
  // Every mounted tab paints its own sky; ids must be unique per instance
  // or web resolves url(#id) to a hidden tab's gradient.
  const id = `hz${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const box = scaledUp(width, height, BANDS_SCALE);
  return (
    <View style={box}>
      <Svg width={box.width} height={box.height}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            {bands.map(([offset, color, opacity]) => (
              <Stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={box.width} height={box.height} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

function Dusk({ horizon, paper, scrollY }: { horizon: HorizonColors; paper: string; scrollY: SharedValue<number> }) {
  const reduceMotion = useReducedMotion();
  const window = useWindowDimensions();
  const { width } = window;
  // On Android the window height can leave out the status bar the sky shows
  // behind. Fixed sizes also keep the sky still when the keyboard opens.
  const height =
    Platform.OS === 'web' ? window.height : Math.max(window.height, Dimensions.get('screen').height);
  // On wide windows the image is taller than the screen: center it, so the
  // gradients stay lined up with its horizon.
  const skyHeight = Math.max(height + DRIFT, width * SKY_RATIO);
  const top = (height + DRIFT - skyHeight) / 2;
  const drift = useAnimatedStyle(() => ({
    transform: [{ translateY: reduceMotion ? 0 : skyDrift(scrollY.value) }],
  }));

  return (
    <View
      style={styles.window}
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[styles.sky, { top, width, height: skyHeight }, drift]}>
        {/* Stays mounted: Android drops the image of a hidden tab and may have
            to decode it again when the tab comes back. */}
        <Bands width={width} height={skyHeight} bands={skyBands(horizon, paper)} />
        <Image source={SKY} style={{ width, height: skyHeight }} resizeMode="cover" fadeDuration={0} />
        <Bands width={width} height={skyHeight} bands={shadeBands(paper)} />
      </Animated.View>
      <Image
        source={GRAIN}
        // Android tiles in device pixels, web in CSS pixels.
        style={[scaledUp(width, height, Platform.OS === 'web' ? 1 : PixelRatio.get()), styles.grain]}
        resizeMode="repeat"
        fadeDuration={0}
      />
    </View>
  );
}

export const HorizonBackground = memo(function HorizonBackground({ scrollY }: { scrollY: SharedValue<number> }) {
  const { horizon, paper } = useTheme().colors;
  if (!horizon) return <Ambient />;
  return <Dusk horizon={horizon} paper={paper} scrollY={scrollY} />;
});

const styles = StyleSheet.create({
  window: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  sky: { position: 'absolute', left: 0 },
  grain: { opacity: GRAIN_OPACITY },
});

export default HorizonBackground;
