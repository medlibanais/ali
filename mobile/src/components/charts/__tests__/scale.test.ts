import {
  areaPath,
  barLayout,
  fadeStops,
  gapPath,
  linearScale,
  nearestIndex,
  niceMax,
  niceRange,
  segmentsOf,
  smoothPath,
  summaryOf,
  type Pt,
} from '../scale';

/** Every number in a path, in order. */
const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe('linearScale', () => {
  it('maps a domain to a range, also an inverted one', () => {
    const y = linearScale([0, 100], [200, 0]);
    expect(y(0)).toBe(200);
    expect(y(25)).toBe(150);
    expect(y(100)).toBe(0);
  });
  it('puts a flat domain in the middle instead of dividing by zero', () => {
    expect(linearScale([5, 5], [0, 10])(5)).toBe(5);
  });
});

describe('niceMax', () => {
  it.each([
    [0, 1],
    [-4, 1],
    [NaN, 1],
    [1, 1],
    [7, 8],
    [12, 12.5],
    [230, 250],
    [251, 300],
    [1000, 1000],
  ])('%p -> %p', (value, expected) => expect(niceMax(value)).toBe(expected));
});

describe('niceRange', () => {
  it.each([
    ['a month between 55 and 80', [55, null, 80], [50, 75, 100]],
    ['a calm month', [64, 66, 65], [60, 70, 80]],
    ['the same value every day', [68, 68, 68], [60, 70, 80]],
    ['one day', [72], [70, 80, 90]],
    ['only zeros', [0, 0], [0, 10, 20]],
    ['only full scores', [100, 100], [80, 90, 100]],
    ['the whole scale', [0, 100], [0, 50, 100]],
    ['no data', [null, null], [0, 50, 100]],
    ['no days', [], [0, 50, 100]],
  ])('%s', (_name, values, ticks) => expect(niceRange(values).ticks).toEqual(ticks));

  it('holds every value, stays inside 0 to 100 and leaves air around the line', () => {
    for (let low = 0; low <= 100; low += 1) {
      for (let high = low; high <= 100; high += 1) {
        const { lo, hi } = niceRange([low, high]);
        expect(lo).toBeGreaterThanOrEqual(0);
        expect(hi).toBeLessThanOrEqual(100);
        expect(hi - lo).toBeGreaterThanOrEqual(20);
        expect(lo === 0 || lo < low).toBe(true);
        expect(hi === 100 || hi > high).toBe(true);
      }
    }
  });
  it('follows another maximum', () => expect(niceRange([5, 9], 10).ticks).toEqual([0, 5, 10]));
});

describe('segmentsOf', () => {
  const p = (x: number): Pt => ({ x, y: 0 });
  it('breaks the line at missing days', () => {
    expect(segmentsOf([null, p(1), p(2), null, null, p(5), null])).toEqual([[p(1), p(2)], [p(5)]]);
  });
  it('has nothing to draw without data', () => {
    expect(segmentsOf([null, null])).toEqual([]);
  });
});

describe('smoothPath', () => {
  it('handles zero and one point', () => {
    expect(smoothPath([])).toEqual({ d: '', length: 0 });
    expect(smoothPath([{ x: 1, y: 2 }])).toEqual({ d: 'M1,2', length: 0 });
  });
  it('never leaves the range of the real values', () => {
    const ys = [0, 100, 100, 20, 90, 0];
    const { d } = smoothPath(ys.map((y, i) => ({ x: i * 10, y })));
    const drawn = numbers(d).filter((_, i) => i % 2 === 1);
    expect(Math.min(...drawn)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...drawn)).toBeLessThanOrEqual(100);
  });
  it('stays in range when a small step meets a very large one', () => {
    const { d } = smoothPath([0, 1, 100].map((y, i) => ({ x: i * 10, y })));
    const drawn = numbers(d).filter((_, i) => i % 2 === 1);
    expect(Math.min(...drawn)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...drawn)).toBeLessThanOrEqual(100);
  });
  it('reports a length at least as long as the straight line', () => {
    const { length } = smoothPath([{ x: 0, y: 0 }, { x: 30, y: 40 }]);
    expect(length).toBeGreaterThanOrEqual(50);
    expect(length).toBeLessThan(55);
  });
});

/** Points on a drawn path, 20 per curve. */
function sampled(d: string): Pt[] {
  const out: Pt[] = [];
  let from: Pt = { x: 0, y: 0 };
  for (const [, kind, body] of d.matchAll(/([MC])([^MC]+)/g)) {
    const n = numbers(body);
    if (kind === 'M') {
      from = { x: n[0], y: n[1] };
      out.push(from);
      continue;
    }
    const a = from;
    const on = (t: number, p0: number, p1: number, p2: number, p3: number) =>
      (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3;
    for (let k = 1; k <= 20; k += 1) {
      out.push({ x: on(k / 20, a.x, n[0], n[2], n[4]), y: on(k / 20, a.y, n[1], n[3], n[5]) });
    }
    from = { x: n[4], y: n[5] };
  }
  return out;
}

describe('the drawn curve, 1 to 28 days', () => {
  // A fixed pseudo-random series, so a failure can be repeated.
  const score = (i: number) => Math.round(Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 100);

  it.each(Array.from({ length: 28 }, (_, i) => i + 1))('%i days: between its two days at every point', (days) => {
    const pts = Array.from({ length: days }, (_, i) => ({ x: i * 10, y: score(i) }));
    const curve = sampled(smoothPath(pts).d);
    expect(curve[curve.length - 1]).toEqual(pts[days - 1]);
    for (const p of curve) {
      const i = Math.min(days - 1, Math.floor(p.x / 10 + 1e-6));
      const a = pts[i].y;
      const b = pts[Math.min(days - 1, i + 1)].y;
      // The path is rounded to 0.01.
      expect(p.y).toBeGreaterThanOrEqual(Math.min(a, b) - 0.02);
      expect(p.y).toBeLessThanOrEqual(Math.max(a, b) + 0.02);
    }
  });
  it('is flat when all values are equal', () => {
    const curve = sampled(smoothPath([0, 10, 20].map((x) => ({ x, y: 40 }))).d);
    expect(new Set(curve.map((p) => Math.round(p.y * 100) / 100))).toEqual(new Set([40]));
  });
});

describe('gaps', () => {
  const segments = [
    [{ x: 0, y: 5 }, { x: 100, y: 7 }],
    [{ x: 150, y: 9 }],
    [{ x: 200, y: 3 }, { x: 210, y: 4 }],
  ];
  it('are hinted from the last known day to the next', () => {
    expect(gapPath(segments)).toBe('M100,7 L150,9 M150,9 L200,3');
    expect(gapPath(segments.slice(0, 1))).toBe('');
    expect(gapPath([])).toBe('');
  });
  it('fade the fill out at both ends of a segment, and none for a lone day', () => {
    expect(fadeStops(segments, 400, 20)).toEqual([
      { offset: 0, opacity: 0 },
      { offset: 0.05, opacity: 1 },
      { offset: 0.2, opacity: 1 },
      { offset: 0.25, opacity: 0 },
      // Too short for the full fade: it meets in the middle, and is weaker.
      { offset: 0.5, opacity: 0 },
      { offset: 0.5125, opacity: 0.25 },
      { offset: 0.5125, opacity: 0.25 },
      { offset: 0.525, opacity: 0 },
    ]);
    expect(fadeStops(segments, 0, 20)).toEqual([]);
  });
});

describe('summaryOf', () => {
  const day = (title: string, value: number | null) => ({ title, value });
  it('names the facts of the days with data', () => {
    const data = [day('Mon', null), day('Tue', 60), day('Wed', null), day('Thu', 81), day('Fri', 70), day('Sat', null)];
    expect(summaryOf(data)).toEqual({ from: 'Tue', to: 'Fri', first: 60, last: 70, low: 60, high: 81, average: 70, days: 3 });
  });
  it('is null without data, never zeros', () => {
    expect(summaryOf([])).toBeNull();
    expect(summaryOf([day('Mon', null)])).toBeNull();
  });
});

describe('areaPath', () => {
  it('closes the curve on the baseline', () => {
    expect(areaPath([{ x: 0, y: 5 }, { x: 10, y: 5 }], 20)).toMatch(/L10,20 L0,20 Z$/);
  });
  it('draws nothing for a single point', () => {
    expect(areaPath([{ x: 0, y: 5 }], 20)).toBe('');
  });
});

describe('barLayout', () => {
  it('keeps small values visible and gives missing and zero values no height', () => {
    const bars = barLayout([null, 0, 1, 1000, 5000], 500, 100, 1000);
    expect(bars.map((b) => b.height)).toEqual([0, 0, 3, 100, 100]);
  });
  it('centers each bar in its slot', () => {
    const [first, second] = barLayout([1, 1], 200, 100, 1);
    expect([first.center, second.center]).toEqual([50, 150]);
    expect(first.x + first.width / 2).toBe(50);
  });
  it('accepts no data', () => expect(barLayout([], 200, 100, 1)).toEqual([]));
});

describe('nearestIndex', () => {
  it('finds the closest position', () => {
    expect(nearestIndex([0, 10, 20], 14)).toBe(1);
    expect(nearestIndex([0, 10, 20], 999)).toBe(2);
    expect(nearestIndex([], 5)).toBe(-1);
  });
  it('skips days without data, and takes the earlier day in the middle of a gap', () => {
    const usable = [true, false, false, false, true];
    const xs = [0, 10, 20, 30, 40];
    expect(nearestIndex(xs, 12, usable)).toBe(0);
    expect(nearestIndex(xs, 20, usable)).toBe(0);
    expect(nearestIndex(xs, 21, usable)).toBe(4);
    expect(nearestIndex(xs, 20, xs.map(() => false))).toBe(-1);
  });
});
