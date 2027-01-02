jest.mock('../../../lib/supabase', () => ({ supabase: {} }));

// eslint-disable-next-line import/first
import { streakWord } from '../streak';

const base = { streak: 9, doneToday: true, hour: 20, today: '2027-01-01', prediction: null };
const risky = { probability: 12, forDay: '2027-01-02' };

it('says nothing without a streak or before the day is known', () => {
  expect(streakWord({ ...base, streak: 0, doneToday: false })).toBeNull();
  expect(streakWord({ ...base, doneToday: null })).toBeNull();
});

it('offers one quest in the evening of an untouched day, not before', () => {
  expect(streakWord({ ...base, doneToday: false, hour: 17 })).toBeNull();
  expect(streakWord({ ...base, doneToday: false, hour: 18 })).toBe('today');
});

it('marks 7, 30 and 100 on the day they are reached', () => {
  expect(streakWord({ ...base, streak: 30 })).toBe('milestone');
  expect(streakWord({ ...base, streak: 30, doneToday: false })).toBe('today');
  expect(streakWord({ ...base, streak: 31 })).toBeNull();
});

it('uses a forecast only when it is about a day to come', () => {
  expect(streakWord({ ...base, prediction: risky })).toBe('tomorrow');
  expect(streakWord({ ...base, prediction: { ...risky, forDay: '2027-01-01' } })).toBeNull();
  expect(streakWord({ ...base, prediction: { ...risky, probability: 55 } })).toBeNull();
  expect(streakWord({ ...base, prediction: { ...risky, probability: null } })).toBeNull();
});
