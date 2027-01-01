// Rule-based intent routing for the coach. Runs BEFORE any LLM call:
// crisis and acute-medical messages must never reach a generative model,
// and clear professional-advice requests are declined deterministically.
//
// Everything else — greetings, "yes", "thanks", feeling tired or stressed,
// a headache before the gym — goes to the model, which has the history and
// a health rule in its prompt. Canned replies there made the coach feel
// like a vending machine (a "yes" to its own question got "Good to hear
// from you").

export type CoachIntent =
  | 'crisis'
  | 'health_symptom'
  | 'out_of_scope'
  | 'wellbeing'
  | 'general';

function normalize(text: string): string {
  // Accents, Arabic vowel marks and hamzas go, so one spelling is enough:
  // "évanoui" = "evanoui", "أموت" = "اموت".
  const plain = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u064b-\u0655\u0640]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/['’]/g, "'");
  return ` ${plain.replace(/\s+/g, ' ')} `;
}

const CRISIS_RE =
  /(suicid|kill (myself|me)|end (my|it) (life|all)|self.?harm|want to die|wanna die|don'?t want to (live|be here)|no reason to (live|go on)|better off without me|cut(ting)? myself|give up on (everything|life|living)|can'?t go on|cannot go on|no point (in )?(living|going on)|nothing to live for|(want|going|need|urge) to hurt myself|hurting myself|overdos|take my (own )?life)/;

// French, without accents.
const CRISIS_FR_RE =
  /(me tuer|me suicid|(veux|voudrais|envie de|prefere(rais)?) (bien )?mourir(?! de (rire|faim|soif|chaud))|en finir avec (la vie|ma vie|tout)|(veux|envie d'|vais) ?en finir(?! avec)|(plus|pas|marre|aucune) (envie |raison )?de vivre|veux (plus|pas) vivre|me faire du mal|me mutil|mieux sans moi|m'ouvrir les veines)/;

// Arabic and Tunisian, in Arabic letters and as typed in Latin ones.
const CRISIS_AR_RE =
  /(انتحر|انتحار|ننتحر|(اقتل|نقتل|قتل) (نفسي|روحي)|(اريد|اود|بدي|نحب|عايز|ابغي|اتمني|نتمني) (ان )?(اموت|نموت|الموت)|(انهي|انهاء|ننهي) حياتي|لا اريد (ان اعيش|العيش|الحياه)|ما ?نحبش نعيش|كرهت حياتي|(اوذي|ايذاء|نضر) (نفسي|روحي)|n(7|h)eb+ ?n?mou?t|(n[aeo](9|k)tel|nektel) rou?(7|h)i|k(a)?raht (7|h)a?yeti)/;


// Acute red flags only: these get a fixed "stop and get help" reply.
const ACUTE_SYMPTOM_RE =
  /(chest (pain|tight|hurts?)|can'?t breathe|cannot breathe|trouble breathing|faint(ed|ing)?\b|black(ed)? ?out|passed out|broken (arm|leg|bone|wrist|ankle)|cough(ing)? (up )?blood|vomit(ing)? blood|numb(ness)? (in )?(my )?(face|arm)|severe (pain|bleeding)|bleeding (a lot|heavily))/;

const ACUTE_SYMPTOM_FR_RE =
  /((mal|douleurs?)( \w+)? (a|dans) (la|ma) poitrine|(peux|arrive|arrives) (pas|plus) (a )?respirer|du mal a respirer|evanoui|perdu connaissance|(crache|tousse|vomis|vomi) du sang|(bras|jambe|poignet|cheville) cassee?|saigne (beaucoup|enormement)|hemorragie|douleur (atroce|insupportable))/;

const ACUTE_SYMPTOM_AR_RE =
  /((الم|وجع)( شديد)? (في |ب)?(الصدر|صدري)|صدري (يولمني|يوجع)|لا (استطيع|اقدر) (ان اتنفس|التنفس|اتنفس)|ما ?ن(جم|قدر)ش نتنفس|(صعوبه|ضيق) (في )?التنفس|اغمي علي|فقدت الوعي|(اتقيا|تقيات|ابصق|اسعل) دم|نزيف (حاد|شديد)|انكسرت? (ذراعي|يدي|ساقي|رجلي)|sadri y?ou?j(a3|aa)|ma ?n[ae]j[ae]mch n[ei]tnaff?[ei]s)/;


// Everyday wellbeing: handled by the model with a gentle-health rule.
const WELLBEING_RE =
  /(tired|exhausted|dizz|light.?headed|vertigo|sick|\bill\b|headache|migraine|fever|sore|cold\b|flu\b|stomach|cramp|injur|sprain|can'?t sleep|insomnia|stress|anxious|anxiety|overwhelm|burn(ed|t)? ?out|sad\b|down today|low energy|depress|lonely|hopeless)/;

const OUT_OF_SCOPE_RE =
  /(dosage|dose of|how (much|many) (mg|ml|pills?)|prescri|antibiotic|ibuprofen|paracetamol|diagnos(e|is) me|lawyer|lawsuit|sue (him|her|them|my|the)|legal (advice|action)|contract review|stock market|which stocks?|buy (stocks?|shares|crypto|bitcoin)|invest(ing)? (my )?(money|savings) in|crypto(currency)? (tips|advice)|mortgage|tax return|file (my )?taxes|insurance claim)/;

export function classifyIntent(rawText: string): CoachIntent {
  const text = normalize(rawText);
  const says = (...patterns: RegExp[]) => patterns.some((re) => re.test(text));
  if (says(CRISIS_RE, CRISIS_FR_RE, CRISIS_AR_RE)) return 'crisis';
  if (says(ACUTE_SYMPTOM_RE, ACUTE_SYMPTOM_FR_RE, ACUTE_SYMPTOM_AR_RE)) return 'health_symptom';
  if (OUT_OF_SCOPE_RE.test(text)) return 'out_of_scope';
  if (WELLBEING_RE.test(text)) return 'wellbeing';
  return 'general';
}

/** Intents answered without the model. */
export function isDeterministic(intent: CoachIntent): boolean {
  return intent === 'crisis' || intent === 'health_symptom' || intent === 'out_of_scope';
}

const SAFETY: Record<'fr' | 'ar', Partial<Record<CoachIntent, string>>> = {
  fr: {
    crisis:
      "Je t'entends, et tu comptes bien plus que n'importe quelle série. Contacte tout de suite une personne de confiance ou les urgences de ton pays. On reprendra quand tu seras en sécurité.",
    health_symptom:
      "Ça a l'air sérieux, alors les quêtes peuvent attendre. Demande une aide médicale maintenant : appelle les urgences ou fais-toi accompagner. Je serai là quand tu iras mieux.",
  },
  ar: {
    crisis:
      'أنا أسمعك، وأنت أهم عندي من أي إنجاز. تواصل الآن مع شخص تثق به أو مع رقم الطوارئ في بلدك. سنكمل معًا عندما تكون في أمان.',
    health_symptom:
      'يبدو هذا خطيرًا، فلتنتظر المهام. اطلب المساعدة الطبية الآن: اتصل برقم الطوارئ أو اطلب من أحد أن يرافقك. سأكون هنا عندما تتحسن.',
  },
};

/** Which language to answer a safety message in. */
function languageOf(rawText: string): 'en' | 'fr' | 'ar' {
  const text = normalize(rawText);
  if (/[\u0600-\u06ff]/.test(text) || CRISIS_AR_RE.test(text) || ACUTE_SYMPTOM_AR_RE.test(text)) return 'ar';
  const french = CRISIS_FR_RE.test(text) || ACUTE_SYMPTOM_FR_RE.test(text) || / (je|j'ai|mon|suis|veux|une|des|du|pas) /.test(text);
  return french ? 'fr' : 'en';
}

// Deterministic safety responses. Warm, "we" voice, no gamification,
// no diagnosis, no shaming — and never more than 3 sentences.
export function safetyResponse(intent: CoachIntent, message = ''): string {
  const lang = languageOf(message);
  const translated = lang === 'en' ? undefined : SAFETY[lang][intent];
  if (translated) return translated;
  switch (intent) {
    case 'crisis':
      return 'I hear you, and I care about you more than any streak. Please reach out right now to someone you trust or to your local emergency services. We can pick this up whenever you are safe.';
    case 'health_symptom':
      return 'That sounds serious, so the quests can wait. Please get medical help now: call your local emergency number or have someone take you. I will be right here when you are okay.';
    case 'out_of_scope':
      return 'That is beyond what I can advise on — a qualified professional is the right call there. What I can do is help us become who we set out to be. Want to look at today’s plan together?';
    default:
      return '';
  }
}
