// Hooks that feed the dashboard cards on Today and Insights.

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { shallowEqual } from 'react-redux';
import { useAppSelector } from '../../store/hooks';
import { selectActiveCount, selectDoneCount } from '../../store/selectors/today';
import { PILLAR_LABELS, type Pillar, PILLARS } from '../../theme/tokens';
import { useScoresRange, type DayScore } from '../analytics/api';
import { addDays, todayInTimezone } from '../analytics/yearHeatmap';
import type { Headline } from './headline';
import { withLiveDay, type LiveDay } from './series';

/** Same window as Insights always loaded, so both tabs share one request. */
export const HISTORY_DAYS = 60;

export interface DashboardSeries {
  today: string;
  rows: DayScore[];
  status: 'loading' | 'error' | 'ready';
  retry: () => void;
}

export function useDashboardSeries(): DashboardSeries {
  const userId = useAppSelector((state) => state.auth.userId);
  const timezone = useAppSelector((state) => state.user.profile?.timezone);
  const today = todayInTimezone(timezone);
  const query = useScoresRange(userId, addDays(today, 1 - HISTORY_DAYS), today);
  const date = useAppSelector((state) => state.quests.date);
  const overall = useAppSelector((state) => state.quests.dailyLifeScore);
  const pillars = useAppSelector((state) => state.quests.pillarScores, shallowEqual);
  const assigned = useAppSelector(selectActiveCount);
  const completed = useAppSelector(selectDoneCount);
  const xp = useAppSelector((state) => (state.gamification.latestFetchId ? state.gamification.xpToday : null));

  const rows = useMemo(() => {
    const live: LiveDay | null = date ? { date, overall, pillars, assigned, completed, xp } : null;
    return withLiveDay(query.data ?? [], live, today);
  }, [query.data, date, overall, pillars, assigned, completed, xp, today]);

  const { refetch } = query;
  return {
    today,
    rows,
    status: query.data ? 'ready' : query.isError ? 'error' : 'loading',
    retry: () => void refetch(),
  };
}

/** The pillar picked in the interview, or null. */
export function useFocusPillar(): Pillar | null {
  const value = useAppSelector((state) => state.user.goals?.focus_pillar ?? null);
  return PILLARS.find((p) => p === value) ?? null;
}

/** Turns a headline into the sentence of the current language. */
export function useHeadlineText(headline: Headline): string {
  const { t } = useTranslation();
  return t(headline.key, {
    count: headline.count,
    value: headline.value,
    pillar: headline.pillar ? PILLAR_LABELS[headline.pillar] : undefined,
    other: headline.other ? PILLAR_LABELS[headline.other] : undefined,
  });
}
