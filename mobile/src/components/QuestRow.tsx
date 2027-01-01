// Motion (frequent action, so it stays small and under 300 ms):
// - the empty checkbox squashes under the finger (anticipation) and the
//   drawn tick pops in slightly too big, then settles (squash and stretch);
// - a beat later the XP pill bumps (secondary action, follow-through);
// - the sparks start from the finger (origin awareness, XpParticles).
import React, { memo, useEffect, useRef } from 'react';
import i18n from '../i18n';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import type { Quest } from '../api/types';
import {
  accentInk,
  borderWidth,
  blockTiles,
  colors,
  PILLAR_LABELS,
  pillarPastels,
  radius,
  softSurface,
  spacing,
  themed,
  withAlpha,
} from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { rememberCompletionOrigin } from '../features/celebrations/anchors';
import { playHaptic } from '../lib/haptics';
import { DURATION, SPRING } from '../lib/motion';
import DrawnCheck from './DrawnCheck';
import { SparklesGlyph, StarGlyph } from './icons';
import { PressableScale } from './Motion';
import Txt from './Txt';

export interface QuestRowProps {
  quest: Quest;
  onPress?: (quest: Quest) => void;
  /** When set, the checkbox completes the quest in place. */
  onComplete?: (quest: Quest) => void;
  showPillarLabel?: boolean;
  /** A slim line for a list inside a card, instead of a card of its own. */
  slim?: boolean;
}

export const DIFFICULTY_LABELS: Readonly<Record<Quest['difficulty'], string>> = {
  get easy() {
    return i18n.t('difficulty.easy');
  },
  get medium() {
    return i18n.t('difficulty.medium');
  },
  get hard() {
    return i18n.t('difficulty.hard');
  },
};

export function QuestRow({
  quest,
  onPress,
  onComplete,
  showPillarLabel = false,
  slim = false,
}: QuestRowProps) {
  useTheme();
  const { t } = useTranslation();
  const pillarColor = colors.pillar[quest.pillar];
  const pastel = pillarPastels(quest.pillar);
  const dimmed = quest.skipped === true;
  // Done while this row is on screen: the tick draws itself.
  const wasDone = useRef(quest.completed);
  const justDone = quest.completed && !wasDone.current;
  useEffect(() => {
    wasDone.current = quest.completed;
  }, [quest.completed]);
  const reduceMotion = useReducedMotion();
  const press = useSharedValue(1);
  const xpBump = useSharedValue(1);
  useEffect(() => {
    if (!justDone || reduceMotion) return;
    xpBump.value = withDelay(
      DURATION.instant,
      withSequence(withTiming(1.16, { duration: 110 }), withSpring(1, SPRING.settle)),
    );
    // Only a fresh completion bumps; justDone is derived from props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [justDone]);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));
  const xpStyle = useAnimatedStyle(() => ({ transform: [{ scale: xpBump.value }] }));
  // Block tiles: the whole row takes the pillar color with black text.
  const block = blockTiles() && !slim;
  const tileInk = colors.onAccent;
  const blockRow = block
    ? { backgroundColor: pillarColor, borderWidth: 0 }
    : null;

  return (
    <PressableScale
      accessibilityRole="button"
      onPress={onPress ? () => onPress(quest) : undefined}
      disabled={!onPress || dimmed}
      pressedScale={0.98}
      style={[styles.row, slim && styles.slim, blockRow, dimmed && styles.dimmed]}
    >
      {onComplete && !quest.completed && !dimmed ? (
        <Animated.View style={pressStyle}>
        <Pressable
          testID="quest-complete"
          accessibilityRole="checkbox"
          accessibilityState={{ checked: false }}
          accessibilityLabel={t('questRow.complete', { title: quest.title })}
          onPress={(e) => {
            playHaptic('questComplete');
            // XP particles start where the finger was.
            const { pageX, pageY } = e.nativeEvent;
            if (Number.isFinite(pageX) && Number.isFinite(pageY)) {
              rememberCompletionOrigin(quest.quest_id, { x: pageX, y: pageY });
            }
            onComplete(quest);
          }}
          hitSlop={11}
          onPressIn={() => {
            if (!reduceMotion) press.value = withSpring(0.8, SPRING.press);
          }}
          onPressOut={() => {
            // Springs from wherever it is: a cancelled press just lets go.
            press.value = withSpring(1, SPRING.pop);
          }}
          style={({ pressed }) => [
            styles.check,
            block
              ? { borderColor: tileInk, backgroundColor: 'transparent' }
              : { borderColor: pastel.base },
            pressed && { backgroundColor: block ? withAlpha(tileInk, 0.15) : pastel.tint },
          ]}
        />
        </Animated.View>
      ) : quest.completed ? (
        <DrawnCheck
          animate={justDone}
          color={block ? pillarColor : colors.onAccent}
          style={[
            styles.check,
            styles.checkDone,
            block && { backgroundColor: tileInk, borderColor: tileInk },
          ]}
        />
      ) : (
        <View
          style={[
            styles.check,
            block && { borderColor: tileInk, backgroundColor: 'transparent' },
          ]}
        />
      )}
      <View style={styles.body}>
        <Txt
          variant="bodySemi"
          color={block ? tileInk : quest.completed ? colors.inkSoft : colors.ink}
          numberOfLines={2}
        >
          {quest.title}
        </Txt>
        <View style={[styles.metaRow, slim && styles.metaSlim]}>
          {slim ? <View style={[styles.dot, { backgroundColor: pillarColor }]} /> : null}
          <Txt
            variant="caption"
            color={block ? withAlpha(tileInk, 0.68) : colors.inkSoft}
            style={styles.metaText}
            numberOfLines={1}
          >
            {showPillarLabel
              ? `${PILLAR_LABELS[quest.pillar]} · ${DIFFICULTY_LABELS[quest.difficulty]}`
              : DIFFICULTY_LABELS[quest.difficulty]}
            {quest.time_estimate_minutes ? ` · ${t('questRow.minutes', { count: quest.time_estimate_minutes })}` : ''}
          </Txt>
          {quest.is_ai_generated && slim ? (
            <View accessible accessibilityLabel={t('questRow.coachPick')} style={styles.coachMark}>
              <SparklesGlyph size={12} color={accentInk()} />
            </View>
          ) : quest.is_ai_generated ? (
            <View style={[styles.coachTag, block && { backgroundColor: withAlpha(tileInk, 0.12) }]}>
              <SparklesGlyph size={12} color={block ? tileInk : colors.accent} />
              <Txt
                variant="caption"
                color={block ? tileInk : colors.accent}
                style={styles.coachText}
              >
                {t('questRow.coachPick')}
              </Txt>
            </View>
          ) : null}
          {dimmed ? (
            <Txt variant="caption" color={block ? tileInk : colors.inkFaint} style={styles.metaText}>
              {` · ${t('questRow.skipped')}`}
            </Txt>
          ) : null}
        </View>
      </View>
      <Animated.View style={[styles.xpPill, slim && styles.xpSlim, block && { backgroundColor: tileInk }, xpStyle]}>
        {slim ? null : <StarGlyph size={13} />}
        <Txt variant="bodySemi" color={block ? colors.ink : colors.ink} style={[styles.xp, slim && styles.xpTextSlim]}>
          {t('common.xpPlus', { count: quest.xp_reward })}
        </Txt>
      </Animated.View>
    </PressableScale>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: spacing.md + 2,
      paddingHorizontal: spacing.lg,
      ...softSurface(1),
      borderRadius: radius.md + 2,
      marginBottom: spacing.md,
    },
    // At least 56 high: the check keeps its full touch target.
    slim: {
      minHeight: 56,
      paddingVertical: spacing.sm + 2,
      paddingHorizontal: 0,
      marginBottom: 0,
      borderRadius: 0,
      borderWidth: 0,
      borderBottomWidth: borderWidth.hairline,
      borderColor: withAlpha(colors.ink, 0.1),
      backgroundColor: 'transparent',
      shadowOpacity: 0,
      elevation: 0,
    },
    metaSlim: { flexWrap: 'nowrap' },
    dot: { width: 7, height: 7, borderRadius: 4, marginEnd: spacing.xs + 2 },
    coachMark: { marginStart: spacing.xs + 2 },
    xpTextSlim: { marginStart: 0, fontSize: 12, lineHeight: 16 },
    xpSlim: {
      paddingVertical: 3,
      backgroundColor: 'transparent',
      borderWidth: borderWidth.hairline,
      borderColor: withAlpha(colors.ink, 0.2),
    },
    dimmed: {
      opacity: 0.55,
    },
    check: {
      width: 26,
      height: 26,
      borderWidth: 2,
      borderColor: colors.inkFaint,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      marginEnd: spacing.md,
      backgroundColor: colors.card,
    },
    checkDone: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    body: {
      flex: 1,
    },
    metaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      marginTop: 3,
    },
    metaText: {
      flexShrink: 1,
      fontSize: 13,
      lineHeight: 18,
    },
    coachTag: {
      flexDirection: 'row',
      alignItems: 'center',
      marginStart: spacing.sm,
      paddingHorizontal: spacing.sm - 1,
      paddingVertical: 1,
      borderRadius: radius.pill,
      backgroundColor: withAlpha(colors.accent, 0.12),
    },
    coachText: {
      fontSize: 12,
      lineHeight: 16,
      marginStart: 4,
    },
    xpPill: {
      flexDirection: 'row',
      alignItems: 'center',
      marginStart: spacing.md,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: 5,
      borderRadius: radius.pill,
      backgroundColor: colors.paper,
    },
    xp: {
      marginStart: 4,
      fontSize: 13,
      lineHeight: 17,
    },
  }),
);

// Memoized: with stable onPress/onComplete, a row only re-renders when its
// own quest object changes.
export default memo(QuestRow);
