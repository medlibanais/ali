import en from '../../../i18n/locales/en.json';
import fr from '../../../i18n/locales/fr.json';
import ar from '../../../i18n/locales/ar.json';
import i18n from '../../../i18n';
import { parseAccent, plainText } from '../../../lib/accentText';
import { PILLARS, type Pillar } from '../../../theme/tokens';
import {
  factTexts,
  headlineText,
  monthFacts,
  monthHeadline,
  todayFacts,
  todayHeadline,
  type Headline,
  type TodayInput,
} from '../headline';
import type { DayPoint, PillarBalance } from '../series';

const scores = (health: number, family: number, work: number, fun: number, spirituality: number) => ({
  health, family, work, fun, spirituality,
});
const balance = (values: Partial<Record<Pillar, number>>): PillarBalance[] =>
  PILLARS.map((pillar) => ({ pillar, value: values[pillar] ?? null, days: 3, strongDays: 0 }));

describe('todayHeadline', () => {
  const today = (s: Partial<Record<Pillar, number>>, totalQuests = 5, focus: Pillar | null = null) =>
    todayHeadline({ scores: s, openQuests: 3, totalQuests, focus });

  it('says quests are coming when there are none', () => {
    expect(today({}, 0)).toEqual({ key: 'dashboard.headline.noQuests' });
  });
  it('does not promise quests after a failed load', () => {
    const input = { scores: {}, openQuests: 0, totalQuests: 0, failed: true };
    expect(todayHeadline(input)).toEqual({ key: 'dashboard.headline.failed' });
    expect(todayHeadline({ ...input, totalQuests: 4, openQuests: 4 }).key).toBe('dashboard.headline.waiting');
  });
  it('counts open quests before anything is done', () => {
    expect(today({})).toEqual({ key: 'dashboard.headline.waiting', count: 3 });
  });
  it('names the leader and counts pillars strictly above 70', () => {
    expect(today(scores(90, 80, 70, 71, 0))).toEqual({
      key: 'dashboard.headline.leadingStrong', pillar: 'health', count: 3, value: 70,
    });
  });
  it('names the leader with its score when no pillar is above 70', () => {
    expect(today(scores(10, 50, 0, 0, 0))).toEqual({ key: 'dashboard.headline.leading', pillar: 'family', value: 50 });
  });
  it('celebrates when all five are strong', () => {
    expect(today(scores(80, 80, 80, 80, 80)).key).toBe('dashboard.headline.allStrong');
  });
  it('breaks a tie with the focus pillar', () => {
    expect(today(scores(50, 50, 50, 0, 0)).pillar).toBe('health');
    expect(today(scores(50, 50, 50, 0, 0), 5, 'work').pillar).toBe('work');
  });
});

describe('todayHeadline by tone', () => {
  // An even and an odd day number, so both versions of a sentence appear.
  const EVEN = '2026-11-15';
  const ODD = '2026-11-14';
  const day = (input: Partial<TodayInput>): TodayInput => ({ scores: {}, openQuests: 5, totalQuests: 5, ...input });
  const key = (input: Partial<TodayInput>) => todayHeadline(day(input)).key.replace('dashboard.headline.', '');
  const started = { openQuests: 4, totalQuests: 6 };

  it('greets in the morning only', () => {
    expect(todayHeadline(day({ hour: 8 }))).toEqual({ key: 'dashboard.headline.morning', count: 5 });
    expect([4, 5, 11, 12, 17].map((hour) => key({ hour }))).toEqual(['waiting', 'morning', 'morning', 'waiting', 'waiting']);
  });
  it('invites in the evening, with the streak when there is one', () => {
    expect(todayHeadline(day({ hour: 20, streak: 9 }))).toEqual({ key: 'dashboard.headline.streak', count: 9 });
    expect(key({ hour: 18, streak: 2 })).toBe('streak');
    expect(key({ hour: 17, streak: 9 })).toBe('waiting');
    expect(key({ hour: 20, streak: 1 })).toBe('evening');
    expect(key({ hour: 20, streak: 0 })).toBe('evening');
  });
  it('does not mention a streak or an hour it does not know', () => {
    expect(todayHeadline(day({ hour: 20, streak: null }))).toEqual({ key: 'dashboard.headline.evening' });
    expect(todayHeadline(day({ hour: 20 }))).toEqual({ key: 'dashboard.headline.evening' });
    expect(key({ streak: 9 })).toBe('waiting');
    expect(key({ streak: 9, hour: null })).toBe('waiting');
  });
  it('says so when everything is done, whatever else is true', () => {
    expect(todayHeadline(day({ openQuests: 0, scores: scores(100, 100, 100, 100, 100), streak: 9, hour: 20 }))).toEqual({
      key: 'dashboard.headline.allDone', count: 5,
    });
  });
  it('is nearly done with one or two quests left and most behind', () => {
    const open = (openQuests: number, totalQuests: number) => key({ openQuests, totalQuests, scores: { health: 50 } });
    expect(todayHeadline(day({ openQuests: 1, scores: { health: 50 } }))).toEqual({ key: 'dashboard.headline.nearly', count: 1 });
    expect(open(2, 6)).toBe('nearly');
    expect(open(2, 5)).toBe('leading');
    expect(open(1, 2)).toBe('leading');
    expect(open(3, 20)).toBe('leading');
  });
  it('puts five strong pillars before the quests that are left', () => {
    expect(key({ openQuests: 1, totalQuests: 20, scores: scores(80, 80, 80, 80, 80) })).toBe('allStrong');
  });
  it('is on a roll from three days, until a pillar is strong', () => {
    expect(todayHeadline(day({ ...started, scores: { health: 50 }, streak: 3 }))).toEqual({
      key: 'dashboard.headline.roll', count: 3,
    });
    expect(key({ ...started, scores: { health: 50 }, streak: 2 })).toBe('leading');
    expect(key({ ...started, scores: { health: 50 }, streak: null })).toBe('leading');
    expect(key({ ...started, scores: { health: 80 }, streak: 9 })).toBe('leadingStrong');
  });
  it('names no leader while the scores are unknown', () => {
    expect(todayHeadline(day(started))).toEqual({ key: 'dashboard.headline.waiting', count: 4 });
  });

  const next = (input: Partial<TodayInput>) =>
    todayHeadline(day({ ...started, scores: scores(80, 40, 0, 40, 0), date: ODD, ...input }));
  it('names the weakest pillar that still has a quest, never one without', () => {
    expect(next({ openPillars: ['family', 'work'] })).toEqual({
      key: 'dashboard.headline.next', pillar: 'health', other: 'work',
    });
    expect(next({ openPillars: ['family'] }).other).toBe('family');
    expect(next({}).key).toBe('dashboard.headline.leadingStrong');
    // The leader itself is not what comes next.
    expect(next({ openPillars: ['health'] }).key).toBe('dashboard.headline.leadingStrong');
  });
  it('breaks a tie for the weakest with the focus pillar, then the usual order', () => {
    const openPillars: Pillar[] = ['family', 'fun'];
    expect(next({ openPillars }).other).toBe('family');
    expect(next({ openPillars, focus: 'fun' }).other).toBe('fun');
  });

  it('gives the same sentence all day and another one the day after', () => {
    for (const input of [{}, { hour: 8 }, { hour: 20, streak: 9 }, { openQuests: 0 }, { ...started, scores: { health: 50 }, streak: 9 }]) {
      expect(key({ ...input, date: EVEN })).toBe(key(input));
      expect(key({ ...input, date: ODD })).toBe(`${key(input)}2`);
      expect(key({ ...input, date: ODD })).toBe(key({ ...input, date: ODD }));
    }
    expect(key({ date: 'not a date' })).toBe('waiting');
  });
});

describe('todayFacts', () => {
  const say = (over: Partial<Parameters<typeof todayFacts>[0]> = {}, headline: Headline = { key: 'dashboard.headline.leadingStrong' }) =>
    factTexts(todayFacts({ scores: scores(80, 40, 0, 0, 0), openQuests: 6, totalQuests: 10, xpToday: 45, ...over }, headline));

  it('gives the quests, the best pillar and the XP of today', () => {
    expect(say()).toEqual(['4 of 10 quests done', 'Health: 80', '45 XP today']);
  });
  it('leaves out what is unknown or zero', () => {
    expect(say({ xpToday: null })).toEqual(['4 of 10 quests done', 'Health: 80']);
    expect(say({ openQuests: 10, scores: {}, xpToday: 0 })).toEqual([]);
    expect(say({ openQuests: 0, totalQuests: 0, xpToday: 0 })).toEqual([]);
  });
  it('names no best pillar when two are equal', () => {
    expect(say({ scores: scores(80, 80, 0, 0, 0) })).toEqual(['4 of 10 quests done', '45 XP today']);
  });
  it('does not repeat the headline', () => {
    expect(say({}, { key: 'dashboard.headline.leading', pillar: 'health', value: 80 })).toEqual(['4 of 10 quests done', '45 XP today']);
    expect(say({ openQuests: 0 }, { key: 'dashboard.headline.allDone', count: 10 })).toEqual(['Health: 80', '45 XP today']);
  });
});

describe('monthFacts', () => {
  const point = (completed: number | null, assigned = 5): DayPoint => ({
    date: '2026-11-14',
    day: completed === null ? null : { date: '2026-11-14', overall: 50, ...scores(50, 50, 50, 50, 50), assigned, completed, skipped: 0, xp: 0 },
  });
  it('counts quests and the days that had one', () => {
    const facts = monthFacts([point(null), point(3), point(0), point(1)]);
    expect(factTexts(facts)).toEqual(['4 quests in 28 days', '2 active days']);
  });
  it('is empty without a finished quest', () => {
    expect(monthFacts([point(null), point(0)])).toEqual([]);
  });
});

describe('headlineText', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });
  const text = (headline: Headline) => plainText(headlineText(headline));
  const next: Headline = { key: 'dashboard.headline.next', pillar: 'health', other: 'fun' };

  it('uses the article in French', async () => {
    expect(text(next)).toBe('Health leads the day. Next up: Fun.');
    await i18n.changeLanguage('fr');
    expect(text(next)).toBe('En tête : la santé. À\u00a0suivre : les loisirs.');
  });
  it('uses the right Arabic plural', async () => {
    await i18n.changeLanguage('ar');
    const left = (count: number) => text({ key: 'dashboard.headline.nearly', count });
    expect(left(1)).toContain('مهمة واحدة');
    expect(left(2)).toContain('مهمتان');
    const streak = (count: number) => text({ key: 'dashboard.headline.streak', count });
    expect([3, 11, 100].map(streak)).toEqual([
      expect.stringContaining('3 أيام'), expect.stringContaining('11 يومًا'), expect.stringContaining('100 يوم'),
    ]);
  });
});

describe('monthHeadline', () => {
  it('has its own sentence without data', () => {
    expect(monthHeadline(balance({})).key).toBe('dashboard.headline.monthEmpty');
    expect(monthHeadline(balance({ health: 0, family: 0, work: 0, fun: 0, spirituality: 0 })).key).toBe(
      'dashboard.headline.monthEmpty',
    );
  });
  it('names the strongest and the weakest pillar', () => {
    expect(monthHeadline(balance(scores(80, 60, 50, 40, 20)))).toEqual({
      key: 'dashboard.headline.month', pillar: 'health', other: 'spirituality', value: 20,
    });
    expect(monthHeadline(balance(scores(80, 60, 50, 40, 20)), null, '2026-11-14').key).toBe('dashboard.headline.month2');
  });
  it('calls a small difference even', () => {
    expect(monthHeadline(balance(scores(62, 60, 61, 60, 59))).key).toBe('dashboard.headline.monthEven');
  });
});

describe('accent markers', () => {
  it('splits a sentence in order', () => {
    expect(parseAccent('One <a>two</a> three')).toEqual([
      { text: 'One ', accent: false }, { text: 'two', accent: true }, { text: ' three', accent: false },
    ]);
  });
  it('drops a broken marker instead of showing it', () => {
    expect(parseAccent('One <a>two')).toEqual([{ text: 'One two', accent: false }]);
    expect(plainText('<a>One</a> two')).toBe('One two');
  });
  it.each([['en', en], ['fr', fr], ['ar', ar]])('every %s headline highlights exactly one phrase', (_, locale) => {
    for (const text of Object.values(locale.dashboard.headline)) {
      expect(parseAccent(text).filter((s) => s.accent)).toHaveLength(1);
      expect(plainText(text)).not.toMatch(/<|>/);
    }
  });
});
