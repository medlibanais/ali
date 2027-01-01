// HorizonBackground: a full-screen dusk sky behind every screen. Deep indigo
// at the top, a warm amber and rose band low on the screen. Plain SVG
// gradients: no image to download and nothing that animates, so it is drawn
// once per screen size and theme. Themes without a horizon keep their soft
// ambient glows.

import React, { memo, useId } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { HorizonColors } from '../theme/themes';
import { useTheme } from '../theme/useTheme';
import Ambient from './Ambient';

const Sky = memo(function Sky({ width, height, horizon }: { width: number; height: number; horizon: HorizonColors }) {
  // Every mounted tab paints its own sky; ids must be unique per instance
  // or web resolves url(#id) to a hidden tab's gradient.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const id = (name: string) => `hz${name}${uid}`;
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={horizon.sky} stopOpacity={0.62} />
          <Stop offset="0.3" stopColor={horizon.sky} stopOpacity={0.22} />
          <Stop offset="0.58" stopColor={horizon.haze} stopOpacity={0.14} />
          <Stop offset="0.82" stopColor={horizon.rose} stopOpacity={0.2} />
          <Stop offset="1" stopColor={horizon.amber} stopOpacity={0.12} />
        </LinearGradient>
        <RadialGradient id={id('rose')} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={horizon.rose} stopOpacity={0.32} />
          <Stop offset="0.55" stopColor={horizon.rose} stopOpacity={0.1} />
          <Stop offset="1" stopColor={horizon.rose} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id={id('amber')} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={horizon.amber} stopOpacity={0.34} />
          <Stop offset="0.5" stopColor={horizon.amber} stopOpacity={0.13} />
          <Stop offset="1" stopColor={horizon.amber} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill={`url(#${id('sky')})`} />
      <Ellipse cx={width * 0.28} cy={height * 0.84} rx={width * 0.95} ry={height * 0.24} fill={`url(#${id('rose')})`} />
      <Ellipse cx={width * 0.78} cy={height * 0.93} rx={width * 0.85} ry={height * 0.17} fill={`url(#${id('amber')})`} />
    </Svg>
  );
});

export const HorizonBackground = memo(function HorizonBackground() {
  const { horizon } = useTheme().colors;
  const { width, height } = useWindowDimensions();
  if (!horizon) return <Ambient />;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Sky width={width} height={height} horizon={horizon} />
    </View>
  );
});

export default HorizonBackground;
