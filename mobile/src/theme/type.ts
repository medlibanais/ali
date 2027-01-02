// The type scale of GROW: the only place that sets a text size. `Txt` draws
// it, so a screen picks a variant and never a number.
//
// Sizes: 11, 13, 15, 19, 28, 30, 34, 46.
// Line heights keep the accent of a French capital whole: Android keeps the
// descent of a line and cuts the top, and Inter needs 1.21 times the size for
// "É". The two number steps may be tighter because digits are shorter.

// Types only: tokens.ts re-exports this file, a runtime import would loop.
import type { fonts } from './tokens';

export type FontToken = keyof typeof fonts;

export type TxtVariant =
  | 'display'
  | 'title'
  | 'headline'
  | 'stat'
  | 'statSmall'
  | 'meta'
  | 'heading'
  | 'body'
  | 'bodySemi'
  | 'label'
  | 'caption';

export interface TypeStep {
  size: number;
  line: number;
  tracking: number;
  /** Font of the 'soft' themes (Dusk). */
  font: FontToken;
  /** Font of the 'zine' themes (Neon and the others). Unset: same as `font`. */
  zineFont?: FontToken;
  /** Largest growth from the phone's font size setting. */
  maxScale: number;
  upper?: boolean;
  /** Digits of equal width, so a counting number stays still. */
  tabular?: boolean;
}

// `caption` is the token of Inter Medium. Big text stops growing at 1.3, or a
// 360 dp screen holds one word per line; running text follows the setting up
// to 2, the Android maximum.
export const TYPE: Readonly<Record<TxtVariant, TypeStep>> = {
  /** Sign-in and splash title, the letter in an avatar, the streak gauge. */
  display: { size: 34, line: 41, tracking: -0.8, font: 'caption', zineFont: 'heavy', maxScale: 1.3 },
  /** Title of a screen or a sheet. One per screen. */
  title: { size: 28, line: 34, tracking: -0.6, font: 'caption', zineFont: 'heavy', maxScale: 1.3 },
  /** The insight sentence on Today and Insights, the interview question. */
  headline: { size: 30, line: 37, tracking: -0.75, font: 'caption', zineFont: 'bodySemi', maxScale: 1.3 },
  /** The big thin number of a full-width card. */
  stat: { size: 46, line: 52, tracking: -1.2, font: 'light', maxScale: 1.3, tabular: true },
  /** The same number on a half-width card: "1,420" still fits at 360 dp. */
  statSmall: { size: 34, line: 40, tracking: -0.8, font: 'light', maxScale: 1.3, tabular: true },
  /** Section and card headings. */
  heading: { size: 19, line: 25, tracking: -0.2, font: 'bodySemi', zineFont: 'bold', maxScale: 1.5 },
  /** Running text. */
  body: { size: 15, line: 22, tracking: 0, font: 'body', maxScale: 2 },
  /** Running text that leads a row: quest names, buttons. */
  bodySemi: { size: 15, line: 22, tracking: 0, font: 'bodySemi', maxScale: 2 },
  /** Helper text, units, second lines. */
  caption: { size: 13, line: 18, tracking: 0, font: 'caption', maxScale: 1.6 },
  /** Uppercase names of form fields, chips and tags. */
  label: { size: 11, line: 15, tracking: 0.8, font: 'bodySemi', zineFont: 'mono', maxScale: 1.5, upper: true },
  /** Quiet uppercase line: card titles, dates. */
  meta: { size: 11, line: 15, tracking: 0.88, font: 'caption', maxScale: 1.5, upper: true },
};

/**
 * Smallest line height for Cairo, times the size. Its descent is 0.57 and an
 * alef with hamza rises to 1.0, so a tighter first line loses the hamza.
 */
export const ARABIC_LINE = 1.6;

/** Opacity of `meta` on dark themes. */
export const META_ALPHA = 0.55;
/** The same over a sunset: 0.55 falls to 4.1:1 on glass where the sky is
 *  brightest, this keeps 4.6:1. */
export const META_ALPHA_HORIZON = 0.62;

const NBSP = '\u00A0';

/**
 * French puts a space before ? ! : ; » % and after «. Makes it a no-break
 * space, so the sign never starts a line alone.
 */
export function frenchSpaces(text: string): string {
  return text.replace(/ (?=[?!:;»%])/g, NBSP).replace(/« /g, `«${NBSP}`);
}
