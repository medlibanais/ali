import en from '../../../i18n/locales/en.json';
import fr from '../../../i18n/locales/fr.json';
import ar from '../../../i18n/locales/ar.json';
import { parseAccent, plainText } from '../../../lib/accentText';
import { PILLARS, type Pillar } from '../../../theme/tokens';
import { monthHeadline, todayHeadline } from '../headline';
import type { PillarBalance } from '../series';

const scores = (health: number, family: number, work: number, fun: number, spirituality: number) => ({
  health, family, work, fun, spirituality,
});
const balance = (values: Partial<Record<Pillar, number>>): PillarBalance[] =>
  PILLARS.map((pillar) => ({ pillar, value: values[pillar] ?? null, days: 3 }));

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
