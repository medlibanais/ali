jest.mock('../../../lib/supabase', () => ({ supabase: {} }));

/* eslint-disable import/first */
import { coachLine, readCoachSays } from '../coachSays';
/* eslint-enable import/first */

const says = { kind: 'line', pillar: 'family', line: 'Family is waiting for us.' } as const;
const some = { done: 3, total: 5, openPillars: ['family', 'fun'] as const };

it('joins the live count with the sentence of the day', () => {
  expect(coachLine({ ...some, says })).toEqual({ count: 'dashboard.coach.some', done: 3, total: 5, line: says.line, pillar: 'family' });
});

it('drops the sentence once its pillar is finished', () => {
  expect(coachLine({ ...some, openPillars: ['fun'], says })).toMatchObject({ next: 'dashboard.coach.someNext' });
});

it('says only the count while the coach is asked, and its own words without one', () => {
  expect(coachLine({ ...some, says: undefined })).toEqual({ count: 'dashboard.coach.some', done: 3, total: 5 });
  expect(coachLine({ ...some, done: 0, says: { kind: 'none' } })).toMatchObject({
    count: 'dashboard.coach.none',
    next: 'dashboard.coach.noneNext',
  });
  expect(coachLine({ done: 5, total: 5, openPillars: [], says })).toEqual({ count: 'dashboard.coach.all', done: 5, total: 5 });
  expect(coachLine({ done: 0, total: 0, openPillars: [], says })).toBeNull();
});

it('puts care before any count, also on a day without quests', () => {
  expect(coachLine({ ...some, says: { kind: 'health_symptom' } })).toEqual({ care: 'dashboard.coach.symptom' });
  expect(coachLine({ done: 0, total: 0, openPillars: [], says: { kind: 'crisis' } })).toEqual({ care: 'dashboard.coach.crisis' });
});

it('reads only answers it knows', () => {
  expect(readCoachSays(says)).toEqual(says);
  for (const odd of [null, 'x', {}, { kind: 'line', pillar: 'money', line: 'x' }, { kind: 'line', pillar: 'family', line: '' }]) {
    expect(readCoachSays(odd)).toEqual({ kind: 'none' });
  }
});
