// The scores on Today follow the quest list at once: done, rolled back,
// undone and skipped, with the rule of recompute_daily_score in the database.

import type { Quest } from '../../../api/types';
import type { Pillar } from '../../../theme/tokens';
import reducer, {
  questCompletedLocally,
  questRolledBack,
  questServerState,
  skipQuest,
  undoQuest,
  type QuestsState,
} from '../questsSlice';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../lib/supabase', () => ({ supabase: {} }));

const quest = (quest_id: string, pillar: Pillar) =>
  ({ quest_id, pillar, title: quest_id, completed: false, completed_at: null, skipped: false }) as Quest;

describe('live scores', () => {
  let s: QuestsState;
  beforeEach(() => {
    s = {
      ...reducer(undefined, { type: 'init' }),
      date: '2026-03-10',
      quests: [quest('h1', 'health'), quest('h2', 'health'), quest('h3', 'health'), quest('w1', 'work')],
    };
    s = reducer(s, questCompletedLocally('h1'));
  });

  it('moves on the tap, before the server answers', () => {
    expect(s.pillarScores).toEqual({ health: 33, work: 0 });
    expect(s.dailyLifeScore).toBe(17); // mean of 33.33 and 0, rounded once
  });

  it.each([
    ['a rollback', questRolledBack('h1')],
    ['the server refusing it', questServerState({ questId: 'h1', completed: false })],
    ['an undo', { type: undoQuest.fulfilled.type, payload: { questId: 'h1' } }],
  ])('goes back to zero after %s', (_name, action) => {
    s = reducer(s, action);
    expect(s.pillarScores).toEqual({ health: 0, work: 0 });
    expect(s.dailyLifeScore).toBe(0);
  });

  it('leaves skipped quests, and pillars with only skipped quests, out', () => {
    const skip = (quest_id: string) => ({ type: skipQuest.fulfilled.type, payload: { quest_id, skips_used: 1 } });
    s = reducer(s, skip('h2'));
    expect(s.pillarScores.health).toBe(50);
    s = reducer(s, skip('w1'));
    expect(s.pillarScores).toEqual({ health: 50 });
    expect(s.dailyLifeScore).toBe(50);
  });
});
