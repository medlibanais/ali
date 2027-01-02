// The invented person of demo mode: one believable month. Same numbers every
// time, so a video can be filmed again.

import i18n from '../../i18n';
import { DEMO_USER_ID } from '../../lib/demoMode';
import { cumulativeXpForLevel } from '../../lib/levels';
import { PILLARS, type Pillar } from '../../theme/tokens';

export type Row = Record<string, unknown>;
export type Tables = Record<string, Row[]>;

export const DEMO_STREAK = 20;
const DAYS = 60;
const LEVEL = 8;
/** The second finished quest levels up at the latest: the moment to film. */
const TO_NEXT_LEVEL = 15;
/** Days without a finished quest, before the streak began. */
const MISSED = [DEMO_STREAK, 21, 27, 34, 41, 42];

type QuestKey = 'run' | 'call' | 'focus' | 'gratitude' | 'dinner' | 'read' | 'plan';

const QUESTS: { key: QuestKey; pillar: Pillar; difficulty: 'easy' | 'medium' | 'hard'; xp: number; minutes: number; done?: true }[] = [
  { key: 'run', pillar: 'health', difficulty: 'medium', xp: 20, minutes: 30, done: true },
  { key: 'call', pillar: 'family', difficulty: 'easy', xp: 10, minutes: 10 },
  { key: 'focus', pillar: 'work', difficulty: 'hard', xp: 50, minutes: 50, done: true },
  { key: 'gratitude', pillar: 'spirituality', difficulty: 'easy', xp: 10, minutes: 5, done: true },
  { key: 'dinner', pillar: 'family', difficulty: 'medium', xp: 20, minutes: 45 },
  { key: 'read', pillar: 'fun', difficulty: 'easy', xp: 10, minutes: 20 },
  { key: 'plan', pillar: 'work', difficulty: 'easy', xp: 10, minutes: 10 },
];

function dayBefore(today: string, n: number): string {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

/** Slow waves of different length per pillar on a gentle climb. */
function scoresOn(n: number): Record<Pillar, number> {
  const wave = (shift: number, size: number, base: number) =>
    clamp(base + size * Math.sin((DAYS - n + shift) / 4.3) + size * 0.4 * Math.sin((DAYS - n) * 1.7 + shift) + (DAYS - n) * 0.25);
  return {
    health: wave(0, 10, 66),
    work: wave(9, 9, 60),
    spirituality: wave(13, 8, 62),
    family: wave(5, 12, 50),
    fun: wave(2, 14, 40),
  };
}

/** Score of a pillar today: the share of its quests that are done. */
function scoresToday(quests: Row[]): Record<Pillar, number> {
  const out = {} as Record<Pillar, number>;
  for (const pillar of PILLARS) {
    const mine = quests.filter((q) => q.pillar === pillar);
    const done = mine.filter((q) => (q.quest_completions as Row[]).length > 0).length;
    out[pillar] = mine.length === 0 ? 0 : clamp((100 * done) / mine.length);
  }
  return out;
}

const mean = (s: Record<Pillar, number>) => clamp(PILLARS.reduce((sum, p) => sum + s[p], 0) / PILLARS.length);

/** Writes today's line of daily_scores from the quests as they are now. */
export function scoreToday(tables: Tables, today: string): number {
  const done = tables.quests.filter((q) => (q.quest_completions as Row[]).length > 0);
  const scores = scoresToday(tables.quests);
  const row: Row = {
    user_id: DEMO_USER_ID,
    score_date: today,
    overall: mean(scores),
    ...scores,
    assigned_count: tables.quests.length,
    completed_count: done.length,
    skipped_count: 0,
    xp_earned: done.reduce((sum, q) => sum + Number(q.xp_reward), 0),
  };
  tables.daily_scores = [...tables.daily_scores.filter((r) => r.score_date !== today), row];
  return Number(row.overall);
}

export function sampleTables(today: string, now: Date): Tables {
  const stamp = now.toISOString();
  const quests: Row[] = QUESTS.map((q, i) => ({
    id: `demo-${q.key}`,
    user_id: DEMO_USER_ID,
    predefined_id: null,
    pillar: q.pillar,
    title: i18n.t(`demo.quests.${q.key}`),
    description: '',
    difficulty: q.difficulty,
    xp_reward: q.xp,
    is_ai_generated: false,
    why_this_matters: null,
    time_estimate_minutes: q.minutes,
    assigned_date: today,
    skipped: false,
    priority: i + 1,
    quest_completions: q.done ? [{ id: `demo-c-${q.key}`, completed_at: stamp, undone_at: null }] : [],
  }));
  const history: Row[] = [];
  for (let n = DAYS; n >= 1; n -= 1) {
    if (MISSED.includes(n)) continue;
    const scores = scoresOn(n);
    const overall = mean(scores);
    history.push({
      user_id: DEMO_USER_ID,
      score_date: dayBefore(today, n),
      overall,
      ...scores,
      assigned_count: 7,
      completed_count: Math.max(1, Math.round((overall * 7) / 100)),
      skipped_count: 0,
      xp_earned: Math.round(overall * 1.9) + (n % 4) * 10,
    });
  }
  const xpToday = QUESTS.reduce((sum, q) => sum + (q.done ? q.xp : 0), 0);
  const tables: Tables = {
    profiles: [
      {
        id: DEMO_USER_ID,
        first_name: i18n.t('demo.name'),
        username: 'demo',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        onboarding_completed: true,
        avatar_mode: 'avatar',
        avatar_config: null,
        theme_preference: null,
        language: i18n.language,
        stats_visibility: 'private',
        invite_code: null,
        career_goal: null,
      },
    ],
    user_goals: [{ user_id: DEMO_USER_ID, focus_pillar: 'family', hobbies: [], dream_personality: [] }],
    gamification: [
      {
        user_id: DEMO_USER_ID,
        level: LEVEL,
        total_xp: cumulativeXpForLevel(LEVEL + 1) - TO_NEXT_LEVEL,
        current_streak: DEMO_STREAK,
        best_streak: 34,
        xp_today: xpToday,
        xp_today_date: today,
        streak_probability: 88,
        streak_prediction_for: dayBefore(today, -1),
        streak_prediction_at: stamp,
        streak_prediction_detail: null,
      },
    ],
    quests,
    daily_scores: history,
  };
  scoreToday(tables, today);
  return tables;
}
