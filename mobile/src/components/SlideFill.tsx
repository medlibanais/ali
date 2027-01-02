// The moving part of a progress bar: as wide as its track, it slides in from
// the start edge. Put it in a track that hides its overflow, and only once the
// track's width is known. On Android a view that is added later than its
// animated style can miss the style, and a bar then looks full.

import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { isRtlLanguage } from '../i18n/languages';

export interface SlideFillProps {
  /** 0 to 1. */
  progress: SharedValue<number>;
  /** Measured width of the track. */
  width: number;
  style?: StyleProp<ViewStyle>;
}

export function SlideFill({ progress, width, style }: SlideFillProps) {
  const { i18n } = useTranslation();
  const away = isRtlLanguage(i18n.language) ? width : -width;
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: away * (1 - Math.max(0, Math.min(1, progress.value))) }],
  }));
  return <Animated.View style={[style, slide]} />;
}

export default SlideFill;
