// Bar chart maths: heights, which labels fit, and where the values go.
// Pure functions, no React, so jest can test every number the chart draws.

import { barLayout, niceMax } from './scale';

export interface BarPoint {
  /** Short axis label: "Fri", "Dec 26". */
  label: string;
  /** Full name for the tooltip and screen readers. Unique in one chart. */
  title: string;
  /** Null = no data. Zero is a real zero. */
  value: number | null;
  /** The running day or week; by default the last bar, where screen readers
   *  start in any case. */
  current?: boolean;
}

/** Share of its slot a bar fills: wide bars, narrow gaps. */
const FILL = 0.84;
const MAX_BAR = 48;
/** A real zero is a thin line. */
export const ZERO_LINE = 2;
/** The smallest real value still looks like more than a zero. */
export const MIN_BAR = 5;
/** Space between a value and what is below it. */
export const VALUE_GAP = 3;
/** Free space included in every label box, so neighbours never touch. */
const BOX_PAD = 4;

export function currentIndex(data: BarPoint[]): number {
  const marked = data.findIndex((d) => d.current);
  return marked >= 0 ? marked : data.length - 1;
}

/**
 * Mean of the finished bars, rounded. The current bar is left out because it
 * is still growing, and bars without data are left out because nobody knows
 * them; real zeros count. Null below two bars: one value is not an average.
 */
export function pastAverage(data: BarPoint[]): number | null {
  const now = currentIndex(data);
  const past = data.flatMap((d, i) => (i === now || d.value === null ? [] : [d.value]));
  return past.length < 2 ? null : Math.round(past.reduce((sum, v) => sum + v, 0) / past.length);
}

export interface PlacedBar {
  left: number;
  width: number;
  center: number;
  /** Visible height; 0 only without data. */
  height: number;
}

/** Bars in `width` x `plot` px, and the height of the reference line. */
export function placeBars(
  data: BarPoint[],
  width: number,
  plot: number,
  reference: number | null = null,
): { bars: PlacedBar[]; line: number | null } {
  const values = data.map((d) => d.value);
  // A round maximum: today's bar can grow without the others changing scale.
  const max = niceMax(Math.max(0, reference ?? 0, ...values.map((v) => v ?? 0)));
  const bars = barLayout(values, width, plot, max, FILL, MAX_BAR).map((b, i) => {
    const value = values[i];
    const height = value === null ? 0 : value > 0 ? Math.max(MIN_BAR, b.height) : ZERO_LINE;
    return { left: b.x, width: b.width, center: b.center, height };
  });
  return { bars, line: reference === null ? null : (Math.max(0, reference) / max) * plot };
}

const NARROW = /[\s.,'’1ijltfrI\u0621-\u0628\u062A\u062B\u0644\u0646\u0649\u064A]/;
/** Beh, teh and theh stretch out at the end of a word. */
const WIDE_END = /[\u0628\u062A\u062B]$/;

/** Width of a label box in px, estimated from the widths of Inter and Cairo. */
export function labelBox(text: string, fontSize: number): number {
  const em = Array.from(text).reduce((sum, ch) => sum + (NARROW.test(ch) ? 0.36 : 0.7), WIDE_END.test(text) ? 0.34 : 0);
  return Math.ceil(em * fontSize) + BOX_PAD;
}

/** Left edge of a box around `center` that stays inside the chart. */
function boxLeft(center: number, box: number, width: number): number {
  return Math.max(0, Math.min(width - box, center - box / 2));
}

/**
 * Left edge of each axis label, null for the ones left out. Names every bar,
 * or every second, third... one until no two touch. Counts from the current
 * bar, which is always named.
 */
export function placeLabels(
  centers: number[],
  boxes: number[],
  width: number,
  current: number,
): (number | null)[] {
  for (let every = 1; every < centers.length; every += 1) {
    const lefts = centers.map((c, i) => ((i - current) % every === 0 ? boxLeft(c, boxes[i], width) : null));
    let end = 0;
    const fits = lefts.every((left, i) => {
      if (left === null) return true;
      const free = left >= end;
      end = left + boxes[i];
      return free;
    });
    if (fits) return lefts;
  }
  return centers.map((c, i) => (i === current ? boxLeft(c, boxes[i], width) : null));
}

export interface PlacedValue {
  left: number;
  /** From the baseline up to the bottom of the text. */
  rise: number;
}

/**
 * Where the value of each bar goes, null for the ones not shown. All of them
 * when each fits in its slot, otherwise only the current one. A value stands
 * clear of every bar under it and of the reference line.
 */
export function placeValues(
  bars: PlacedBar[],
  boxes: (number | null)[],
  width: number,
  current: number,
  textHeight: number,
  line: number | null,
): (PlacedValue | null)[] {
  const slot = bars.length > 0 ? width / bars.length : 0;
  const all = boxes.every((box) => box === null || box <= slot);
  return bars.map((bar, i) => {
    const box = boxes[i];
    if (box === null || (!all && i !== current)) return null;
    const left = boxLeft(bar.center, box, width);
    const under = bars.filter((b) => b.left < left + box && b.left + b.width > left);
    const rise = Math.max(0, ...under.map((b) => b.height)) + VALUE_GAP;
    if (line === null || line <= rise - VALUE_GAP || line >= rise + textHeight) return { left, rise };
    return { left, rise: line + VALUE_GAP };
  });
}
