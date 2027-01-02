// Motion: small, shared animation helpers that keep the app feeling fluid.
// - FadeInUp: content eases into place when it mounts. `fromX` lets it enter
//   from the side of whatever was tapped (origin awareness); `delay` staggers
//   a list; `revealKey` makes later visits shorter. With reduced motion it
//   only fades.
// - PressableScale: a Pressable that sinks when pressed and comes back
//   without a bounce. The spring starts from wherever the scale is, so it can
//   be interrupted at any moment, and sliding the finger off cancels the
//   press. With reduced motion it stays still.
// Both run on the UI thread (Reanimated). useFloat is still React Native's
// Animated, because its callers put the value in an Animated.View from there.
// Timings live in lib/motionRecipes.ts.

import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated as RNAnimated,
  Easing as RNEasing,
  Platform,
  Pressable,
  PressableProps,
  StyleProp,
  ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { cardRise, PRESS_SPRING } from '../lib/motionRecipes';
import { useReveal } from '../lib/useReveal';

/** React Native's own Animated has no native driver on web. */
export const useNative = Platform.OS !== 'web';

export interface FadeInUpProps {
  children: React.ReactNode;
  /** Delay in ms, handy for staggering a list. */
  delay?: number;
  /** Starting offset below, in px. */
  distance?: number;
  /** Starting offset sideways, in px: enter from the side that was tapped. */
  fromX?: number;
  /**
   * Name of this entrance, e.g. 'insights.line'. The first mount in a session
   * plays in full, later ones are short and start at once.
   */
  revealKey?: string;
  style?: StyleProp<ViewStyle>;
}

export function FadeInUp({
  children,
  delay = 0,
  distance = cardRise.first.rise,
  fromX = 0,
  revealKey,
  style,
}: FadeInUpProps) {
  // The card is there before its data, so it must not use up the first visit
  // of a chart inside it that has the same name.
  const { form, progress } = useReveal(revealKey ? `card:${revealKey}` : null, cardRise, { delay });
  // Shorter on a repeat visit, 0 with reduced motion.
  const travel = form.rise / cardRise.first.rise;
  const dx = fromX * travel;
  const dy = distance * travel;
  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateX: (1 - progress.value) * dx }, { translateY: (1 - progress.value) * dy }],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

export interface PressableScaleProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  /** Scale while pressed. */
  pressedScale?: number;
  /** Layout of the touch area itself, e.g. to share a row. */
  outerStyle?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

export function PressableScale({
  style,
  pressedScale = 0.97,
  outerStyle,
  onPressIn,
  onPressOut,
  children,
  ...rest
}: PressableScaleProps) {
  const scale = useSharedValue(1);
  const reduceMotion = useReducedMotion();
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const to = (value: number) => {
    if (!reduceMotion) scale.value = withSpring(value, PRESS_SPRING);
  };

  return (
    <Pressable
      {...rest}
      style={outerStyle}
      onPressIn={(e) => {
        if (!rest.disabled) to(pressedScale);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        to(1);
        onPressOut?.(e);
      }}
    >
      {(state) => (
        <Animated.View style={[typeof style === 'function' ? style(state) : style, animated]}>
          {children}
        </Animated.View>
      )}
    </Pressable>
  );
}

/** A slow, endless up-and-down drift. Returns a translateY value. */
export function useFloat(amplitude = 4, duration = 2600, delay = 0) {
  const t = useRef(new RNAnimated.Value(0)).current;
  // Less motion asked for: hold still (an endless loop draws every frame).
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (reduceMotion) {
      t.setValue(0);
      return undefined;
    }
    const loop = RNAnimated.loop(
      RNAnimated.sequence([
        RNAnimated.timing(t, {
          toValue: 1,
          duration: duration / 2,
          easing: RNEasing.inOut(RNEasing.sin),
          useNativeDriver: useNative,
        }),
        RNAnimated.timing(t, {
          toValue: 0,
          duration: duration / 2,
          easing: RNEasing.inOut(RNEasing.sin),
          useNativeDriver: useNative,
        }),
      ]),
    );
    const run = RNAnimated.sequence([RNAnimated.delay(delay), loop]);
    run.start();
    return () => run.stop();
  }, [t, duration, delay, reduceMotion]);
  // Same node across re-renders: a new interpolation on every render would
  // make Animated detach and re-attach the transform mid-loop.
  return useMemo(
    () => t.interpolate({ inputRange: [0, 1], outputRange: [0, -amplitude] }),
    [t, amplitude],
  );
}
