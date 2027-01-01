import type { DayScore } from '../../analytics/api';
import { lastDays, pillarBalance, scored, weekTotals, withLiveDay, type LiveDay } from '../series';

jest.mock('../../../lib/supabase', () => ({ supabase: {} }));

const day = (date: string, over: Partial<DayScore> = {}): DayScore => ({
  date, overall: 50, health: 50, family: 40, work: 30, fun: 20, spirituality: 10,
  assigned: 5, completed: 2, skipped: 1, xp: 20, ...over,
});
const live = (over: Partial<LiveDay> = {}): LiveDay => ({
  date: '2026-03-10', overall: 79.6, pillars: { health: 100 }, assigned: 5, completed: 4, xp: 70, ...over,
});

describe('withLiveDay', () => {
  const rows = [day('2026-03-09'), day('2026-03-10')];
  it("replaces today's saved row with the live numbers", () => {
    const out = withLiveDay(rows, live(), '2026-03-10');
    expect(out).toHaveLength(2);
    expect(out[1]).toMatchObject({ date: '2026-03-10', overall: 80, health: 100, family: 0, xp: 70, skipped: 1 });
  });
  it('puts every live pillar in its own column', () => {
    const pillars = { health: 1, family: 2, work: 3, fun: 4, spirituality: 5 };
    expect(withLiveDay(rows, live({ pillars }), '2026-03-10')[1]).toMatchObject(pillars);
  });
  it('keeps the saved XP while the live XP is unknown', () => {
    expect(withLiveDay(rows, live({ xp: null }), '2026-03-10')[1].xp).toBe(20);
    // No saved row either: unknown, and neither a zero day nor a zero week.
    const unknown = withLiveDay([], live({ xp: null }), '2026-03-10');
    expect(unknown[0].xp).toBeNull();
    expect(weekTotals(unknown, '2026-03-10', 1)[0].xp).toBeNull();
  });
  it("ignores yesterday's store and a day without quests", () => {
    expect(withLiveDay(rows, live({ date: '2026-03-09' }), '2026-03-10')).toBe(rows);
    expect(withLiveDay(rows, live({ assigned: 0 }), '2026-03-10')).toBe(rows);
    expect(withLiveDay(rows, null, '2026-03-10')).toBe(rows);
  });
});

describe('lastDays', () => {
  it('ends today, crosses months and leaves gaps empty', () => {
    const out = lastDays([day('2026-03-01')], '2026-03-02', 4);
    expect(out.map((p) => p.date)).toEqual(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02']);
    expect(out.map((p) => p.day !== null)).toEqual([false, false, true, false]);
  });
});

describe('weekTotals', () => {
  it('sums 7-day blocks that end today and keeps empty blocks null', () => {
    const rows = [day('2026-03-14', { xp: 5 }), day('2026-03-08', { xp: 10 }), day('2026-03-07', { xp: 3 })];
    expect(weekTotals(rows, '2026-03-14', 3)).toEqual([
      { start: '2026-02-22', end: '2026-02-28', xp: null },
      { start: '2026-03-01', end: '2026-03-07', xp: 3 },
      { start: '2026-03-08', end: '2026-03-14', xp: 15 },
    ]);
  });
});

describe('pillarBalance', () => {
  it('averages only days that had quests', () => {
    const points = lastDays(
      [day('2026-03-08', { health: 80 }), day('2026-03-09', { health: 41 }), day('2026-03-10', { assigned: 0, health: 0 })],
      '2026-03-10', 5,
    );
    expect(points.filter(scored)).toHaveLength(2);
    expect(pillarBalance(points)[0]).toEqual({ pillar: 'health', value: 61, days: 2, strongDays: 1 });
  });
  it('has no value without scored days', () => {
    expect(pillarBalance(lastDays([], '2026-03-10', 5)).every((b) => b.value === null && b.days === 0)).toBe(true);
  });
});
