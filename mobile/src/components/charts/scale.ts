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

/** Index of the position closest to `x`. -1 for an empty list. */
export function nearestIndex(xs: number[], x: number): number {
  let best = -1;
  let distance = Infinity;
  xs.forEach((value, i) => {
    const d = Math.abs(value - x);
    if (d < distance) {
      distance = d;
      best = i;
    }
  });
  return best;
}
