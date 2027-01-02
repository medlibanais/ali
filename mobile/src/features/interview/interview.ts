// The onboarding interview as data: which questions, in which order, what an
// answer becomes in `user_goals`, and the draft that lets someone close the
// app and come back. No React here, so jest covers all of it.

import { readJson, kvStore, writeJson } from '../../lib/kvStore';
import type { OnboardingPayload } from '../../store/slices/userSlice';
import { PILLARS, type Pillar } from '../../theme/tokens';

export type CallFrequency = 'weekly' | 'bi-weekly' | 'monthly';

export interface Draft {
  firstName: string;
  focus: Pillar | null;
  workoutsPerWeek: number;
  sleepTargetHours: number;
  waterLitersPerDay: number;
  dreamBody: string;
  callFrequency: CallFrequency;
  qualityHours: number;
  deepWorkHours: number;
  careerGoal: string;
  skill: string;
  hobbies: string[];
  /** Hobbies in the person's own words, separated by commas. */
  otherHobbies: string;
  weeklyFunHours: number;
  religion: string;
  prayerFrequency: string;
  spiritualPractice: string;
  dreamPersonality: string[];
  otherTraits: string;
  username: string;
}

export const INITIAL_DRAFT: Draft = {
  firstName: '',
  focus: null,
  workoutsPerWeek: 3,
  sleepTargetHours: 8,
  waterLitersPerDay: 2.5,
  dreamBody: '',
  callFrequency: 'weekly',
  qualityHours: 5,
  deepWorkHours: 20,
  careerGoal: '',
  skill: '',
  hobbies: [],
  otherHobbies: '',
  weeklyFunHours: 8,
  religion: '',
  prayerFrequency: '',
  spiritualPractice: '',
  dreamPersonality: [],
  otherTraits: '',
  username: '',
};

type KeysOf<V> = { [K in keyof Draft]: Draft[K] extends V ? K : never }[keyof Draft];
type NumberKey = KeysOf<number>;
type ListKey = KeysOf<string[]>;
type OwnWordsKey = 'otherHobbies' | 'otherTraits';
type TextKey = OwnWordsKey | 'firstName' | 'dreamBody' | 'careerGoal' | 'skill' | 'prayerFrequency' | 'spiritualPractice' | 'username';

/** Longest answers, in characters. The database refuses a first name over 50
 *  and goal texts over 300 (migration 0031); a username has at most 20. */
export const MAX_LENGTH: Record<TextKey, number> = {
  firstName: 50,
  dreamBody: 120,
  careerGoal: 120,
  skill: 120,
  prayerFrequency: 120,
  spiritualPractice: 120,
  otherHobbies: 120,
  otherTraits: 120,
  username: 20,
};

export type StepId =
  | 'hello' | 'firstName' | 'focus' | 'workouts' | 'sleep' | 'water' | 'dreamBody' | 'calls' | 'qualityTime'
  | 'deepWork' | 'career' | 'skill' | 'hobbies' | 'funHours' | 'religion' | 'prayer' | 'practice'
  | 'personality' | 'username';

export type AnswerUnit = 'times' | 'hours' | 'hoursWeek' | 'liters';

/** Ready-made answers to a text question. Tapping one fills the field. */
export type Idea =
  | 'stronger' | 'moreEnergy' | 'atEase' | 'growInJob' | 'changeCareers' | 'ownProject' | 'language' | 'publicSpeaking'
  | 'coding' | 'everyDay' | 'onceAWeek' | 'sometimes' | 'reading' | 'meditation' | 'gratitude';

export type Step = { id: StepId; pillar?: Pillar; required?: boolean } & (
  | { kind: 'intro' }
  | { kind: 'text'; field: TextKey; placeholder: 'yourFirstName' | 'forExampleLeanAnd' | 'forExampleSeniorSoftware' | 'forExampleMachineLearning' | 'forExampleOnceDaily' | 'forExampleQuranReading' | 'eGMohamedDev'; ideas?: readonly Idea[] }
  | { kind: 'number'; field: NumberKey; min: number; max: number; step: number; unit: AnswerUnit; quick: readonly number[] }
  | { kind: 'pillar'; field: 'focus' }
  | { kind: 'choice'; field: 'callFrequency' | 'religion'; options: readonly string[] }
  | { kind: 'many'; field: ListKey; other: OwnWordsKey; options: readonly string[] }
);

const STEPS: readonly Step[] = [
  { id: 'hello', kind: 'intro' },
  { id: 'firstName', kind: 'text', field: 'firstName', placeholder: 'yourFirstName', required: true },
  { id: 'focus', kind: 'pillar', field: 'focus' },
  { id: 'workouts', pillar: 'health', kind: 'number', field: 'workoutsPerWeek', min: 0, max: 7, step: 1, unit: 'times', quick: [2, 3, 4, 5] },
  { id: 'sleep', pillar: 'health', kind: 'number', field: 'sleepTargetHours', min: 6, max: 10, step: 0.5, unit: 'hours', quick: [7, 7.5, 8, 9] },
  { id: 'water', pillar: 'health', kind: 'number', field: 'waterLitersPerDay', min: 1, max: 5, step: 0.5, unit: 'liters', quick: [1.5, 2, 2.5, 3] },
  { id: 'dreamBody', pillar: 'health', kind: 'text', field: 'dreamBody', placeholder: 'forExampleLeanAnd', ideas: ['stronger', 'moreEnergy', 'atEase'] },
  { id: 'calls', pillar: 'family', kind: 'choice', field: 'callFrequency', options: ['weekly', 'bi-weekly', 'monthly'] },
  { id: 'qualityTime', pillar: 'family', kind: 'number', field: 'qualityHours', min: 0, max: 20, step: 1, unit: 'hoursWeek', quick: [3, 5, 8, 12] },
  { id: 'deepWork', pillar: 'work', kind: 'number', field: 'deepWorkHours', min: 0, max: 50, step: 5, unit: 'hoursWeek', quick: [10, 20, 30, 40] },
  { id: 'career', pillar: 'work', kind: 'text', field: 'careerGoal', placeholder: 'forExampleSeniorSoftware', ideas: ['growInJob', 'changeCareers', 'ownProject'] },
  { id: 'skill', pillar: 'work', kind: 'text', field: 'skill', placeholder: 'forExampleMachineLearning', ideas: ['language', 'publicSpeaking', 'coding'] },
  { id: 'hobbies', pillar: 'fun', kind: 'many', field: 'hobbies', other: 'otherHobbies', options: ['sports', 'gaming', 'reading', 'travel', 'music', 'cooking', 'outdoors', 'art'] },
  { id: 'funHours', pillar: 'fun', kind: 'number', field: 'weeklyFunHours', min: 2, max: 20, step: 1, unit: 'hoursWeek', quick: [4, 8, 12, 16] },
  { id: 'religion', pillar: 'spirituality', kind: 'choice', field: 'religion', options: ['Muslim', 'Christian', 'Jewish', 'Hindu', 'Buddhist', 'Other', 'None'] },
  { id: 'prayer', pillar: 'spirituality', kind: 'text', field: 'prayerFrequency', placeholder: 'forExampleOnceDaily', ideas: ['everyDay', 'onceAWeek', 'sometimes'] },
  { id: 'practice', pillar: 'spirituality', kind: 'text', field: 'spiritualPractice', placeholder: 'forExampleQuranReading', ideas: ['reading', 'meditation', 'gratitude'] },
  { id: 'personality', kind: 'many', field: 'dreamPersonality', other: 'otherTraits', options: ['confident', 'disciplined', 'kind', 'calm', 'focused', 'generous', 'brave', 'patient'] },
  { id: 'username', kind: 'text', field: 'username', placeholder: 'eGMohamedDev', required: true },
];

/** The questions for this person. Prayer times are known for Muslims (five
 *  a day) and do not apply to someone without a religion. */
export function stepsFor(draft: Draft): Step[] {
  return STEPS.filter((s) => s.id !== 'prayer' || (draft.religion !== 'Muslim' && draft.religion !== 'None'));
}

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
export const cleanUsername = (text: string): string => text.toLowerCase().replace(/[^a-z0-9_]/g, '');

export function canContinue(step: Step, draft: Draft): boolean {
  if (step.id === 'firstName') return draft.firstName.trim().length > 0;
  if (step.id === 'username') return USERNAME_RE.test(draft.username);
  return true;
}

/** Skipping a question puts its usual starting value back. */
export function resetAnswer(step: Step, draft: Draft): Draft {
  if (step.kind === 'intro') return draft;
  const after: Draft = { ...draft, [step.field]: INITIAL_DRAFT[step.field] };
  return step.kind === 'many' ? { ...after, [step.other]: '' } : after;
}

/** The chosen options followed by the person's own words, each only once. */
export function withOwnWords(chosen: readonly string[], ownWords: string): string[] {
  const all = [...chosen];
  for (const part of ownWords.split(/[,\u060C;\u061B\n]/)) {
    const word = part.trim();
    if (word && !all.some((one) => one.toLowerCase() === word.toLowerCase())) all.push(word);
  }
  return all;
}

// ---- The reveal at the end ---------------------------------------------

/** Answers the quest generator reads, most personal first. Religion, prayer
 *  and practice are used too, but never put on show. */
const SHAPING = ['skill', 'career', 'hobbies', 'workouts', 'sleep', 'deepWork', 'calls'] as const;
export type ShapingId = (typeof SHAPING)[number];

/**
 * Up to three answers to show back, those of the focus pillar first. Only
 * answers that differ from the starting value: a number nobody touched, or a
 * skipped question, is not something the person said.
 */
export function shapingAnswers(draft: Draft): { id: ShapingId; step: Step }[] {
  const given = (step: Step): boolean => {
    if (step.kind === 'intro') return false;
    if (step.kind === 'many') return withOwnWords(draft[step.field], draft[step.other]).length > 0;
    if (step.kind === 'text') return draft[step.field].trim() !== '';
    return draft[step.field] !== INITIAL_DRAFT[step.field];
  };
  const inFocus = (step: Step): number => Number(step.pillar === draft.focus);
  return SHAPING.flatMap((id) => STEPS.filter((s) => s.id === id && given(s)).map((step) => ({ id, step })))
    .sort((a, b) => inFocus(b.step) - inFocus(a.step))
    .slice(0, 3);
}

/** Counts whole characters like the database does, so an emoji is never cut in half. */
const cut = (text: string, field: TextKey): string => Array.from(text).slice(0, MAX_LENGTH[field]).join('');

export function toPayload(draft: Draft, timezone: string): OnboardingPayload {
  const text = (field: TextKey): string => cut(draft[field].trim(), field).trim();
  const prayer = draft.religion === 'None' ? '' : text('prayerFrequency');
  return {
    username: text('username').toLowerCase(),
    first_name: text('firstName'),
    timezone,
    goals: {
      focus_pillar: draft.focus,
      workouts_per_week: draft.workoutsPerWeek,
      sleep_target_hours: draft.sleepTargetHours,
      water_liters_per_day: draft.waterLitersPerDay,
      call_parents_frequency: draft.callFrequency,
      quality_time_hours_per_week: draft.qualityHours,
      deep_work_hours_per_week: draft.deepWorkHours,
      career_goal: text('careerGoal'),
      skill_to_develop: text('skill'),
      hobbies: withOwnWords(draft.hobbies, text('otherHobbies')),
      weekly_fun_hours: draft.weeklyFunHours,
      religion: draft.religion || null,
      prayer_frequency: draft.religion === 'Muslim' ? '5_daily' : prayer || null,
      spiritual_practice: text('spiritualPractice') || null,
      dream_body: text('dreamBody'),
      dream_personality: withOwnWords(draft.dreamPersonality, text('otherTraits')),
    },
  };
}

// ---- Saved draft ------------------------------------------------------
// Kept on this device, per account. It can hold a religion, so it is
// removed when the interview ends, when the account signs out, and when the
// session expires.

export interface SavedInterview {
  step: StepId;
  skipped: StepId[];
  draft: Draft;
}

const PREFIX = 'grow.interview.v1.';
const key = (userId: string) => `${PREFIX}${userId}`;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Trusts nothing in storage: a wrong or old value falls back to the start
 *  value of that one answer. */
export function restore(saved: unknown): SavedInterview | null {
  if (!isRecord(saved) || !isRecord(saved.draft)) return null;
  const raw = saved.draft;
  const draft: Draft = { ...INITIAL_DRAFT };
  const put = <K extends keyof Draft>(field: K, value: unknown) => {
    draft[field] = value as Draft[K];
  };
  for (const step of STEPS) {
    if (step.kind === 'intro') continue;
    const v = raw[step.field];
    const ok =
      step.kind === 'text' ? typeof v === 'string'
      : step.kind === 'number' ? typeof v === 'number' && v >= step.min && v <= step.max
      : step.kind === 'pillar' ? PILLARS.some((p) => p === v)
      : step.kind === 'choice' ? typeof v === 'string' && step.options.includes(v)
      : Array.isArray(v) && v.every((x) => typeof x === 'string' && step.options.includes(x));
    if (ok) put(step.field, step.kind === 'text' ? cut(String(v), step.field) : v);
    if (step.kind !== 'many') continue;
    const own = raw[step.other];
    if (typeof own === 'string') put(step.other, cut(own, step.other));
  }
  const steps = stepsFor(draft);
  const wanted = steps.findIndex((s) => s.id === saved.step);
  // Never land past a name that is still missing.
  const index = wanted > 1 && !draft.firstName.trim() ? 1 : Math.max(0, wanted);
  const skipped = Array.isArray(saved.skipped) ? steps.map((s) => s.id).filter((id) => (saved.skipped as unknown[]).includes(id)) : [];
  return { step: steps[index].id, skipped, draft };
}

export const loadInterview = (userId: string): SavedInterview | null => restore(readJson<unknown>(key(userId)));

export const saveInterview = (userId: string, saved: SavedInterview): void => writeJson(key(userId), saved);

export function clearInterview(userId: string): void {
  try {
    kvStore.delete(key(userId));
  } catch {
    // Storage unavailable: then nothing was saved either.
  }
}

/** Every account's draft on this device, for when the account is no longer known. */
export function clearAllInterviews(): void {
  try {
    for (const k of kvStore.keys()) if (k.startsWith(PREFIX)) kvStore.delete(k);
  } catch {
    // Storage unavailable: then nothing was saved either.
  }
}
