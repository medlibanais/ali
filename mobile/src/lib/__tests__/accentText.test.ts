import { parseAccent, plainText, splitWords } from '../accentText';

const NBSP = '\u00A0';
/** Words as text, with [..] around what is highlighted. */
const show = (source: string) =>
  splitWords(source).map((word) => word.map((s) => (s.accent ? `[${s.text}]` : s.text)).join(''));

describe('splitWords', () => {
  it('keeps the space after each word', () => {
    expect(show('One <a>two three.</a> Four')).toEqual(['One ', '[two ]', '[three.] ', 'Four']);
  });
  it('keeps a full stop with its word when only the word is highlighted', () => {
    expect(show('Led by <a>Health</a>. Go')).toEqual(['Led ', 'by ', '[Health]. ', 'Go']);
  });
  it('does not split at a French no-break space', () => {
    expect(show(`En tête${NBSP}: <a>la santé</a>.`)).toEqual(['En ', `tête${NBSP}: `, '[la ]', '[santé].']);
  });
  it('splits Arabic at spaces only', () => {
    expect(show('<a>الصحة في الصدارة.</a> 3 من 5')).toEqual(['[الصحة ]', '[في ]', '[الصدارة.] ', '3 ', 'من ', '5']);
  });
  it('loses nothing: the words joined are the sentence', () => {
    for (const source of ['', ' ', 'One', ' <a> a</a>b  c ', 'One <a>two', '<a>One</a><a>Two</a> x']) {
      const spans = splitWords(source).flat();
      expect(spans.map((s) => s.text).join('')).toBe(plainText(source));
      const accented = (list: typeof spans) => list.filter((s) => s.accent).map((s) => s.text).join('');
      expect(accented(spans)).toBe(accented(parseAccent(source)));
    }
  });
});
