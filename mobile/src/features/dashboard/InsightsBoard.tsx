// The top of Insights: the last 28 days as one sentence, a body map of the
// five pillars, the life score line, XP per week and what comes next.

import React, { memo, useMemo } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { BalanceMapSkeleton, CardEmpty, CardError, ChartSkeleton, ListCardSkeleton } from '../../components/CardStates';
import BalanceMap from '../../components/charts/BalanceMap';
import BarChartSvg from '../../components/charts/BarChartSvg';
import { pastAverage } from '../../components/charts/barScale';
import LineChartSvg from '../../components/charts/LineChartSvg';
import { summaryOf } from '../../components/charts/scale';
import GlassCard from '../../components/GlassCard';
import { ChevronGlyph, PillarGlyph } from '../../components/icons';
import InsightHeadline from '../../components/InsightHeadline';
import { FadeInUp, PressableScale } from '../../components/Motion';
import Txt from '../../components/Txt';
import { appLocale } from '../../i18n';
import { staggerDelay } from '../../lib/motion';
import type { AppStackParamList } from '../../navigation/types';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchDailyQuests } from '../../store/slices/questsSlice';
import { borderWidth, colors, layout, PILLAR_LABELS, spacing, withAlpha, type Pillar } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import { selectDailyPlan } from '../planning/selectors';
import ChartCard, { dayMonth, dayTitle } from './ChartCard';
import { factTexts, monthFacts, monthHeadline, STRONG_ABOVE } from './headline';
import { lastDays, pillarBalance, scored, weekTotals } from './series';
import { useFocusPillar, useHeadlineText, useQuestsStatus, type DashboardSeries } from './useDashboard';

/** The window of this board; the month on Insights uses it too. */
export const BOARD_DAYS = 28;
const WEEKS = 8;
const NEXT = 3;

const NextUpCard = memo(function NextUpCard() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { focused, ordered } = useAppSelector(selectDailyPlan);
  const status = useQuestsStatus();
  const total = useAppSelector((state) => state.quests.quests.length);
  // A finished focus list does not mean the day is done: show what is left.
  const next = (focused.length > 0 ? focused : ordered).slice(0, NEXT);
  return (
    <GlassCard testID="insights-next-up">
      <Txt variant="meta" accessibilityRole="header" style={styles.label}>
        {t('dashboard.nextUp')}
      </Txt>
      {status === 'loading' ? (
        <ListCardSkeleton />
      ) : status === 'error' ? (
        <CardError onRetry={() => void dispatch(fetchDailyQuests())} />
      ) : next.length === 0 ? (
        <CardEmpty text={t(total > 0 ? 'dashboard.nextUpDone' : 'dashboard.nextUpEmpty')} />
      ) : (
        next.map((quest, i) => (
          <PressableScale
            key={quest.quest_id}
            accessibilityRole="button"
            accessibilityLabel={t('dashboard.openQuest', { title: quest.title })}
            onPress={() => navigation.navigate('QuestDetail', { quest })}
            style={[styles.quest, i > 0 && { borderTopWidth: borderWidth.hairline, borderTopColor: withAlpha(colors.ink, 0.08) }]}
          >
            <PillarGlyph pillar={quest.pillar} size={20} />
            <View style={styles.questText}>
              <Txt variant="bodySemi" numberOfLines={1}>
                {quest.title}
              </Txt>
              <Txt variant="caption" numberOfLines={1}>
                {PILLAR_LABELS[quest.pillar]}
                {quest.time_estimate_minutes ? ` · ${t('questRow.minutes', { count: quest.time_estimate_minutes })}` : ''}
              </Txt>
            </View>
            <ChevronGlyph color={colors.inkFaint} />
          </PressableScale>
        ))
      )}
    </GlassCard>
  );
});

export const InsightsBoard = memo(function InsightsBoard({ series }: { series: DashboardSeries }) {
  useTheme();
  const { t, i18n } = useTranslation();
  const { rows, today, status, retry } = series;
  const focus = useFocusPillar();
  const points = useMemo(() => lastDays(rows, today, BOARD_DAYS), [rows, today]);
  const balance = useMemo(() => pillarBalance(points), [points]);
  const headline = useHeadlineText(useMemo(() => monthHeadline(balance, focus, today), [balance, focus, today]));
  const known = points.filter(scored);
  // Quests alone draw nothing: the charts start with the first finished one.
  const started = points.some((p) => (p.day?.completed ?? 0) > 0);
  const average = started && known.length > 0 ? Math.round(known.reduce((sum, p) => sum + (p.day?.overall ?? 0), 0) / known.length) : null;
  const weeks = useMemo(() => weekTotals(rows, today, WEEKS), [rows, today]);
  // Dates follow the app language.
  /* eslint-disable react-hooks/exhaustive-deps */
  const line = useMemo(
    () => points.map((p) => ({ label: dayMonth(p.date), title: dayTitle(p.date), value: scored(p) ? p.day?.overall ?? null : null })),
    [points, i18n.language],
  );
  const bars = useMemo(
    () => weeks.map((w) => ({ label: dayMonth(w.start), title: `${dayMonth(w.start)} - ${dayMonth(w.end)}`, value: w.xp })),
    [weeks, i18n.language],
  );
  const facts = useMemo(() => factTexts(monthFacts(points)), [points, i18n.language]);
  const notes = useMemo(() => {
    const out: Partial<Record<Pillar, string>> = {};
    for (const b of balance) {
      if (b.value !== null) out[b.pillar] = t('dashboard.strongDays', { count: b.strongDays, value: STRONG_ABOVE });
    }
    return out;
  }, [balance, i18n.language]);
  /* eslint-enable react-hooks/exhaustive-deps */
  const finished = points.reduce((sum, p) => sum + (p.day?.completed ?? 0), 0);
  const story = summaryOf(line);
  const usual = pastAverage(bars);
  const xp = (value: number) => t('dashboard.xpValue', { xp: value.toLocaleString(appLocale()) });
  const empty = started ? null : t('dashboard.chartEmpty');

  return (
    <View style={styles.board}>
      {/* No entrance around it: the words bring their own. */}
      <View style={styles.headline}>
        <InsightHeadline
          testID="insights-headline"
          text={headline}
          facts={facts.length > 0 ? facts : undefined}
          revealKey={status === 'ready' ? 'insights.headline' : undefined}
        />
      </View>
      <FadeInUp delay={staggerDelay(1)}>
        <ChartCard
          testID="insights-balance"
          label={t('dashboard.balance')}
          chip={t('dashboard.chipDays', { count: BOARD_DAYS })}
          value={finished}
          unit={t('dashboard.unitQuests', { count: finished })}
          revealKey="insights.quests"
          status={status}
          skeleton={<BalanceMapSkeleton />}
          empty={empty}
          onRetry={retry}
        >
          <BalanceMap balance={balance} notes={notes} />
        </ChartCard>
      </FadeInUp>
      <FadeInUp delay={staggerDelay(2)}>
        <ChartCard
          testID="insights-line"
          label={t('dashboard.lifeLine')}
          chip={t('dashboard.chipTrend')}
          value={average}
          unit={t('dashboard.unitAverage')}
          revealKey="insights.average"
          status={status}
          skeleton={<ChartSkeleton height={190} />}
          empty={empty}
          onRetry={retry}
        >
          <LineChartSvg
            data={line}
            revealKey="insights.line"
            seriesLabel={t('dashboard.lifeLine')}
            accessibilityLabel={story ? t('dashboard.lifeLineSummary', { ...story }) : t('dashboard.lifeLineA11y')}
            formatValue={(v) => (v === null ? t('dashboard.noData') : t('dashboard.outOf100', { value: v }))}
          />
        </ChartCard>
      </FadeInUp>
      <FadeInUp delay={staggerDelay(3)}>
        <ChartCard
          testID="insights-xp"
          label={t('dashboard.xpWeeks')}
          chip={t('dashboard.chipWeeks', { count: WEEKS })}
          value={weeks[weeks.length - 1].xp}
          unit={t('dashboard.unitXpWeek')}
          revealKey="insights.xp"
          status={status}
          skeleton={<ChartSkeleton height={176} bars={WEEKS} />}
          empty={weeks.every((w) => !w.xp) ? t('dashboard.chartEmpty') : null}
          onRetry={retry}
        >
          <BarChartSvg
            data={bars}
            height={176}
            revealKey="insights.xpBars"
            tooltipLabel={t('dashboard.xpWeeks')}
            reference={usual === null ? null : { value: usual, label: t('dashboard.pastAverage', { xp: xp(usual) }) }}
            accessibilityLabel={t('dashboard.xpWeeksA11y')}
            formatValue={(v) => (v === null ? t('dashboard.noData') : xp(v))}
          />
        </ChartCard>
      </FadeInUp>
      <FadeInUp delay={staggerDelay(4)}>
        <NextUpCard />
      </FadeInUp>
    </View>
  );
});

const styles = StyleSheet.create({
  board: { gap: layout.gap },
  headline: { marginBottom: spacing.xs },
  label: { marginBottom: spacing.xs },
  quest: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60 },
  questText: { flex: 1, minWidth: 0 },
});

export default InsightsBoard;
