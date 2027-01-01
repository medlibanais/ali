import { LANGUAGES, localeTag } from '../../i18n/languages';
import { formatNumber, roundNumber } from '../formatNumber';

// The same function runs in worklets, where Intl is missing, so agreeing with
// Intl here means both threads write a number the same way.
describe('formatNumber', () => {
  const values = [0, 7, 42, 999, 1000, 1420, 12345, 999999, 1234567, -5, -999, -1420, 0.5, 2.5, -2.5, 4.35, 9.96, 1419.95];

  it.each(LANGUAGES)('writes whole numbers like Intl in %s', (language) => {
    for (const value of values) {
      expect(formatNumber(value, language)).toBe(
        new Intl.NumberFormat(localeTag(language), { maximumFractionDigits: 0 }).format(value),
      );
    }
  });

  it.each(LANGUAGES)('writes one decimal like Intl in %s', (language) => {
    for (const value of values) {
      expect(formatNumber(value, language, 'decimal1')).toBe(
        new Intl.NumberFormat(localeTag(language), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value),
      );
    }
  });

  it('uses the signs of each language', () => {
    expect(formatNumber(1420, 'en')).toBe('1,420');
    expect(formatNumber(1420, 'fr')).toBe('1\u202F420');
    expect(formatNumber(1420, 'ar')).toBe('1.420');
    expect(formatNumber(7, 'fr', 'decimal1')).toBe('7,0');
  });

  it('never shows a minus in front of 0', () => {
    expect(formatNumber(-0.3, 'en')).toBe('0');
    expect(formatNumber(-0.04, 'ar', 'decimal1')).toBe('0,0');
    expect(Object.is(roundNumber(-0.3), 0)).toBe(true);
  });
});
