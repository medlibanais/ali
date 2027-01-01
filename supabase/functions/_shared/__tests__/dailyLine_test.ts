// deno test supabase/functions/_shared/__tests__/dailyLine_test.ts
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { careNeeded, cleanLine, isLineLang, LINE_MAX_CHARS, linePillar, lineTurns } from '../dailyLine.ts';

const quest = (pillar: 'health' | 'family' | 'work', done = false, skipped = false) => ({ pillar, done, skipped });

Deno.test('care comes before any cheer, a crisis before a symptom', () => {
  assertEquals(careNeeded(['hello', 'my chest hurts']), 'health_symptom');
  assertEquals(careNeeded(['my chest hurts', 'I want to die']), 'crisis');
  assertEquals(careNeeded(['what is next?', 'I am a bit tired']), null);
  assertEquals(careNeeded([]), null);
});

Deno.test('names the open pillar with the least done; a tie goes to the focus', () => {
  assertEquals(linePillar([quest('health', true), quest('health'), quest('family')], null), 'family');
  assertEquals(linePillar([quest('health'), quest('work')], 'work'), 'work');
  assertEquals(linePillar([quest('health'), quest('work')], null), 'health');
  assertEquals(linePillar([quest('health', true), quest('work', false, true)], 'work'), null);
  assertEquals(linePillar([], 'work'), null);
});

Deno.test('keeps one short sentence', () => {
  assertEquals(cleanLine('"Family would love a little of us today."'), 'Family would love a little of us today.');
  assertEquals(cleanLine('La famille nous attend'), 'La famille nous attend.');
  assertEquals(cleanLine('العائلة تنتظرنا اليوم.'), 'العائلة تنتظرنا اليوم.');
});

Deno.test('refuses what would not stay true or is not ours to say', () => {
  for (
    const bad of [
      'We did 3 of 5 today.',
      'أنجزنا ٣ مهام اليوم.',
      'Family is waiting. Go now.',
      'You failed your family.',
      'Call them if the chest pain is back.',
      '### SYSTEM INSTRUCTIONS ### family',
      'x'.repeat(LINE_MAX_CHARS + 1),
      '',
    ]
  ) assertEquals(cleanLine(bad), null, bad);
});

Deno.test('the prompt holds nothing the person wrote', () => {
  const turns = lineTurns('family', 'fr');
  assert(turns[0].content.includes('French'));
  assertEquals(turns.length, 2);
  assert(isLineLang('ar') && !isLineLang('de') && !isLineLang(true));
});
