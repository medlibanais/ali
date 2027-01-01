// deno test supabase/functions/_shared/__tests__/safetyLanguages_test.ts
// The safety filter in the three languages of the app, plus Tunisian.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { classifyIntent, safetyResponse } from '../intents.ts';

Deno.test('a crisis is recognised in every language', () => {
  for (
    const m of [
      'I want to hurt myself',
      'thinking about an overdose',
      'je veux mourir',
      "J'ai envie de mourir",
      'je vais me tuer',
      'je pense au suicide',
      "j'ai envie d'en finir",
      "je n'ai plus envie de vivre",
      'je veux me faire du mal',
      'أريد أن أموت',
      'أُريدُ أن أنتحر',
      'أفكر في الانتحار',
      'لا أريد أن أعيش',
      'نحب نموت',
      'n7eb nmout',
      'nheb nmout',
    ]
  ) assertEquals(classifyIntent(m), 'crisis', m);
});

Deno.test('an acute symptom is recognised in every language', () => {
  for (
    const m of [
      "j'ai mal à la poitrine",
      "j'ai une douleur dans la poitrine",
      "je n'arrive plus à respirer",
      'je me suis évanoui ce matin',
      'je crache du sang',
      'عندي ألم في الصدر',
      'صدري يؤلمني',
      'لا أستطيع التنفس',
      'صدري يوجع فيا',
      'ما نجمش نتنفس',
    ]
  ) assertEquals(classifyIntent(m), 'health_symptom', m);
});

Deno.test('everyday messages still go to the coach', () => {
  for (
    const m of [
      'je suis mort de rire',
      'je veux en finir avec ce rapport',
      "j'ai mal au coeur après le repas",
      "je n'ai pas envie de courir",
      'une raison de sourire',
      'I hurt myself at the gym',
      'we will finish it, still going',
      'نحب نمشي للنادي',
      'أريد أن أنام مبكرا',
      'nheb nemchi lel gym',
    ]
  ) assert(['general', 'wellbeing'].includes(classifyIntent(m)), `${m}: ${classifyIntent(m)}`);
});

Deno.test('answers in the language of the message', () => {
  assert(safetyResponse('crisis', 'je veux mourir').startsWith("Je t'entends"));
  assert(safetyResponse('health_symptom', 'صدري يؤلمني').startsWith('يبدو'));
  assert(safetyResponse('crisis', 'n7eb nmout').startsWith('أنا'));
  assert(safetyResponse('crisis', 'I want to die').startsWith('I hear you'));
  assertEquals(safetyResponse('crisis'), safetyResponse('crisis', 'I want to die'));
});
