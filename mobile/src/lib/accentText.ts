// Headlines mark their key phrase inside the translation itself, as
// <a>...</a>, so every language highlights the right words in its own order.

export interface AccentSpan {
  text: string;
  accent: boolean;
}

export function parseAccent(source: string): AccentSpan[] {
  return source
    .split(/(<a>.*?<\/a>)/gs)
    .filter((part) => part.length > 0)
    .map((part) => {
      const inner = /^<a>(.*?)<\/a>$/s.exec(part);
      return inner ? { text: inner[1], accent: true } : { text: part.replace(/<\/?a>/g, ''), accent: false };
    })
    .filter((span) => span.text.length > 0);
}

/** The sentence without markers, for screen readers. */
export function plainText(source: string): string {
  return source.replace(/<\/?a>/g, '');
}

/**
 * The sentence word by word; a word has two spans when its full stop is not
 * highlighted. Each word keeps the space after it, so all spans joined are
 * exactly plainText(). Only a normal space ends a word: French puts a
 * no-break space before ":" and \s would split there.
 */
export function splitWords(source: string): AccentSpan[][] {
  const words: AccentSpan[][] = [];
  let open = false;
  for (const { text, accent } of parseAccent(source)) {
    for (const part of text.match(/ +|[^ ]+/g) ?? []) {
      const space = part[0] === ' ';
      if (!space && !open) words.push([]);
      // Spaces before the first word belong to it.
      if (words.length === 0) words.push([]);
      const word = words[words.length - 1];
      const last = word[word.length - 1];
      if (last && last.accent === accent) last.text += part;
      else word.push({ text: part, accent });
      open = !space;
    }
  }
  return words;
}
