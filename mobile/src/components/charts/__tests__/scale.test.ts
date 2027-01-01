import { areaPath, barLayout, linearScale, nearestIndex, niceMax, segmentsOf, smoothPath, type Pt } from '../scale';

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
});
