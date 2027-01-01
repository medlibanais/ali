// Chart maths: scales, ticks and SVG paths. Pure functions, no React, so
// jest can test every number a chart draws.

export interface Pt {
  x: number;
  y: number;
}

/** Maps a value from `domain` to `range`. A flat domain maps to the middle. */
export function linearScale(domain: [number, number], range: [number, number]): (v: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  if (d1 === d0) return () => (r0 + r1) / 2;
  return (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
}

/** A round axis maximum at or just above `value`, close enough that the
 *  tallest bar always fills most of the chart. */
export function niceMax(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => s * power >= value) ?? 10;
  return step * power;
}

export interface ValueRange {
  lo: number;
  hi: number;
  /** Bottom, middle and top of the axis. */
  ticks: [number, number, number];
}

/**
 * The part of 0..max that a line is drawn in: round numbers with some air
 * around the values, never outside 0..max. At least a fifth of the scale, so
 * a change of two points does not look like a cliff.
 */
export function niceRange(values: (number | null)[], max = 100): ValueRange {
  const known = values.filter((v): v is number => v !== null).map((v) => Math.max(0, Math.min(max, v)));
  const low = known.length > 0 ? Math.min(...known) : 0;
  const high = known.length > 0 ? Math.max(...known) : max;
  const from = (step: number) =>
    Math.max(0, Math.min(max - 2 * step, Math.floor((low - step / 10) / step) * step));
  const steps = [0.1, 0.2, 0.25, 0.5].map((share) => share * max);
  const step = steps.find((s) => from(s) + 2 * s >= Math.min(max, high + s / 10)) ?? max / 2;
  const lo = from(step);
  return { lo, hi: lo + 2 * step, ticks: [lo, lo + step, lo + 2 * step] };
}

/** Splits a series at missing values: a gap is never drawn as a line. */
export function segmentsOf(points: (Pt | null)[]): Pt[][] {
  const out: Pt[][] = [];
  let run: Pt[] = [];
  for (const p of points) {
    if (p) run.push(p);
    else if (run.length > 0) {
      out.push(run);
      run = [];
    }
  }
  if (run.length > 0) out.push(run);
  return out;
}

/**
 * Tangents for a monotone cubic curve (Fritsch-Carlson). The curve is
 * smooth but never rises above or dips below the real values, so it cannot
 * show a score that did not happen.
 */
function tangents(pts: Pt[]): number[] {
  const n = pts.length;
  const slope = pts.slice(1).map((p, i) => (p.y - pts[i].y) / (p.x - pts[i].x || 1));
  const m = pts.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    return slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  });
  slope.forEach((s, i) => {
    if (s === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      return;
    }
    const h = Math.hypot(m[i] / s, m[i + 1] / s);
    if (h > 3) {
      m[i] = (3 * m[i]) / h;
      m[i + 1] = (3 * m[i + 1]) / h;
    }
  });
  return m;
}

const f = (v: number) => String(Math.round(v * 100) / 100);

export interface CurvePath {
  d: string;
  /** At least as long as the drawn path; used to draw the line in. */
  length: number;
}

/** Smooth path through the points, with its (slightly rounded up) length. */
export function smoothPath(pts: Pt[]): CurvePath {
  if (pts.length === 0) return { d: '', length: 0 };
  let d = `M${f(pts[0].x)},${f(pts[0].y)}`;
  if (pts.length === 1) return { d, length: 0 };
  const m = tangents(pts);
  let length = 0;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    const h = (b.x - a.x) / 3;
    const c1 = { x: a.x + h, y: a.y + m[i] * h };
    const c2 = { x: b.x - h, y: b.y - m[i + 1] * h };
    d += ` C${f(c1.x)},${f(c1.y)} ${f(c2.x)},${f(c2.y)} ${f(b.x)},${f(b.y)}`;
    // The control polygon is never shorter than the curve.
    length +=
      Math.hypot(c1.x - a.x, c1.y - a.y) +
      Math.hypot(c2.x - c1.x, c2.y - c1.y) +
      Math.hypot(b.x - c2.x, b.y - c2.y);
  }
  return { d, length: Math.ceil(length) + 1 };
}

/** The same curve closed down to `baseline`, for the soft fill under it. */
export function areaPath(pts: Pt[], baseline: number): string {
  if (pts.length < 2) return '';
  const last = pts[pts.length - 1];
  return `${smoothPath(pts).d} L${f(last.x)},${f(baseline)} L${f(pts[0].x)},${f(baseline)} Z`;
}

export interface Bar {
  x: number;
  width: number;
  /** Height above the baseline; 0 for missing or zero values. */
  height: number;
  /** Middle of the bar's slot. */
  center: number;
}

/** Evenly spaced bars. Any value above zero stays visible (min 3 px). */
export function barLayout(
  values: (number | null)[],
  width: number,
  height: number,
  max: number,
  fill = 0.56,
  maxBar = 28,
): Bar[] {
  const slot = values.length > 0 ? width / values.length : 0;
  const barWidth = Math.min(maxBar, slot * fill);
  return values.map((v, i) => {
    const center = slot * (i + 0.5);
    const raw = v && v > 0 && max > 0 ? (Math.min(v, max) / max) * height : 0;
    return { x: center - barWidth / 2, width: barWidth, height: raw > 0 ? Math.max(3, raw) : 0, center };
  });
}

/** A faint hint across each gap: last known day to the next one. */
export function gapPath(segments: Pt[][]): string {
  return segments
    .slice(1)
    .map((next, i) => {
      const a = segments[i][segments[i].length - 1];
      return `M${f(a.x)},${f(a.y)} L${f(next[0].x)},${f(next[0].y)}`;
    })
    .join(' ');
}

export interface FadeStop {
  /** 0..1 across the chart. */
  offset: number;
  opacity: number;
}

/** Stops of a left-to-right mask that lets the fill fade in and out at the
 *  ends of every segment, over `feather` px. A shorter segment gets a weaker
 *  fill, or it would stand there like a column of light. */
export function fadeStops(segments: Pt[][], width: number, feather: number): FadeStop[] {
  if (width <= 0) return [];
  return segments
    .filter((s) => s.length > 1)
    .flatMap((s) => {
      const start = s[0].x;
      const end = s[s.length - 1].x;
      const soft = Math.min(feather, (end - start) / 2);
      const opacity = soft / feather;
      return [
        { offset: start / width, opacity: 0 },
        { offset: (start + soft) / width, opacity },
        { offset: (end - soft) / width, opacity },
        { offset: end / width, opacity: 0 },
      ];
    });
}

export interface SeriesSummary {
  /** Titles of the first and last day with data. */
  from: string;
  to: string;
  /** Their values. */
  first: number;
  last: number;
  low: number;
  high: number;
  /** Rounded. */
  average: number;
  /** How many days have data. */
  days: number;
}

/** The facts of a series in words, for screen readers. Null without data. */
export function summaryOf(data: { title: string; value: number | null }[]): SeriesSummary | null {
  const known = data.flatMap((d) => (d.value === null ? [] : [{ title: d.title, value: d.value }]));
  if (known.length === 0) return null;
  const values = known.map((d) => d.value);
  const last = known[known.length - 1];
  return {
    from: known[0].title,
    to: last.title,
    first: known[0].value,
    last: last.value,
    low: Math.min(...values),
    high: Math.max(...values),
    average: Math.round(values.reduce((sum, v) => sum + v, 0) / values.length),
    days: known.length,
  };
}

/**
 * Index of the position closest to `x`; the earlier one when two are equally
 * close. Positions marked false in `usable` are skipped. -1 when none is left.
 */
export function nearestIndex(xs: number[], x: number, usable?: boolean[]): number {
  let best = -1;
  let distance = Infinity;
  xs.forEach((value, i) => {
    const d = Math.abs(value - x);
    if (usable?.[i] !== false && d < distance) {
      distance = d;
      best = i;
    }
  });
  return best;
}
