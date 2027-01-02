// What is not known yet must not look like a zero.

import React from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import type { Quest } from '../../../api/types';
import i18n from '../../../i18n';
import gamificationReducer, { fetchGamification } from '../../../store/slices/gamificationSlice';
import questsReducer, { fetchDailyQuests } from '../../../store/slices/questsSlice';
import themeReducer from '../../../store/slices/themeSlice';
import userReducer from '../../../store/slices/userSlice';
import { TodayBoard, TodayHeadline } from '../TodayBoard';

const mockSeries = { data: [], isError: false, fetchStatus: 'idle', refetch: () => undefined };

jest.mock('../../../lib/supabase', () => ({ supabase: {} }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../lib/offlineQueue', () => ({
  // The clock below stands at noon UTC.
  localDateOf: (date: Date) => date.toISOString().slice(0, 10),
}));
jest.mock('../../analytics/streakPrediction', () => ({ HIGH_RISK_BELOW: 30, useStreakPrediction: () => ({ data: null }) }));
jest.mock('../../../components/GlowBurst', () => ({ __esModule: true, default: () => null }));
jest.mock('../../analytics/api', () => ({ useScoresRange: () => mockSeries }));
jest.mock('../../../components/charts/ScoreRing', () => ({ __esModule: true, default: () => null }));
jest.mock('../../../components/charts/BarChartSvg', () => ({ __esModule: true, default: () => null }));
jest.mock('../../../components/Skeleton', () => {
  const Empty = () => null;
  return { __esModule: true, default: Empty, SkeletonCircle: Empty, SkeletonGroup: Empty };
});
jest.mock('../../../components/Motion', () => {
  const { Pressable, View } = jest.requireActual('react-native');
  return {
    FadeInUp: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    PressableScale: Pressable,
  };
});

const TODAY = '2026-11-14';
const YESTERDAY = '2026-11-13';

const quest = (id: string, completed: boolean): Quest => ({
  quest_id: id,
  predefined_id: null,
  pillar: 'health',
  title: id,
  description: '',
  difficulty: 'easy',
  xp_reward: 10,
  is_ai_generated: false,
  why_this_matters: null,
  time_estimate_minutes: null,
  assigned_date: TODAY,
  completed,
  completed_at: null,
  skipped: false,
  priority: 1,
});

const questsOf = (date: string) =>
  fetchDailyQuests.fulfilled(
    { date, daily_life_score: 50, pillars: { health: 50 }, quests: [quest('a', true), quest('b', false)] },
    'quests',
    undefined,
  );

const progressOf = (streak: number, totalXp: number) =>
  fetchGamification.fulfilled(
    {
      level: 2,
      total_xp: totalXp,
      xp_today: 0,
      xp_date: TODAY,
      current_streak: streak,
      best_streak: 9,
      achievements: [],
    },
    'progress',
    undefined,
  );

const progressFailed = fetchGamification.rejected(null, 'progress', undefined, 'no connection');

function makeStore() {
  return configureStore({
    reducer: {
      auth: () => ({ userId: 'user-a' }),
      quests: questsReducer,
      gamification: gamificationReducer,
      user: userReducer,
      theme: themeReducer,
    },
  });
}

/** The slice drops an answer it did not ask for, so the request comes first. */
function loadQuests(store: ReturnType<typeof makeStore>, date: string) {
  store.dispatch(fetchDailyQuests.pending('quests', undefined));
  store.dispatch(questsOf(date));
  expect(store.getState().quests.date).toBe(date);
}

let renderer: TestRenderer.ReactTestRenderer | null = null;

function show(store: ReturnType<typeof makeStore>, onRetry: () => void = () => undefined) {
  act(() => {
    renderer = TestRenderer.create(
      <Provider store={store}>
        <TodayHeadline />
        <TodayBoard onFreeze={() => undefined} onRetry={onRetry} />
      </Provider>,
    );
  });
  // Let the streak count up.
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  return (renderer as unknown as TestRenderer.ReactTestRenderer).root;
}

function textOf(node: ReactTestInstance): string {
  return node.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join(' ');
}

/** The native views with this testID. */
const byId = (root: ReactTestInstance, testID: string) =>
  root.findAll((n) => typeof n.type === 'string' && n.props.testID === testID);

beforeEach(() => jest.useFakeTimers({ now: new Date(`${TODAY}T12:00:00Z`) }));
afterEach(() => {
  act(() => renderer?.unmount());
  renderer = null;
  jest.useRealTimers();
});

describe('progress not loaded', () => {
  it('shows no streak number and no total', () => {
    const root = show(makeStore());
    const [streak] = byId(root, 'today-streak');
    expect(textOf(streak)).not.toMatch(/\d/);
    expect(streak.props.accessibilityLabel).toContain(i18n.t('common.loading'));
    expect(streak.props.accessibilityLabel).not.toContain('0 days');
    expect(byId(root, 'today-total-xp')).toHaveLength(0);
  });

  it('says so when it failed, and the retry reloads', () => {
    const store = makeStore();
    store.dispatch(progressFailed);
    const onRetry = jest.fn();
    const root = show(store, onRetry);
    const [streak] = byId(root, 'today-streak');
    expect(textOf(streak)).toContain(i18n.t('dashboard.noData'));
    expect(textOf(streak)).not.toMatch(/\d/);
    expect(byId(root, 'today-total-xp')).toHaveLength(0);
    const retry = root.findAll((n) => n.props.title === i18n.t('common.retry'))[0];
    act(() => {
      retry.props.onPress();
    });
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe('progress loaded', () => {
  it('shows the real numbers, and an idle week to someone who has XP', () => {
    const store = makeStore();
    store.dispatch(progressOf(5, 120));
    const root = show(store);
    expect(textOf(byId(root, 'today-streak')[0])).toContain('5');
    expect(textOf(byId(root, 'today-total-xp')[0])).toBe('120 XP');
    expect(textOf(root)).toContain(i18n.t('dashboard.chartIdle'));
  });

  it('shows a real zero, and reads the tile as it looks', () => {
    const store = makeStore();
    store.dispatch(progressOf(0, 0));
    const root = show(store);
    const [streak] = byId(root, 'today-streak');
    expect(textOf(streak)).toContain('0');
    expect(streak.props.accessibilityLabel).toMatch(/^Streak: 0 days\. best 9 days/);
    expect(textOf(byId(root, 'today-total-xp')[0])).toBe('0 XP');
    expect(textOf(root)).toContain(i18n.t('dashboard.chartEmpty'));
  });
});

describe('quests', () => {
  it("counts today's list", () => {
    const store = makeStore();
    loadQuests(store, TODAY);
    expect(textOf(show(store))).toContain('1 of 2 done');
  });

  it("makes no claim about today from yesterday's list", () => {
    const store = makeStore();
    loadQuests(store, YESTERDAY);
    const text = textOf(show(store));
    expect(text).not.toContain('of 2 done');
    expect(text).not.toContain('is leading');
  });

  it('says the quests did not load when the refresh of an old list fails', () => {
    const store = makeStore();
    loadQuests(store, YESTERDAY);
    store.dispatch(fetchDailyQuests.pending('next', { silent: true }));
    store.dispatch(fetchDailyQuests.rejected(null, 'next', { silent: true }, 'no connection'));
    const root = show(store);
    expect(textOf(byId(root, 'today-headline')[0])).toContain('did not load');
    expect(textOf(root)).not.toContain('of 2 done');
  });
});
