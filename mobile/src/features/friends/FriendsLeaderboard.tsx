// Weekly XP leaderboard with live reordering.
//
// Rows have a fixed height and sit at slot * rowHeight inside a container
// of known height. When a friend's XP changes and the order
// moves, each row glides to its new slot with Reanimated (a subtle slide
// up for whoever climbs), and the XP number briefly lights up. This works
// the same on Android and web (no layout-animation APIs needed).

import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import ProfileAvatar from '../../components/ProfileAvatar';
import Txt from '../../components/Txt';
import { CheckGlyph, ThumbUpGlyph } from '../../components/icons';
import { formatNumber } from '../../lib/formatNumber';
import { DURATION } from '../../lib/motion';
import { easeStandard, glowPulse, pulseAt } from '../../lib/motionRecipes';
import { playTo } from '../../lib/useReveal';
import { accentInk, borderWidth, colors, layout, radius, spacing, themed, withAlpha } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import { cheerCooldownLeft, displayName, type RankedRow } from './logic';

/** Holds two lines of text up to a font scale of 1.3; grows beyond that. */
const ROW_HEIGHT = 72;

export interface FriendsLeaderboardProps {
  rows: RankedRow[];
  /** Row id that just gained XP, for a short highlight. */
  pulseId: string | null;
  /** Bumps on every XP event so the same id can pulse twice. */
  pulseTick: number;
  onCheer: (row: RankedRow) => void;
  cheeringId: string | null;
  /** Current time in ms; passed in so cooldowns re-render on a timer. */
  now: number;
}

export function FriendsLeaderboard({
  rows,
  pulseId,
  pulseTick,
  onCheer,
  cheeringId,
  now,
}: FriendsLeaderboardProps) {
  const { t } = useTranslation();
  useTheme();
  const { fontScale } = useWindowDimensions();
  const rowHeight = Math.round(ROW_HEIGHT * Math.max(1, fontScale / 1.3));
  return (
    <View
      style={[styles.list, { height: rows.length * rowHeight }]}
      accessibilityRole="list"
      accessibilityLabel={t('friends.thisWeekSLeaderboard')}
    >
      {rows.map((row, index) => (
        <LeaderboardRow
          key={row.id}
          row={row}
          index={index}
          height={rowHeight}
          pulse={pulseId === row.id ? pulseTick : 0}
          onCheer={onCheer}
          cheering={cheeringId === row.id}
          cooling={cheerCooldownLeft(row.last_cheered_at, now) > 0}
        />
      ))}
    </View>
  );
}

interface RowProps {
  row: RankedRow;
  index: number;
  height: number;
  pulse: number;
  onCheer: (row: RankedRow) => void;
  cheering: boolean;
  cooling: boolean;
}

function LeaderboardRow({ row, index, height, pulse, onCheer, cheering, cooling }: RowProps) {
  const { t, i18n } = useTranslation();
  const slot = useSharedValue(index);
  const glow = useSharedValue(0);
  // The first render places the row; later index changes glide.
  const lastIndex = useRef(index);

  // With reduced motion Reanimated jumps to the end of both by itself.
  useEffect(() => {
    if (lastIndex.current === index) return;
    lastIndex.current = index;
    slot.value = withTiming(index, { duration: DURATION.max, easing: easeStandard });
  }, [index, slot]);

  useEffect(() => {
    if (pulse === 0) return;
    glow.value = 0;
    glow.value = playTo(1, glowPulse, 'repeat');
  }, [pulse, glow]);

  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: slot.value * height }],
  }));
  const xpStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulseAt(glow.value) * 0.12 }],
  }));

  const name = row.is_me ? t('friends.you') : displayName(row);
  const xp = row.weekly_xp ?? 0;
  const cheerDisabled = cheering || cooling;

  return (
    <Animated.View style={[styles.row, { height }, index > 0 && styles.rowDivider, rowStyle]}>
      {row.is_me ? <View pointerEvents="none" style={styles.me} /> : null}
      <View
        style={styles.info}
        accessible
        accessibilityLabel={t('friends.rankXpThisWeek', { rank: row.rank, name, xp })}
      >
        <Txt variant="bodySemi" color={colors.inkSoft} numberOfLines={1} style={styles.rank}>
          {`${row.rank}`}
        </Txt>
        <ProfileAvatar
          profile={{
            photo_url: row.photo_url,
            avatar_mode: row.avatar_mode,
            avatar_config: row.avatar_config,
            first_name: row.first_name,
          }}
          size={44}
          animated={false}
        />
        <View style={styles.body}>
          <Txt variant="bodySemi" numberOfLines={1}>
            {name}
          </Txt>
          <Animated.View style={[styles.xp, xpStyle]}>
            <Txt variant="bodySemi" color={accentInk()} numberOfLines={1}>
              {t('common.xp', { count: xp, formatted: formatNumber(xp, i18n.language) })}
            </Txt>
          </Animated.View>
        </View>
      </View>
      {row.is_me ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={cooling ? t('friends.youCheeredRecently', { name }) : t('friends.cheerOn', { name })}
          accessibilityState={{ disabled: cheerDisabled, busy: cheering }}
          disabled={cheerDisabled}
          onPress={() => onCheer(row)}
          hitSlop={4}
          style={({ pressed }) => [
            styles.cheer,
            cheerDisabled && styles.cheerDone,
            pressed && styles.cheerPressed,
          ]}
        >
          {cooling ? (
            <CheckGlyph size={18} color={colors.inkSoft} />
          ) : (
            <ThumbUpGlyph size={20} color={cheering ? colors.inkSoft : accentInk()} />
          )}
        </Pressable>
      )}
    </Animated.View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    list: {
      position: 'relative',
      overflow: 'hidden',
    },
    row: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
    },
    rowDivider: {
      borderTopWidth: borderWidth.hairline,
      borderTopColor: withAlpha(colors.ink, 0.1),
    },
    // A tint and not a solid row, so the sky stays visible through the card.
    me: {
      position: 'absolute',
      top: spacing.xs,
      bottom: spacing.xs,
      start: spacing.sm,
      end: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: withAlpha(colors.ink, 0.08),
    },
    info: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
    },
    rank: {
      minWidth: 20,
      marginEnd: spacing.sm,
    },
    body: {
      flex: 1,
      minWidth: 0,
      marginStart: spacing.md,
    },
    // Hugs the number, so it swells in place.
    xp: {
      alignSelf: 'flex-start',
    },
    cheer: {
      width: layout.touch,
      height: layout.touch,
      borderRadius: radius.pill,
      borderWidth: borderWidth.hairline,
      borderColor: withAlpha(accentInk(), 0.5),
      alignItems: 'center',
      justifyContent: 'center',
    },
    cheerDone: {
      borderColor: 'transparent',
    },
    cheerPressed: {
      backgroundColor: withAlpha(colors.accent, 0.15),
    },
  }),
);

export default FriendsLeaderboard;
