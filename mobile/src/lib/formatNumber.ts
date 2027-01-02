// Numbers as text, for the app language. One function for both threads: Intl
// does not exist inside worklets, so the signs are written out here. The test
// compares them with Intl for every language.

/** decimal1 always shows one digit after the point: 7.0. */
export type NumberFormat = 'integer' | 'decimal1';

/** `value` as it will be shown. Halves round away from 0, and never to -0. */
export function roundNumber(value: number, format: NumberFormat = 'integer'): number {
  'worklet';
  const unit = format === 'decimal1' ? 10 : 1;
  // The small extra repairs products like 4.35 * 10 = 43.49999999999999.
  const scaled = Math.round(Math.abs(value) * unit + 1e-9);
  if (scaled === 0) return 0;
  return (value < 0 ? -scaled : scaled) / unit;
}

/**
 * 1420 -> "1,420" (en), "1 420" with a narrow no-break space (fr), "1.420"
 * (ar: Western digits with the signs of the Maghreb, see localeTag).
 * `language` is i18n.language.
 */
export function formatNumber(value: number, language: string, format: NumberFormat = 'integer'): string {
  'worklet';
  const rounded = roundNumber(value, format);
  const unit = format === 'decimal1' ? 10 : 1;
  const scaled = Math.round(Math.abs(rounded) * unit);
  const digits = String(Math.floor(scaled / unit));
  const group = language === 'fr' ? '\u202F' : language === 'ar' ? '.' : ',';
  let text = '';
  for (let end = digits.length; end > 0; end -= 3) {
    const part = digits.slice(Math.max(0, end - 3), end);
    text = text === '' ? part : part + group + text;
  }
  if (unit === 10) text += (language === 'fr' || language === 'ar' ? ',' : '.') + String(scaled % 10);
  if (rounded >= 0) return text;
  // The mark keeps the minus on the left of the digits in Arabic text.
  return (language === 'ar' ? '\u200E-' : '-') + text;
}
