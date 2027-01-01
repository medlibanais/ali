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
