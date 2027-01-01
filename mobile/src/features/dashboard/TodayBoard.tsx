// The bento cards on Today. Each card is its own memo component with its own
// selectors, so finishing a quest moves these numbers without touching the
// orbit or the avatar above them.

import React, { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { ChartSkeleton } from '../../components/CardStates';
import BarChartSvg from '../../components/charts/BarChartSvg';
import { pastAverage } from '../../components/charts/barScale';
import GlowBurst from '../../components/GlowBurst';
import ScoreRing from '../../components/charts/ScoreRing';
import { BentoRow } from '../../components/GlassCard';
import InsightHeadline from '../../components/InsightHeadline';
import { FadeInUp } from '../../components/Motion';
import Skeleton, { SkeletonCircle } from '../../components/Skeleton';
import StatTile from '../../components/StatTile';
import Txt from '../../components/Txt';
import { appLocale } from '../../i18n';
import { bestStreakLabel, streakLabel } from '../../lib/format';
import { staggerDelay } from '../../lib/motion';
import { useAppSelector } from '../../store/hooks';
import { selectActiveCount, selectDoneCount, selectPillarProgress } from '../../store/selectors/today';
import { colors, layout, PILLARS, spacing, withAlpha } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import { hourInTimezone, todayInTimezone } from '../analytics/yearHeatmap';
import { useStreakPrediction } from '../analytics/streakPrediction';
import { streakWord } from './streak';
import ChartCard, { dayTitle, weekdayShort } from './ChartCard';
import { factTexts, todayFacts, todayHeadline } from './headline';
import { lastDays, type DayPoint } from './series';
import {
  useDashboardSeries,
  useFocusPillar,
  useHeadlineText,
  useProgressStatus,
  useQuestsStatus,
} from './useDashboard';

export const TodayHeadline = memo(function TodayHeadline() {
  const scores = useAppSelector((state) => state.quests.pillarScores);
  const done = useAppSelector(selectDoneCount);
  const active = useAppSelector(selectActiveCount);
  const error = useAppSelector((state) => state.quests.error !== null);
  const status = useQuestsStatus();
  const progress = useProgressStatus();
  const currentStreak = useAppSelector((state) => state.gamification.currentStreak);
  const pillars = useAppSelector(selectPillarProgress);
  const timezone = useAppSelector((state) => state.user.profile?.timezone);
  const date = todayInTimezone(timezone);
  const hour = hourInTimezone(timezone);
  const xpToday = useAppSelector((state) => (state.gamification.xpDate === date ? state.gamification.xpToday : null));
  // Yesterday's list says nothing about today. The streak belongs to the
  // sentence, so it waits for that too instead of changing while it appears.
  const ready = status === 'ready' && progress !== 'loading';
  const total = ready ? active : 0;
  const open = ready ? active - done : 0;
  const failed = ready ? error : status === 'error';
  const streak = progress === 'ready' ? currentStreak : null;
  const focus = useFocusPillar();
  const { i18n } = useTranslation();
  const input = useMemo(
    () => ({
      scores,
      openQuests: open,
      totalQuests: total,
      failed,
      focus,
      streak,
      openPillars: PILLARS.filter((p) => pillars[p].done < pillars[p].total),
      date,
      hour,
    }),
    [scores, open, total, failed, focus, streak, pillars, date, hour],
  );
  const headline = useMemo(() => todayHeadline(input), [input]);
  const facts = useMemo(
    () => factTexts(todayFacts({ ...input, xpToday }, headline)),
    // The facts follow the app language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [input, xpToday, headline, i18n.language],
  );
  const text = useHeadlineText(headline);
  return (
    <InsightHeadline
      testID="today-headline"
      text={text}
      revealKey={ready ? 'today.headline' : undefined}
      facts={ready ? (facts.length > 0 ? facts : undefined) : status === 'error' ? undefined : []}
    />
  );
});

const LifeScoreTile = memo(function LifeScoreTile() {
  const { t } = useTranslation();
  const score = Math.round(useAppSelector((state) => state.quests.dailyLifeScore));
  const done = useAppSelector(selectDoneCount);
  const total = useAppSelector(selectActiveCount);
  const status = useQuestsStatus();
  if (status !== 'ready') {
    return (
      <StatTile
        label={t('today.lifeScore')}
        accessibilityLabel={`${t('today.lifeScore')}: ${status === 'loading' ? t('common.loading') : t('dashboard.noData')}`}
      >
        <View style={styles.ring}>
          {status === 'loading' ? <SkeletonCircle size={100} /> : <Txt variant="caption">{t('dashboard.noData')}</Txt>}
        </View>
      </StatTile>
    );
  }
  return (
    <StatTile
      label={t('today.lifeScore')}
      caption={t('today.ofDone', { doneCount: done, activeCount: total })}
      accessibilityLabel={t('dashboard.lifeScoreA11y', { score, done, total })}
    >
      <View style={styles.ring}>
        <ScoreRing value={score} />
      </View>
    </StatTile>
  );
});

const BAR_MAX = 44;

/** Seven small bars: how full each of the last days was. */
function WeekBars({ points }: { points: DayPoint[] }) {
  return (
    <View style={styles.week}>
      {points.map(({ date, day }, i) => {
        // No data is a gap, not an empty day.
        if (day === null) return <View key={date} style={styles.dayBar} />;
        const active = day.completed > 0;
        const height = active ? Math.max(8, (day.overall / 100) * BAR_MAX) : 4;
        const color = active ? (i === points.length - 1 ? colors.accent : withAlpha(colors.accent, 0.5)) : withAlpha(colors.ink, 0.18);
        return <View key={date} style={[styles.dayBar, { height, backgroundColor: color }]} />;
      })}
    </View>
  );
}

const StreakTile = memo(function StreakTile({ onFreeze }: { onFreeze: () => void }) {
  const { t } = useTranslation();
  const streak = useAppSelector((state) => state.gamification.currentStreak);
  const best = useAppSelector((state) => state.gamification.bestStreak);
  const { rows, today, status } = useDashboardSeries();
  const points = useMemo(() => lastDays(rows, today, 7), [rows, today]);
  const active = points.filter((p) => (p.day?.completed ?? 0) > 0).length;
  const progress = useProgressStatus();
  const known = progress === 'ready';
  const timezone = useAppSelector((state) => state.user.profile?.timezone);
  const userId = useAppSelector((state) => state.auth?.userId ?? null);
  const listReady = useQuestsStatus() === 'ready';
  const doneNow = useAppSelector(selectDoneCount);
  const { data: prediction } = useStreakPrediction(known && streak > 0 ? userId : null);
  const word = streakWord({
    streak: known ? streak : 0,
    doneToday: listReady ? doneNow > 0 : null,
    hour: hourInTimezone(timezone),
    today: todayInTimezone(timezone),
    prediction,
  });
  const say = {
    milestone: () => t('dashboard.streakMilestone', { n: streak }),
    today: () => t('dashboard.streakToday'),
    tomorrow: () => t('dashboard.streakTomorrow'),
  };
  const caption = !known
    ? undefined
    : word
      ? say[word]()
      : streak > 0
        ? t('dashboard.freezeHint')
        : bestStreakLabel(best);
  const spoken = !known
    ? `${t('today.streak')}: ${progress === 'loading' ? t('common.loading') : t('dashboard.noData')}`
    : streak > 0
      ? `${t('today.tapToUseA', { streak: streakLabel(streak) })}. ${bestStreakLabel(best)}${word ? `. ${say[word]()}` : ''}`
      : `${t('today.streak')}: ${streakLabel(streak)}. ${bestStreakLabel(best)}`;
  return (
    <StatTile
      testID="today-streak"
      label={t('today.streak')}
      value={known ? streak : progress === 'error' ? null : undefined}
      revealKey="today.streak"
      unit={t('dashboard.dayUnit', { count: streak })}
      caption={caption}
      chip={known && streak > 0 && best > 0 ? t('dashboard.streakBest', { n: best }) : undefined}
      behind={word === 'milestone' ? <GlowBurst name={`streak.${streak}`} /> : undefined}
      accessibilityLabel={status === 'ready' ? `${spoken}. ${t('dashboard.weekDots', { active })}` : spoken}
      onPress={known && streak > 0 ? onFreeze : undefined}
    >
      {progress === 'loading' ? (
        <Skeleton height={34} width="50%" style={styles.numberLoading} />
      ) : null}
      {status === 'loading' ? (
        <Skeleton height={BAR_MAX} style={styles.weekLoading} />
      ) : status === 'error' ? (
        // Without a streak the number above already says it.
        known && (
          <Txt variant="caption" style={styles.weekLoading}>
            {t('dashboard.noData')}
          </Txt>
        )
      ) : (
        <WeekBars points={points} />
      )}
    </StatTile>
  );
});

const XpWeekCard = memo(function XpWeekCard({ onRetry }: { onRetry: () => void }) {
  const { t, i18n } = useTranslation();
  const totalXp = useAppSelector((state) => state.gamification.totalXp);
  const progress = useProgressStatus();
  const { rows, today, status: seriesStatus, retry } = useDashboardSeries();
  const points = useMemo(() => lastDays(rows, today, 7), [rows, today]);
  const data = useMemo(
    () => points.map(({ date, day }) => ({ label: weekdayShort(date), title: dayTitle(date), value: day?.xp ?? null })),
    // Day names follow the app language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [points, i18n.language],
  );
  const week = points.reduce((sum, p) => sum + (p.day?.xp ?? 0), 0);
  // Which empty text is true depends on the total, so an empty week waits for it.
  const status = seriesStatus === 'ready' && week === 0 ? progress : seriesStatus;
  const usual = pastAverage(data);
  const xp = (value: number) => t('dashboard.xpValue', { xp: value.toLocaleString(appLocale()) });
  return (
    <ChartCard
      label={t('dashboard.xpWeek')}
      value={week}
      unit={t('dashboard.unitXp')}
      revealKey="today.xpWeek"
      status={status}
      skeleton={<ChartSkeleton height={176} bars={7} />}
      empty={week > 0 ? null : totalXp > 0 ? t('dashboard.chartIdle') : t('dashboard.chartEmpty')}
      onRetry={() => {
        retry();
        onRetry();
      }}
      right={
        <View style={styles.total}>
          {progress === 'ready' ? (
            // The testID marks a real number only: Detox reads any text as XP.
            <Txt testID="today-total-xp" variant="bodySemi" numberOfLines={1}>
              {t('common.xp', { count: totalXp, formatted: totalXp.toLocaleString(appLocale()) })}
            </Txt>
          ) : progress === 'loading' ? (
            <Skeleton width={72} height={22} />
          ) : (
            <Txt variant="bodySemi">{t('dashboard.noData')}</Txt>
          )}
          <Txt variant="caption">{t('dashboard.xpTotal')}</Txt>
        </View>
      }
    >
      <BarChartSvg
        data={data}
        height={176}
        revealKey="today.xpBars"
        tooltipLabel={t('dashboard.xpWeek')}
        reference={usual === null ? null : { value: usual, label: t('dashboard.pastAverage', { xp: xp(usual) }) }}
        accessibilityLabel={t('dashboard.xpWeekA11y', { xp: xp(week) })}
        formatValue={(v) => (v === null ? t('dashboard.noData') : xp(v))}
      />
    </ChartCard>
  );
});

export const TodayBoard = memo(function TodayBoard({
  onFreeze,
  onRetry,
  children,
}: {
  onFreeze: () => void;
  /** Cards between the tiles and the week chart. */
  children?: React.ReactNode;
  /** Reloads the quests and the progress. */
  onRetry: () => void;
}) {
  useTheme();
  return (
    <View style={styles.board}>
      <FadeInUp delay={staggerDelay(3)}>
        <BentoRow>
          <LifeScoreTile />
          <StreakTile onFreeze={onFreeze} />
        </BentoRow>
      </FadeInUp>
      {children}
      <FadeInUp delay={staggerDelay(4)}>
        <XpWeekCard onRetry={onRetry} />
      </FadeInUp>
    </View>
  );
});

const styles = StyleSheet.create({
  board: { gap: layout.gap, marginTop: layout.gap },
  // As tall as the ring, so the tile keeps its size without one.
  ring: { minHeight: 100, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs, height: BAR_MAX, direction: 'ltr' },
  weekLoading: { marginTop: spacing.xs },
  numberLoading: { marginBottom: spacing.md },
  dayBar: { flex: 1, borderRadius: 4 },
  total: { alignItems: 'flex-end' },
});

export default TodayBoard;
