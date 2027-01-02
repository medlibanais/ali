// Insights before the first finished quest, and "Next up" once the quests of
// a low-energy focus are done while others are still open.

import React from 'react';
import { Provider } from 'react-redux';
import { combineReducers, configureStore } from '@reduxjs/toolkit';
import TestRenderer, { act } from 'react-test-renderer';
import type { Quest } from '../../../api/types';
import planningReducer from '../../planning/store';
import questsReducer, { fetchDailyQuests } from '../../../store/slices/questsSlice';
import themeReducer from '../../../store/slices/themeSlice';
import userReducer from '../../../store/slices/userSlice';
import type { DayScore } from '../../analytics/api';
import { addDays, todayInTimezone } from '../../analytics/yearHeatmap';

jest.mock('../../../lib/supabase', () => ({ supabase: {} }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: () => undefined }) }));
jest.mock('../../../components/Motion', () => {
  const { Pressable, View } = jest.requireActual('react-native');
  return {
    FadeInUp: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    PressableScale: Pressable,
  };
});
jest.mock('../../../components/icons', () => ({ ChevronGlyph: () => null, PillarGlyph: () => null }));
jest.mock('../../../components/charts/BalanceMap', () => ({ __esModule: true, default: () => null }));
jest.mock('../../../components/charts/BarChartSvg', () => ({ __esModule: true, default: () => null }));
jest.mock('../../../components/charts/LineChartSvg', () => ({ __esModule: true, default: () => null }));

// eslint-disable-next-line import/first
import InsightsBoard from '../InsightsBoard';

const EMPTY = 'Your first finished quest draws this chart.';
const DONE = 'Everything is done for today.';
const today = todayInTimezone(null);

const quest = (id: string, completed: boolean, date: string): Quest => ({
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
  assigned_date: date,
  completed,
  completed_at: null,
  skipped: false,
  priority: 1,
});

const day = (completed: number): DayScore => ({
  date: today,
  overall: completed * 20,
  health: completed * 20,
  family: 0,
  work: 0,
  fun: 0,
  spirituality: 0,
  assigned: 5,
  completed,
  skipped: 0,
  xp: completed * 10,
});

/** Mounts the board and returns the texts of one card. */
function cardTexts(
  card: string,
  { rows = [], quests = [], focusIds, date = today }: { rows?: DayScore[]; quests?: Quest[]; focusIds?: string[]; date?: string },
): string[] {
  const store = configureStore({
    reducer: combineReducers({ planning: planningReducer, quests: questsReducer, theme: themeReducer, user: userReducer }),
    preloadedState: {
      planning: {
        owner: 'u1',
        data: { weeks: {}, focus: focusIds ? { date, kind: 'low' as const, ids: focusIds } : null, suggestion: null },
      },
    },
  });
  store.dispatch(fetchDailyQuests.pending('req', undefined));
  store.dispatch(fetchDailyQuests.fulfilled({ date, daily_life_score: 0, pillars: {}, quests }, 'req', undefined));
  let tree: TestRenderer.ReactTestRenderer | null = null;
  act(() => {
    tree = TestRenderer.create(
      <Provider store={store}>
        <InsightsBoard series={{ today, rows, status: 'ready', retry: () => undefined }} />
      </Provider>,
    );
  });
  const renderer = tree as unknown as TestRenderer.ReactTestRenderer;
  const texts = renderer.root
    .findAllByProps({ testID: card })[0]
    .findAll((n) => typeof n.props.children === 'string')
    .map((n) => String(n.props.children));
  act(() => renderer.unmount());
  return texts;
}

describe('the life score card', () => {
  it('stays empty, without an average, until a quest is finished', () => {
    const texts = cardTexts('insights-line', { rows: [day(0)] });
    expect(texts).toContain(EMPTY);
    expect(texts).not.toContain('average');
  });

  it('shows the average from the first finished quest', () => {
    const texts = cardTexts('insights-line', { rows: [day(1)] });
    expect(texts).not.toContain(EMPTY);
    expect(texts).toContain('20');
    expect(texts).toContain('average');
  });
});

describe('Next up', () => {
  it('lists the open quests when the focus list is finished', () => {
    const texts = cardTexts('insights-next-up', {
      quests: [quest('walk', true, today), quest('read', false, today)],
      focusIds: ['walk'],
    });
    expect(texts).toContain('read');
    expect(texts).not.toContain(DONE);
  });

  it('says done only when nothing is open', () => {
    expect(cardTexts('insights-next-up', { quests: [quest('walk', true, today)], focusIds: ['walk'] })).toContain(DONE);
  });

  it("does not show yesterday's quests as today's", () => {
    const yesterday = addDays(today, -1);
    const texts = cardTexts('insights-next-up', { quests: [quest('old', false, yesterday)], date: yesterday });
    // Only the card's label: a skeleton stands in for the list.
    expect(new Set(texts)).toEqual(new Set(['Next up']));
  });
});
