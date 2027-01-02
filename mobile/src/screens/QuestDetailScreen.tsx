import React from 'react';
import i18n from '../i18n';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Button from '../components/Button';
import CardHeader from '../components/CardHeader';
import GlassCard from '../components/GlassCard';
import Screen from '../components/Screen';
import Txt from '../components/Txt';
import { useToast } from '../components/Toast';
import { CheckGlyph, PillarGlyph } from '../components/icons';
import { formatNumber } from '../lib/formatNumber';
import { playHaptic } from '../lib/haptics';
import type { AppStackParamList } from '../navigation/types';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  completeQuest,
  DAILY_SKIP_LIMIT,
  skipQuest,
  undoQuest,
} from '../store/slices/questsSlice';
import { colors, layout, PILLAR_LABELS, spacing } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

type Props = NativeStackScreenProps<AppStackParamList, 'QuestDetail'>;

const DIFFICULTY_LABELS: Record<string, string> = {
  get easy() {
    return i18n.t('questDetail.easy');
  },
  get medium() {
    return i18n.t('questDetail.medium');
  },
  get hard() {
    return i18n.t('questDetail.hard');
  },
};

export function QuestDetailScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  useTheme();
  const dispatch = useAppDispatch();
  const toast = useToast();
  const paramQuest = route.params.quest;
  const liveQuest = useAppSelector((state) =>
    state.quests.quests.find((q) => q.quest_id === paramQuest.quest_id),
  );
  const skipsUsed = useAppSelector((state) => state.quests.skipsUsed);
  const completingId = useAppSelector((state) => state.quests.completingId);

  const quest = liveQuest ?? paramQuest;
  const skipsLeft = DAILY_SKIP_LIMIT - skipsUsed;
  const busy = completingId === quest.quest_id;

  const markComplete = async () => {
    playHaptic('questComplete');
    const result = await dispatch(completeQuest(quest));
    if (completeQuest.fulfilled.match(result)) {
      const xp = result.payload.xp_awarded;
      const questId = result.payload.quest_id;
      toast.showToast({
        message: result.payload.offline
          ? t('questDetail.savedOffline', { xp, title: quest.title })
          : t('questDetail.xpIsDone', { xp, title: quest.title }),
        actionLabel: t('questDetail.undo'),
        countdownSeconds: 10,
        durationMs: 10000,
        onAction: () => {
          playHaptic('questUndo');
          dispatch(undoQuest(questId));
        },
      });
      navigation.goBack();
    } else {
      playHaptic('error');
      toast.showToast({
        message: result.payload?.message ?? t('questDetail.couldNotCompleteThis'),
      });
    }
  };

  const skip = async () => {
    if (skipsLeft <= 0) {
      toast.showToast({
        message: t('questDetail.youHaveUsedAll'),
      });
      return;
    }
    const result = await dispatch(skipQuest(quest.quest_id));
    if (skipQuest.fulfilled.match(result)) {
      toast.showToast({
        message: t('questDetail.skippedItReturnsIn', { title: quest.title }),
      });
      navigation.goBack();
    } else {
      toast.showToast({
        message:
          (result.payload as string | undefined) ??
          t('questDetail.couldNotSkipThis'),
      });
    }
  };

  // What is unknown is left out, never filled in.
  const facts = [
    quest.time_estimate_minutes
      ? t('questDetail.aboutMinutes', { time_estimate_minutes: quest.time_estimate_minutes })
      : null,
    quest.is_ai_generated ? t('questDetail.coachPick') : null,
  ].filter((fact): fact is string => fact !== null);

  return (
    <Screen scroll contentStyle={styles.content}>
      <View>
        <View style={styles.pillarRow}>
          <PillarGlyph pillar={quest.pillar} size={22} />
          <Txt variant="label" color={colors.ink} style={styles.pillarLabel}>
            {PILLAR_LABELS[quest.pillar]}
          </Txt>
        </View>
        <Txt variant="title" accessibilityRole="header" style={styles.title}>
          {quest.title}
        </Txt>
        {quest.description ? (
          <Txt variant="body" style={styles.description}>
            {quest.description}
          </Txt>
        ) : null}
      </View>

      <GlassCard variant="list">
        <CardHeader
          title={t('questDetail.reward')}
          chip={DIFFICULTY_LABELS[quest.difficulty] ?? quest.difficulty}
          value={formatNumber(quest.xp_reward, i18n.language)}
          unit="XP"
          note={facts.length > 0 ? facts.join(' / ') : undefined}
        />
      </GlassCard>

      {quest.why_this_matters ? (
        <GlassCard>
          <CardHeader title={t('questDetail.whyItMatters')} />
          <Txt variant="body">{quest.why_this_matters}</Txt>
        </GlassCard>
      ) : null}

      {/* Pushed to the bottom of a short page, where the thumb is. */}
      <View style={styles.actions}>
        {quest.completed ? (
          <Txt variant="bodySemi" align="center">
            {t('questDetail.completedWellDone')}
          </Txt>
        ) : (
          <>
            <Button
              title={t('questDetail.markComplete')}
              winTitle={t('questDetail.claimXp', { xp_reward: quest.xp_reward })}
              icon={CheckGlyph}
              onPress={markComplete}
              loading={busy}
            />
            {skipsLeft > 0 ? (
              <Button title={t('questDetail.skipThisQuest')} variant="ghost" onPress={skip} />
            ) : null}
            <Txt variant="caption" color={colors.ink} align="center">
              {skipsLeft > 0
                ? t('questDetail.skipsLeft', { count: skipsLeft })
                : t('questDetail.noSkipsLeftToday')}
            </Txt>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    gap: layout.gap,
  },
  pillarRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pillarLabel: {
    marginStart: spacing.sm,
  },
  title: {
    marginTop: spacing.md,
  },
  description: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  actions: {
    marginTop: 'auto',
    paddingTop: spacing.lg,
    gap: spacing.sm,
  },
});

export default QuestDetailScreen;
