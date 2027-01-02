// The type scale and the way Txt draws it in each language.

import React from 'react';
import { StyleSheet, Text, type TextStyle } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import Txt, { type TxtProps } from '../../components/Txt';
import i18n from '../../i18n';
import { appFonts, arabicFontFor } from '../fonts';
import { THEMES } from '../themes';
import { applyThemeColors, fonts } from '../tokens';
import { ARABIC_LINE, frenchSpaces, TYPE, type TxtVariant } from '../type';

jest.mock('../useTheme', () => ({ useTheme: () => undefined }));

const VARIANTS = Object.keys(TYPE) as TxtVariant[];

// Measured in the bundled font files, as a share of the font size.
const INTER_E_ACUTE = 0.964 + 0.2415;
const INTER_DIGIT = 0.737 + 0.2415;
const CAIRO_ALEF_HAMZA = 0.996 + 0.571;

function draw(props: Omit<TxtProps, 'children'>, children: React.ReactNode) {
  let tree: TestRenderer.ReactTestRenderer | null = null;
  act(() => {
    tree = TestRenderer.create(React.createElement(Txt, { ...props, children }));
  });
  const renderer = tree as unknown as TestRenderer.ReactTestRenderer;
  const { style, maxFontSizeMultiplier, children: content } = renderer.root.findByType(Text).props;
  const result = {
    style: StyleSheet.flatten(style) as TextStyle,
    maxFontSizeMultiplier: maxFontSizeMultiplier as number,
    content: content as React.ReactNode,
  };
  act(() => renderer.unmount());
  return result;
}

const speak = (language: string) =>
  act(async () => {
    await i18n.changeLanguage(language);
  });

afterEach(async () => {
  applyThemeColors(THEMES.dusk.colors);
  await speak('en');
});

describe('type scale', () => {
  it.each(VARIANTS)('%s has room for its letters', (variant) => {
    const { size, line, tabular } = TYPE[variant];
    expect(line / size).toBeGreaterThanOrEqual(1.1);
    expect(line / size).toBeGreaterThanOrEqual(tabular ? INTER_DIGIT : INTER_E_ACUTE);
  });

  it.each(VARIANTS)('%s uses bundled fonts, in Latin and in Arabic', (variant) => {
    const { font, zineFont, size } = TYPE[variant];
    for (const token of [font, zineFont ?? font]) {
      expect(appFonts).toHaveProperty(fonts[token]);
      expect(appFonts).toHaveProperty(arabicFontFor(fonts[token], size));
    }
  });

  it('lets running text grow more than large text', () => {
    expect(Math.min(...VARIANTS.map((v) => TYPE[v].maxScale))).toBeGreaterThanOrEqual(1.3);
    expect(TYPE.body.maxScale).toBeGreaterThan(TYPE.headline.maxScale);
  });
});

describe('Txt', () => {
  it('draws the headline in medium weight and caps its growth', () => {
    const { style, maxFontSizeMultiplier } = draw({ variant: 'headline' }, 'Health leads.');
    expect(style).toMatchObject({ fontFamily: 'Inter_500Medium', fontSize: 30, lineHeight: 37 });
    expect(maxFontSizeMultiplier).toBe(1.3);
  });

  it('lets a caller set another cap', () => {
    expect(draw({ maxFontSizeMultiplier: 1.1 }, 'Mon').maxFontSizeMultiplier).toBe(1.1);
  });

  it.each(Object.values(THEMES))('$id titles are not condensed capitals', ({ colors }) => {
    applyThemeColors(colors);
    for (const variant of ['display', 'title', 'headline'] as const) {
      const { style } = draw({ variant }, 'Insights');
      expect(style.fontFamily).toMatch(/^Inter_/);
      expect(style.textTransform).toBeUndefined();
    }
  });

  it('keeps meta readable on Dusk glass over the brightest sky', () => {
    const over = (top: number[], alpha: number, under: number[]) =>
      top.map((c, i) => alpha * c + (1 - alpha) * under[i]);
    const rgba = (css: string) => (css.match(/[\d.]+/g) ?? []).map(Number);
    const light = (rgb: number[]) => {
      const [r, g, b] = rgb.map((c) =>
        c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const fill = rgba(THEMES.dusk.colors.glass?.fill ?? '');
    const card = over(fill.slice(0, 3), fill[3], [201, 143, 94]);
    const ink = rgba(String(draw({ variant: 'meta' }, 'Streak').style.color));
    const text = over(ink.slice(0, 3), ink[3], card);
    expect((light(text) + 0.05) / (light(card) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Arabic', () => {
  beforeEach(() => speak('ar'));

  it('leaves room for the hamza', () => {
    expect(ARABIC_LINE).toBeGreaterThanOrEqual(CAIRO_ALEF_HAMZA);
  });

  it.each(VARIANTS)('%s draws words in Cairo, with taller lines and no tracking', (variant) => {
    const { style } = draw({ variant }, 'أنت تتقدم');
    expect(style.fontFamily).toMatch(/^Cairo_/);
    expect(style.letterSpacing).toBe(0);
    expect(Number(style.lineHeight) / Number(style.fontSize)).toBeGreaterThanOrEqual(ARABIC_LINE);
  });

  it('also makes room when the caller sets the size', () => {
    const { style } = draw({ style: { fontSize: 24, lineHeight: 30 } }, 'أهلا');
    expect(style.lineHeight).toBe(39);
  });

  it('keeps big numbers thin', () => {
    expect(draw({ variant: 'stat' }, '1.420').style.fontFamily).toBe('Inter_300Light');
    expect(draw({ variant: 'heading' }, '1.420').style.fontFamily).toBe('Cairo_600SemiBold');
  });
});

describe('French spaces', () => {
  it('ties the sign to its word and leaves the rest alone', () => {
    expect(frenchSpaces('Qui deviens-tu ?')).toBe('Qui deviens-tu\u00A0?');
    expect(frenchSpaces('« Lire » : 50 %')).toBe('«\u00A0Lire\u00A0»\u00A0: 50\u00A0%');
    expect(frenchSpaces('Départ à 10:30, https://grow.app')).toBe('Départ à 10:30, https://grow.app');
  });

  it('is applied by Txt in French only, also between parts of a sentence', async () => {
    expect(draw({}, 'Score : 55').content).toBe('Score : 55');
    await speak('fr');
    expect(draw({}, 'Score : 55').content).toBe('Score\u00A0: 55');
    expect(draw({}, ['Score', ' : ', 55]).content).toEqual(['Score', '\u00A0: ', 55]);
  });
});
