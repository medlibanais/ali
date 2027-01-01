// Slim XP bar at the top of Today: level, title, progress to the next level.
// XP particles fly into it, and it glows when they land. The fill animates
// on the UI thread; a level-up runs it to the end and restarts from zero.

import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Txt from '../../components/Txt';
import { appLocale } from '../../i18n';
import { DURATION } from '../../lib/motion';
import { easeStandard, glowPulse, pulseAt } from '../../lib/motionRecipes';
import { cumulativeXpForLevel, levelProgress, MAX_LEVEL, titleForLevel, xpForLevel } from '../../lib/levels';
import { useAppSelector } from '../../store/hooks';
import { colors, fonts, radius, spacing, themed, withAlpha } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import { useProgressStatus } from '../dashboard/useDashboard';
import { registerXpBar } from './anchors';

export const XpBar = memo(function XpBar() {
  const { t, i18n } = useTranslation();
  useTheme();
  const away = i18n.dir(i18n.language) === 'rtl' ? 1 : -1;
  const [width, setWidth] = useState(0);
  const totalXp = useAppSelector((state) => state.gamification.totalXp);
  const level = useAppSelector((state) => state.gamification.level);
  const status = useProgressStatus();
  const reduceMotion = useReducedMotion();
  const trackRef = useRef<View>(null);

  const progress = levelProgress(totalXp);
  const fill = useSharedValue(progress);
  const glow = useSharedValue(0);
  const shownLevel = useRef(level);

  useEffect(() => {
    if (reduceMotion) {
      fill.value = progress;
    } else if (level > shownLevel.current) {
      fill.value = withSequence(
        withTiming(1, { duration: DURATION.max, easing: easeStandard }),
        withTiming(0, { duration: 0 }),
        withTiming(progress, { duration: DURATION.max, easing: easeStandard }),
      );
    } else {
      fill.value = withTiming(progress, { duration: DURATION.max, easing: easeStandard });
    }
    shownLevel.current = level;
  }, [progress, level, reduceMotion, fill]);

  const onArrive = useCallback(() => {
    if (reduceMotion) return;
    // Many particles land one after another: one swell for all of them.
    glow.value = 0;
    glow.value = withTiming(1, { duration: glowPulse.repeat.duration });
  }, [glow, reduceMotion]);

  useEffect(
    () =>
      registerXpBar(
        (done) => {
          const node = trackRef.current;
          if (!node) {
            done(null);
            return;
          }
          node.measureInWindow((x, y, width, height) => done({ x, y, width, height }));
        },
        onArrive,
      ),
    [onArrive],
  );

  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: away * width * (1 - Math.max(0, Math.min(1, fill.value))) }],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + 0.65 * pulseAt(glow.value),
    transform: [{ scaleY: 1 + 0.8 * pulseAt(glow.value) }],
  }));

  const atMax = level >= MAX_LEVEL;
  const into = atMax ? 0 : Math.max(0, totalXp - cumulativeXpForLevel(level));
  const span = atMax ? 0 : xpForLevel(level + 1);
  const title = titleForLevel(level);
  // Level 1 with 0 XP is only the store's starting value until the first load.
  const unknown = status === 'ready' ? null : t(status === 'loading' ? 'common.loading' : 'dashboard.noData');

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={unknown ?? t('celebrations.level4', { level, title })}
      accessibilityValue={unknown ? undefined : { min: 0, max: 100, now: Math.round(progress * 100) }}
    >
      <View style={styles.labels}>
        <Txt variant="caption" color={colors.ink} numberOfLines={1} style={styles.level}>
          {unknown ?? `${t('common.levelShort', { level })} · ${title}`}
        </Txt>
        <Txt variant="caption" color={colors.inkSoft} numberOfLines={1}>
          {unknown ? '' : atMax ? t('celebrations.maxLevel') : `${into.toLocaleString(appLocale())} / ${span.toLocaleString(appLocale())} XP`}
        </Txt>
      </View>
      <View ref={trackRef} style={styles.track} collapsable={false}>
        <Animated.View style={[styles.glow, glowStyle, { width: `${progress * 100}%` }]} pointerEvents="none" />
        <View style={styles.clip} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 ? <Animated.View style={[styles.fill, fillStyle]} /> : null}
        </View>
      </View>
    </View>
  );
});

const styles = themed(() =>
  StyleSheet.create({
    wrap: {
      marginTop: spacing.md,
    },
    labels: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: spacing.xs + 2,
    },
    level: {
      fontFamily: fonts.bodySemi,
      flexShrink: 1,
      marginEnd: spacing.sm,
    },
    track: {
      height: 6,
      borderRadius: radius.pill,
      backgroundColor: withAlpha(colors.ink, 0.14),
    },
    clip: { flex: 1, borderRadius: radius.pill, overflow: 'hidden' },
    fill: {
      height: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.gold,
    },
    glow: {
      position: 'absolute',
      start: 0,
      top: -3,
      bottom: -3,
      borderRadius: radius.pill,
      backgroundColor: withAlpha(colors.gold, 0.35),
    },
  }),
);

export default XpBar;
