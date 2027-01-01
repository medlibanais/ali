// The Future Self's one sentence of the day, shown under Today's headline.
// Pure parts only; the coach function does the reading, claiming and calling.
//
// The line is kept all day, so it must stay true all day: no numbers (the app
// writes those itself, from live data) and no time of day.

import { classifyIntent } from './intents.ts';
import { type Pillar, PILLARS, postFilter } from './coachText.ts';
import { leaksSystemPrompt, wrapSystemPrompt } from './promptGuard.ts';
import type { ChatTurn } from './llm.ts';

export type LineLang = 'en' | 'fr' | 'ar';
export const LINE_MAX_CHARS = 90;

export function isLineLang(value: unknown): value is LineLang {
  return value === 'en' || value === 'fr' || value === 'ar';
}

/**
 * Somebody who told the coach in the last day about a crisis or an acute symptom gets
 * care under the headline, never a cheer about quests. A crisis goes first.
 */
export function careNeeded(recentMessages: string[]): 'crisis' | 'health_symptom' | null {
  const intents = recentMessages.map((m) => classifyIntent(m));
  if (intents.includes('crisis')) return 'crisis';
  return intents.includes('health_symptom') ? 'health_symptom' : null;
}

export interface LineQuest {
  pillar: Pillar;
  skipped: boolean;
  done: boolean;
}

/** The open pillar with the smallest share done; a tie goes to the focus. */
export function linePillar(quests: LineQuest[], focus: unknown): Pillar | null {
  const active = quests.filter((q) => !q.skipped);
  const share = (p: Pillar) => {
    const mine = active.filter((q) => q.pillar === p);
    return mine.filter((q) => q.done).length / mine.length;
  };
  const order = (p: Pillar) => (p === focus ? -1 : PILLARS.indexOf(p));
  const open = PILLARS.filter((p) => active.some((q) => q.pillar === p && !q.done));
  open.sort((a, b) => share(a) - share(b) || order(a) - order(b));
  return open[0] ?? null;
}

const LANGUAGE: Record<LineLang, string> = {
  en: 'English',
  fr: 'French. Say "on" or "nous", never a word that shows a gender',
  ar: 'Modern Standard Arabic. Say "we", never a word that shows a gender',
};

export function lineTurns(pillar: Pillar, lang: LineLang): ChatTurn[] {
  return [
    {
      role: 'system',
      content: wrapSystemPrompt(
        `You are the person's Future Self in the habit app GROW: warm, calm, on their side.
Write ONE sentence of at most 10 words that invites them to give ${pillar} a moment today.
- Language: ${LANGUAGE[lang]}.
- Speak as "we".
- Name the pillar (${pillar}) in that language.
- No numbers, no time of day, no question, no emoji, no quotation marks.
- No guilt, no pressure, no medical or religious advice. For spirituality, name no religion.
Answer with the sentence only. Example for family: Family would love a little of us today.`,
      ),
    },
    { role: 'user', content: 'The sentence for today, please.' },
  ];
}

/** The model's answer as one usable sentence, or null: then the app uses its own. */
export function cleanLine(text: string): string | null {
  if (leaksSystemPrompt(text)) return null;
  const line = postFilter(text);
  if (!line || line.length > LINE_MAX_CHARS) return null;
  // Digits of any script, and more than one sentence.
  if (/\p{N}/u.test(line) || /[.!?؟…]\s+\S/u.test(line)) return null;
  if (classifyIntent(line) !== 'general') return null;
  return /[.!?؟…]$/u.test(line) ? line : `${line}.`;
}
