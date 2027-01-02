import {
  currentIndex,
  labelBox,
  MIN_BAR,
  pastAverage,
  placeBars,
  placeLabels,
  placeValues,
  VALUE_GAP,
  ZERO_LINE,
  type BarPoint,
} from '../barScale';

const points = (...values: (number | null)[]): BarPoint[] =>
  values.map((value, i) => ({ label: `D${i}`, title: `Day ${i}`, value }));
const heights = (data: BarPoint[], reference?: number) =>
  placeBars(data, 294, 100, reference).bars.map((b) => b.height);

// A card on a 360 dp phone: 360 minus screen edges, padding and borders.
const WIDTH = 294;

describe('placeBars', () => {
  it('draws all zeros as thin lines', () => {
    expect(heights(points(0, 0, 0))).toEqual([ZERO_LINE, ZERO_LINE, ZERO_LINE]);
  });

  it('tells no data, a real zero and a tiny value apart', () => {
    expect(heights(points(null, 0, 1, 500))).toEqual([0, ZERO_LINE, MIN_BAR, 100]);
  });

  it('keeps one bar at a normal width, in the middle', () => {
    const { bars } = placeBars(points(80), WIDTH, 100);
    expect(bars).toHaveLength(1);
    expect(bars[0].width).toBe(48);
    expect(bars[0].center).toBe(WIDTH / 2);
  });

  it('fills most of the width, like the reference', () => {
    const { bars } = placeBars(points(1, 2, 3, 4, 5, 6, 7), WIDTH, 100);
    expect(bars[0].width).toBeCloseTo(35.3, 1);
    expect(bars[1].left - (bars[0].left + bars[0].width)).toBeCloseTo(6.7, 1);
  });

  it('moves only the last bar while the value stays under the scale', () => {
    const before = heights(points(90, 140, 60, 20));
    const after = heights(points(90, 140, 60, 50));
    expect(after.slice(0, 3)).toEqual(before.slice(0, 3));
    expect(after[3]).toBeGreaterThan(before[3]);
  });

  it('keeps a reference above every bar inside the plot', () => {
    const { line, bars } = placeBars(points(10, 20), WIDTH, 100, 90);
    expect(line).toBeCloseTo(90);
    expect(bars[1].height).toBeCloseTo(20);
    expect(placeBars(points(10, 20), WIDTH, 100).line).toBeNull();
  });

  it('survives an empty list', () => {
    expect(placeBars([], WIDTH, 100).bars).toEqual([]);
  });
});

describe('pastAverage', () => {
  it('leaves out the current bar and days without data, and counts zeros', () => {
    expect(pastAverage(points(100, null, 0, 50, 999))).toBe(50);
  });

  it('follows the marked bar', () => {
    const data = points(100, 999, 50);
    data[1].current = true;
    expect(currentIndex(data)).toBe(1);
    expect(pastAverage(data)).toBe(75);
  });

  it('is unknown below two finished bars', () => {
    expect(pastAverage(points(100, 50))).toBeNull();
    expect(pastAverage(points(null, null, 50))).toBeNull();
    expect(pastAverage([])).toBeNull();
  });
});

describe('labelBox', () => {
  // Widths in em, measured with the bundled Inter and Cairo files.
  it.each([
    ['Wed', 2.2],
    ['28 mars', 3.9],
    ['1,420', 2.7],
    ['السبت', 2.52],
    ['الخميس', 3.37],
    ['28 أغسطس', 5.1],
  ])('has room for %s at every font size', (text, em) => {
    for (const size of [11, 14.3, 16.5]) expect(labelBox(text, size)).toBeGreaterThanOrEqual(em * size);
  });
});

describe('placeLabels', () => {
  const centers = (n: number) => Array.from({ length: n }, (_, i) => (WIDTH / n) * (i + 0.5));
  const shown = (labels: string[], size = 11) =>
    placeLabels(centers(labels.length), labels.map((l) => labelBox(l, size)), WIDTH, labels.length - 1).map((l) => l !== null);

  it('names all seven days in English, French and Arabic', () => {
    expect(shown(['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'])).not.toContain(false);
    expect(shown(['sam.', 'dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.'])).not.toContain(false);
    expect(shown(['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'])).not.toContain(false);
  });

  it('thins dates, counting back from the current week', () => {
    const dates = ['Nov 7', 'Nov 14', 'Nov 21', 'Nov 28', 'Dec 5', 'Dec 12', 'Dec 19', 'Dec 26'];
    expect(shown(dates)).toEqual([false, true, false, true, false, true, false, true]);
  });

  it('never lets two labels touch, at any font size', () => {
    const dates = ['7 نوفمبر', '14 نوفمبر', '21 نوفمبر', '28 نوفمبر', '5 ديسمبر', '12 ديسمبر', '19 ديسمبر', '26 ديسمبر'];
    for (const size of [11, 14.3, 16.5, 30]) {
      const boxes = dates.map((d) => labelBox(d, size));
      const lefts = placeLabels(centers(8), boxes, WIDTH, 7);
      let end = 0;
      lefts.forEach((left, i) => {
        if (left === null) return;
        expect(left).toBeGreaterThanOrEqual(end);
        end = left + boxes[i];
      });
      expect(end).toBeLessThanOrEqual(WIDTH);
      expect(lefts[7]).not.toBeNull();
    }
  });
});

describe('placeValues', () => {
  const layout = (values: (number | null)[], size = 11, reference: number | null = null) => {
    const { bars, line } = placeBars(points(...values), WIDTH, 100, reference);
    const boxes = values.map((v) => (v === null ? null : labelBox(v.toLocaleString('en-US'), size)));
    return { bars, line, boxes, values: placeValues(bars, boxes, WIDTH, values.length - 1, 18, line) };
  };

  it('shows every value that exists when all fit', () => {
    const { values } = layout([120, null, 0, 85, 150, 60, 40]);
    expect(values.map((v) => v !== null)).toEqual([true, false, true, true, true, true, true]);
  });

  it('shows only the current one when one does not fit', () => {
    const eight = [1420, 900, 1310, 1200, 1500, 800, 1100, 1260];
    expect(layout(eight).values).not.toContain(null);
    const large = layout(eight, 11 * 1.3).values;
    expect(large.slice(0, 7)).toEqual(Array(7).fill(null));
    expect(large[7]).not.toBeNull();
  });

  it('lifts a wide value over a taller neighbour and keeps it inside', () => {
    const { values, bars, boxes } = layout([3500, 3500, 3500, 3500, 3500, 3500, 3500, 1000], 16.5);
    expect(values[7]?.rise).toBe(bars[6].height + VALUE_GAP);
    expect((values[7]?.left ?? 0) + (boxes[7] ?? 0)).toBeLessThanOrEqual(WIDTH);
  });

  it('never lets the reference line cross a value', () => {
    for (let reference = 0; reference <= 150; reference += 1) {
      const { values, line } = layout([120, null, 0, 85, 150, 60, 40], 11, reference);
      for (const v of values) {
        if (v) expect((line ?? 0) < v.rise || (line ?? 0) >= v.rise + 18).toBe(true);
      }
    }
  });
});
