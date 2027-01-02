// One soft swell of light behind a card's content, for a small win. Plays
// once per session under its name and never loops. Draws nothing when the
// phone asks for less motion.

import React, { useId } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { glowPulse, pulseAt } from '../lib/motionRecipes';
import { useReveal } from '../lib/useReveal';
import { colors } from '../theme/tokens';

export function GlowBurst({ name, color = colors.gold }: { name: string; color?: string }) {
  const { progress } = useReveal(name, glowPulse);
  const id = `glow-${useId().replace(/:/g, '')}`;
  const style = useAnimatedStyle(() => {
    const light = pulseAt(progress.value);
    return { opacity: light, transform: [{ scale: 0.8 + 0.4 * light }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="45%" r="60%">
            <Stop offset="0" stopColor={color} stopOpacity={0.55} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

export default GlowBurst;
