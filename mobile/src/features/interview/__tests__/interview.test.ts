import {
  canContinue, cleanUsername, clearInterview, INITIAL_DRAFT, loadInterview, resetAnswer, restore, saveInterview,
  stepsFor, toPayload, type Draft,
} from '../interview';

const mockStore = new Map<string, string>();
jest.mock('../../../lib/supabase', () => ({ supabase: {} }));
jest.mock('../../../lib/kvStore', () => ({
  kvStore: { delete: (k: string) => mockStore.delete(k) },
  readJson: (k: string) => JSON.parse(mockStore.get(k) ?? 'null'),
  writeJson: (k: string, v: unknown) => mockStore.set(k, JSON.stringify(v)),
}));

const draft = (over: Partial<Draft> = {}): Draft => ({ ...INITIAL_DRAFT, firstName: 'Sam', username: 'sam_1', ...over });
const ids = (d: Draft) => stepsFor(d).map((s) => s.id);
const step = (id: string) => {
  const found = stepsFor(draft()).find((s) => s.id === id);
  if (!found) throw new Error(id);
  return found;
};

describe('questions', () => {
  it('starts with hello and the name, ends with the username', () => {
    expect(ids(draft()).slice(0, 3)).toEqual(['hello', 'firstName', 'focus']);
    expect(ids(draft()).slice(-1)).toEqual(['username']);
  });
  it('asks about prayer only when the answer is open', () => {
    expect(ids(draft({ religion: 'Christian' }))).toContain('prayer');
    expect(ids(draft({ religion: 'Muslim' }))).not.toContain('prayer');
    expect(ids(draft({ religion: 'None' }))).not.toContain('prayer');
  });
  it('requires only a name and a valid username', () => {
    const blank = { ...INITIAL_DRAFT };
    expect(stepsFor(blank).filter((s) => !canContinue(s, blank)).map((s) => s.id)).toEqual(['firstName', 'username']);
    expect(canContinue(step('username'), draft({ username: 'ab' }))).toBe(false);
  });
  it('cleans a username while typing', () => expect(cleanUsername('Sam Doe-9!')).toBe('samdoe9'));
  it('puts the starting value back on skip', () => {
    expect(resetAnswer(step('workouts'), draft({ workoutsPerWeek: 7, skill: 'x' }))).toMatchObject({ workoutsPerWeek: 3, skill: 'x' });
  });
});

describe('toPayload', () => {
  it('saves the focus pillar and trims text', () => {
    const out = toPayload(draft({ focus: 'work', firstName: ' Sam ', careerGoal: ' CTO ' }), 'Africa/Tunis');
    expect(out).toMatchObject({ first_name: 'Sam', username: 'sam_1', timezone: 'Africa/Tunis' });
    expect(out.goals).toMatchObject({ focus_pillar: 'work', career_goal: 'CTO', religion: null, prayer_frequency: null });
  });
  it('sets prayer from the religion, never from an older answer', () => {
    expect(toPayload(draft({ religion: 'Muslim', prayerFrequency: 'once' }), 'UTC').goals.prayer_frequency).toBe('5_daily');
    expect(toPayload(draft({ religion: 'None', prayerFrequency: 'once' }), 'UTC').goals.prayer_frequency).toBeNull();
    expect(toPayload(draft({ religion: 'Christian', prayerFrequency: 'once' }), 'UTC').goals.prayer_frequency).toBe('once');
  });
});

describe('saved draft', () => {
  it('comes back where it stopped, per account, and can be cleared', () => {
    const saved = { step: 'skill' as const, skipped: ['career' as const], draft: draft({ focus: 'fun' }) };
    saveInterview('a', saved);
    expect(loadInterview('a')).toEqual(saved);
    expect(loadInterview('b')).toBeNull();
    clearInterview('a');
    expect(loadInterview('a')).toBeNull();
  });
  it('replaces damaged values one by one', () => {
    const out = restore({ step: 'skill', skipped: 'x', draft: { ...draft(), workoutsPerWeek: 99, hobbies: ['reading', 'x'], focus: 'money', skill: 'Go' } });
    expect(out?.draft).toMatchObject({ workoutsPerWeek: 3, hobbies: [], focus: null, skill: 'Go' });
    expect(out?.skipped).toEqual([]);
  });
  it('ignores junk and unknown steps', () => {
    expect(restore('junk')).toBeNull();
    expect(restore({ step: 'gone', draft: draft() })?.step).toBe('hello');
  });
  it('goes back to the name when it is missing', () => {
    expect(restore({ step: 'username', draft: { ...INITIAL_DRAFT } })?.step).toBe('firstName');
  });
});
