// Editing the interview answers in Profile sends what changed and nothing else.

jest.mock('../../../lib/supabase', () => ({ supabase: {} }));
jest.mock('react-native-mmkv', () => ({
  MMKV: class {
    getString = () => undefined;
    set = () => undefined;
    delete = () => undefined;
    getAllKeys = () => [];
  },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../components/Button', () => () => null);
jest.mock('../../../components/Stepper', () => () => null);
jest.mock('../AnswerChip', () => () => null);

/* eslint-disable import/first */
import type { UserGoals, UserProfile } from '../../../store/slices/userSlice';
import { changedGoals, readAnswers } from '../EditAnswers';
import { type Draft, resetAnswer, stepsFor } from '../interview';
/* eslint-enable import/first */

const profile = { first_name: 'Sam', username: 'sam_1', dream_body: null, dream_personality: ['calm', 'curious'] } as unknown as UserProfile;
const goals = {
  focus_pillar: 'work',
  workouts_per_week: 3,
  sleep_target_hours: 7.5,
  water_liters_per_day: 2,
  call_parents_frequency: 'weekly',
  quality_time_hours_per_week: 4,
  deep_work_hours_per_week: 12,
  career_goal: null,
  skill_to_develop: 'Go',
  hobbies: ['reading', 'chess', 'pottery'],
  weekly_fun_hours: 7,
  religion: 'Muslim',
  prayer_frequency: '5_daily',
  spiritual_practice: 'Quran',
} as unknown as UserGoals;

const { draft } = readAnswers(profile, goals);
const change = (over: Partial<Draft>) => changedGoals(draft, { ...draft, ...over });
const clear = (id: string) => {
  const step = stepsFor(draft).find((s) => s.id === id);
  if (!step || step.kind === 'intro') throw new Error(`no step ${id}`);
  return changedGoals(draft, resetAnswer(step, draft));
};

it('sends nothing when nothing changed, and one column for one change', () => {
  expect(change({})).toEqual({});
  expect(change({ workoutsPerWeek: 5 })).toEqual({ workouts_per_week: 5 });
});

it('clears a religion together with what followed from it', () => {
  expect(clear('religion')).toEqual({ religion: null, prayer_frequency: null });
  expect(change({ religion: 'Christian' })).toEqual({ religion: 'Christian', prayer_frequency: null });
});

it('keeps the person\'s own words when a chip is added', () => {
  expect(draft.otherHobbies).toBe('chess, pottery');
  expect(change({ hobbies: ['reading', 'art'] })).toEqual({ hobbies: ['reading', 'art', 'chess', 'pottery'] });
});

it('shows an unanswered question as unanswered, not as the default', () => {
  const { missing } = readAnswers(profile, { focus_pillar: 'family', hobbies: [] } as unknown as UserGoals);
  expect(missing).toEqual(expect.arrayContaining(['workoutsPerWeek', 'religion']));
  expect(missing).not.toContain('focus');
});
