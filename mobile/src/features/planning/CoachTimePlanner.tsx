import React, { useEffect } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Button from '../../components/Button';
import { CardError, ListCardSkeleton } from '../../components/CardStates';
import Chip from '../../components/Chip';
import GlassCard from '../../components/GlassCard';
import Screen from '../../components/Screen';
import { SkeletonGroup } from '../../components/Skeleton';
import Txt from '../../components/Txt';
import { useToast } from '../../components/Toast';
import { isRtlLanguage } from '../../i18n/languages';
import { localDateOf } from '../../lib/offlineQueue';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchDailyQuests } from '../../store/slices/questsSlice';
import { borderWidth, colors, spacing, themed, withAlpha } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import { buildTimeProposal, PLAN_MINUTES, timeEstimate, weekStart } from './logic';
import { applyCoachProposal } from './store';

export function CoachTimePlanner({ minutes, onChoose, onClose, onApplied }: {
  minutes: number;
  onChoose: (minutes: number) => void;
  onClose: () => void;
  onApplied: () => void;
}) {
  useTheme();
  const { t, i18n } = useTranslation();
  const dispatch = useAppDispatch();
  const { showToast } = useToast();
  const questDate = useAppSelector((s) => s.quests.date);
  const date = questDate === localDateOf(new Date()) ? questDate : null;
  const quests = useAppSelector((s) => s.quests.quests);
  const loading = useAppSelector((s) => s.quests.loading || s.quests.refreshing);
  const pillar = useAppSelector((s) => date ? s.planning.data.weeks[weekStart(date)]?.pillar : undefined);
  const proposal = date ? buildTimeProposal(quests, date, minutes, pillar) : null;

  useEffect(() => {
    if (!date) void dispatch(fetchDailyQuests());
  }, [date, dispatch]);

  const selected = proposal?.selected ?? [];
  const deferred = proposal?.deferred ?? [];
  const total = selected.reduce((sum, quest) => sum + (timeEstimate(quest) ?? 0), 0);
  const times = [...new Set([...PLAN_MINUTES, minutes])].sort((a, b) => a - b);
  const rtl = isRtlLanguage(i18n.language);
  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      {/* A Modal is its own window, outside the root view that mirrors the app. */}
      <View
        style={[styles.root, { direction: rtl ? 'rtl' : 'ltr' }]}
        {...(Platform.OS === 'web' ? ({ dir: rtl ? 'rtl' : 'ltr' } as object) : null)}
      >
        <Screen scroll contentStyle={styles.sheet}>
          <Txt variant="title" accessibilityRole="header">{t('planning.coachPlanTitle')}</Txt>
          <Txt variant="body">{t('planning.coachPlanIntro')}</Txt>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {times.map((time) => (
              <Chip key={time} role="radio" label={t('planning.minutes', { count: time })}
                selected={minutes === time} onPress={() => onChoose(time)} />
            ))}
          </View>
          <GlassCard>
            {!date ? (
              loading ? (
                <SkeletonGroup>
                  <ListCardSkeleton />
                </SkeletonGroup>
              ) : (
                <CardError onRetry={() => void dispatch(fetchDailyQuests())} />
              )
            ) : selected.length ? (
              <>
                <Txt variant="heading" accessibilityRole="header">{t('planning.doNow', { count: total })}</Txt>
                {selected.map((q) => (
                  <View key={q.quest_id} style={styles.quest}>
                    <Txt variant="body" style={styles.questTitle}>{q.title}</Txt>
                    <Txt variant="caption">{t('planning.minutes', { count: timeEstimate(q) ?? 0 })}</Txt>
                  </View>
                ))}
                {deferred.length ? (
                  <View style={styles.later}>
                    <Txt variant="caption" accessibilityRole="header">{t('planning.doLater')}</Txt>
                    {deferred.map((q) => (
                      <Txt key={q.quest_id} variant="body" color={colors.inkSoft}>{q.title}</Txt>
                    ))}
                  </View>
                ) : null}
                <Button
                  title={t('planning.applyPlan')}
                  style={styles.apply}
                  onPress={() => {
                    if (proposal && dispatch(applyCoachProposal(proposal))) {
                      showToast({ message: t('planning.planApplied') });
                      onApplied();
                    } else {
                      showToast({ message: t('planning.planChanged') });
                    }
                  }}
                />
              </>
            ) : (
              <Txt variant="body">{t('planning.noCoachFit')}</Txt>
            )}
            <Button variant="ghost" title={t('common.cancel')} onPress={onClose} />
          </GlassCard>
        </Screen>
      </View>
    </Modal>
  );
}

const styles = themed(() => StyleSheet.create({
  root: { flex: 1 },
  sheet: { paddingTop: spacing.xl, paddingBottom: spacing.xl, gap: spacing.md },
  // The choices and the plan sit at the bottom, where a thumb reaches.
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 'auto' },
  quest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingVertical: spacing.sm,
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: withAlpha(colors.ink, 0.12),
  },
  questTitle: { flex: 1 },
  later: { marginTop: spacing.lg, gap: spacing.xs },
  apply: { marginTop: spacing.lg },
}));
