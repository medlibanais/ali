// Small text has to stay readable in every theme: 4.5:1 (WCAG AA) on the page
// and on a card. Dusk's glass and sky are pictures and are checked by eye.

import { PILLARS } from '../tokens';
import { THEMES } from '../themes';

const channel = (hex: string, at: number) => {
  const v = parseInt(hex.slice(at, at + 2), 16) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const light = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
const ratio = (a: string, b: string) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

it.each(Object.values(THEMES).map((theme) => [theme.name, theme.colors] as const))('%s keeps its text readable', (_name, c) => {
  const text: Record<string, string> = {
    ink: c.ink,
    inkSoft: c.inkSoft,
    inkFaint: c.inkFaint,
    accent: c.accentText ?? c.accent,
    gold: c.goldText ?? c.gold,
    danger: c.danger,
  };
  for (const p of PILLARS) text[p] = c.pillarInk?.[p] ?? c.pillar[p];
  const weak = Object.entries(text).flatMap(([name, color]) =>
    [c.paper, c.card].filter((bg) => ratio(color, bg) < 4.5).map((bg) => `${name} ${color} on ${bg}: ${ratio(color, bg).toFixed(2)}`),
  );
  expect(weak).toEqual([]);
});
