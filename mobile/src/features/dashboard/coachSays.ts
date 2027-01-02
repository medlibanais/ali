// The Future Self's line under the headline of Today. The count comes from the
// live quests, so it is never out of date; the coach function adds one sentence
// a day about a pillar. Without that sentence (offline, demo, filtered, nothing
// open there any more) the app says its own.

import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { PILLARS, type Pillar } from '../../theme/tokens';

export type CoachSays =
  | { kind: 'line'; pillar: Pillar; line: string }
  | { kind: 'crisis' | 'health_symptom' }
  | { kind: 'none' };

const NONE: CoachSays = { kind: 'none' };

export function readCoachSays(data: unknown): CoachSays {
  if (typeof data !== 'object' || data === null) return NONE;
  const { kind, pillar, line } = data as Record<string, unknown>;
  if (kind === 'crisis' || kind === 'health_symptom') return { kind };
  const known = PILLARS.find((p) => p === pillar);
  return kind === 'line' && known && typeof line === 'string' && line.length > 0 ? { kind, pillar: known, line } : NONE;
}

/**
 * Asked once a day, and again after a message to the coach: what was said
 * there can call for care instead of a cheer. The server keeps the sentence,
 * so asking again costs no AI call.
 */
export function useCoachSays(userId: string | null, date: string, lang: string, enabled: boolean): CoachSays | undefined {
  const { data, isError } = useQuery({
    queryKey: ['coachLine', userId, date, lang],
    enabled: enabled && userId !== null,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const { data: body, error } = await supabase.functions.invoke('coach', { body: { daily_line: lang } });
      if (error) throw error;
      return readCoachSays(body);
    },
  });
  // A failed second question does not take back the first answer.
  return data ?? (isError ? NONE : undefined);
}

export type CountKey = 'dashboard.coach.none' | 'dashboard.coach.some' | 'dashboard.coach.all';
export type NextKey = 'dashboard.coach.noneNext' | 'dashboard.coach.someNext';
export type CareKey = 'dashboard.coach.crisis' | 'dashboard.coach.symptom';

export type CoachLine =
  | { care: CareKey }
  | { count: CountKey; done: number; total: number; line?: string; next?: NextKey; pillar?: Pillar };

/** What to say now; null when there is nothing to say. */
export function coachLine(input: {
  done: number;
  total: number;
  openPillars: readonly Pillar[];
  /** undefined while the coach is being asked. */
  says: CoachSays | undefined;
}): CoachLine | null {
  const { done, total, openPillars, says } = input;
  if (says?.kind === 'crisis') return { care: 'dashboard.coach.crisis' };
  if (says?.kind === 'health_symptom') return { care: 'dashboard.coach.symptom' };
  if (total === 0) return null;
  if (done >= total) return { count: 'dashboard.coach.all', done, total };
  const count = done === 0 ? 'dashboard.coach.none' : 'dashboard.coach.some';
  // Still asking: the second sentence waits, so it never changes while read.
  if (!says) return { count, done, total };
  if (says.kind === 'line' && openPillars.includes(says.pillar)) {
    return { count, done, total, line: says.line, pillar: says.pillar };
  }
  return { count, done, total, next: done === 0 ? 'dashboard.coach.noneNext' : 'dashboard.coach.someNext' };
}
