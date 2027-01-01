// The body behind BalanceMap, drawn by hand for GROW: one grey silhouette per
// view and, inside it, the regions of the five pillars.
// Everything is the right half of a body whose middle is x = 0. A shape is a
// list of points with a smooth curve through them; 'c' marks a sharp corner.
// The left half is the same points mirrored, so the two sides always match.

import type { Pillar } from '../../theme/tokens';

export type BodyView = 'front' | 'back';
type Point = readonly [x: number, y: number, corner?: 'c'];

/** Size of the drawing, in dp on a 360 dp phone. Both figures fit in it. */
export const BODY_W = 296;
export const BODY_H = 334;
/** Middle of each figure. */
export const BODY_CX: Readonly<Record<BodyView, number>> = { front: 76.5, back: 219.5 };
/** Crown of the head. */
const TOP = 7;

const HEAD_ARM: readonly Point[] = [
  [0, 0], [5.6, 1.1], [10, 4.9], [12.5, 11], [12.6, 18], [10.8, 24.6], [8.2, 30],
  [7.5, 34.4], [9, 38.4], [14.4, 41.8], [23, 45], [32, 48.6], [38.6, 53.6], [42.2, 61],
  [43.6, 70], [45, 81], [47.4, 92], [50.4, 104], [52.4, 116], [53.4, 128], [54.4, 137],
  [56.5, 144], [58.2, 151], [58.5, 158], [57.6, 164.6], [55.6, 168.4], [53, 168.6], [51.4, 165], [50.4, 159.6], [48.8, 154.6],
  [47.6, 157.4], [45.8, 158.8], [44.2, 156.6], [43.6, 150.4], [44.2, 144], [44.6, 136.8],
  [42.8, 126], [39.8, 114], [36.8, 103], [35.2, 94], [33.4, 84], [31, 75], [29.2, 69, 'c'],
];
const TORSO_LEG: readonly Point[] = [
  [28.6, 78], [27, 90], [24.6, 103], [23.4, 115], [24.6, 126], [27.8, 138], [30.4, 150],
  [31.4, 163], [31.2, 178], [29.8, 194], [27.6, 209], [26.2, 222], [26.6, 233], [27.8, 244],
  [27.6, 256], [25.4, 270], [22.4, 284], [20.2, 297],
];
const INNER_LEG: readonly Point[] = [
  [9.6, 299], [9, 287], [7.4, 272], [6.2, 258], [6.3, 245], [7.4, 234], [7.8, 223], [7, 210],
  [5, 195], [3, 180], [1.2, 168], [0, 163, 'c'],
];

const OUTLINE: Readonly<Record<BodyView, readonly Point[]>> = {
  front: [
    ...HEAD_ARM, ...TORSO_LEG,
    [20.4, 303], [22.6, 309], [26.6, 313.6], [28, 316.8], [25.6, 319.2], [18, 319.8], [11, 319.4], [8, 316.6], [8.6, 309],
    ...INNER_LEG,
  ],
  back: [
    ...HEAD_ARM, ...TORSO_LEG,
    [20.4, 305], [22.8, 311], [25.6, 315], [23.6, 317.6], [19, 318.6], [12.4, 319], [8.8, 316.6], [8.8, 309],
    ...INNER_LEG,
  ],
};

const HEAD: readonly Point[] = [[0, 3.6], [5, 4.9], [8.4, 9], [9.4, 14.8], [8.6, 20.6], [6.2, 25.6], [3.2, 28.6], [0, 29.6]];
const SHOULDER: readonly Point[] = [[34, 51.9], [37.6, 54.8], [40.2, 61], [41.5, 68.6], [40.9, 74], [38.8, 74], [35, 69.6], [31.6, 63], [30.7, 56.4], [31.8, 52.6]];
const UPPER_ARM: readonly Point[] = [[34.6, 73.8], [38.6, 77.4], [41.9, 82], [43.9, 88.6], [44.7, 94.8], [42.6, 97.8], [39.4, 96.4], [37.2, 91.6], [35.2, 84], [33.5, 76.4]];
const FOREARM: readonly Point[] = [[38.2, 101], [41.4, 100], [46, 100.6], [48.6, 106], [50.4, 117], [51.4, 128], [50.8, 134], [47.6, 134.6], [45.2, 129], [42, 115]];
const HAND: readonly Point[] = [[47.4, 139.6], [52, 139.4], [54.8, 144.8], [56.5, 151.4], [56.8, 158], [56, 163.8], [54.5, 166.4], [53, 164.4], [52, 158.8], [50, 152.8], [46.6, 149.8], [45.9, 144.6]];

const row = (y0: number, y1: number, half: number): Point[] => [
  [1.5, y0 + 1.5], [3, y0], [half - 1.6, y0], [half, y0 + 1.6], [half, y1 - 1.6], [half - 1.6, y1], [3, y1], [1.5, y1 - 1.5],
];

type Part = readonly [Pillar, readonly Point[]];

const REGIONS: Readonly<Record<BodyView, readonly Part[]>> = {
  front: [
    ['spirituality', HEAD],
    ['work', SHOULDER],
    ['family', UPPER_ARM],
    ['family', FOREARM],
    ['family', HAND],
    ['health', [[2.2, 57], [4.4, 54.8], [13, 53.8], [22, 55.2], [26.8, 61], [27, 69], [22.6, 76.4], [14, 79.2], [5, 78.4], [2.2, 75.6]]],
    ['health', row(84, 92.6, 10.6)],
    ['health', row(95, 103.6, 10.8)],
    ['health', row(106, 114.6, 10.6)],
    ['health', [[1.5, 118.5], [3, 117], [9, 117], [10.4, 119], [9.4, 128], [6, 138], [2.4, 143], [1.5, 141]]],
    ['health', [[13.8, 85], [16, 83.2], [25.2, 84], [24.8, 94], [22, 105], [20.4, 116], [18.8, 127], [16.6, 135], [14.6, 122], [13.6, 104]]],
    ['fun', [[28.3, 154.4], [29.7, 165], [29.4, 180], [28, 194], [25.8, 208], [22.6, 216], [17, 218], [12, 216], [8.8, 208], [6.8, 195], [4.9, 181], [3.6, 169.4], [6.4, 165.2], [15, 161.8], [22.6, 157.2], [26, 154.6]]],
    ['fun', [[10, 232.6], [17, 230.6], [24.2, 232], [26, 243.4], [25.6, 255.4], [22.8, 268], [18.6, 279.4], [14.4, 273], [10.2, 260], [8.2, 246]]],
  ],
  back: [
    ['spirituality', HEAD],
    ['work', SHOULDER],
    ['family', UPPER_ARM],
    ['family', FOREARM],
    ['family', HAND],
    ['work', [[0.7, 36.6, 'c'], [6, 41.4], [16, 45.8], [29.4, 49.2, 'c'], [20.4, 54.6], [12.4, 64.6], [6.6, 80], [0.7, 99, 'c']]],
    ['work', [[16.4, 66.4], [21, 65.4], [26, 69], [26.4, 80], [24.8, 94], [22, 108], [18.4, 117.6], [9.6, 122.6], [4.6, 118.4], [5, 104], [9.4, 86], [13, 71]]],
    ['work', [[0.9, 128], [2.4, 126.2], [7.4, 126], [9.3, 130], [9.3, 139], [8.4, 147.4], [6.4, 149.6], [2.4, 149.6], [0.9, 147.6]]],
    ['fun', [[1.9, 156.4], [4.6, 153.6], [14, 152.2], [24.4, 153.2], [28.6, 158], [28.6, 167], [25.4, 175.4], [18, 180.4], [9.6, 180], [4, 175.6], [2.1, 167]]],
    ['fun', [[6.6, 184.8], [14, 186.2], [22.6, 184.6], [27.6, 181.8], [29, 184.4], [28.1, 196], [26, 208.6], [23, 217], [17, 219], [11.8, 217.4], [9, 208], [6.9, 196], [5.2, 186.6]]],
    ['fun', [[10, 232], [18, 230], [24.4, 232], [26, 245], [25, 258.4], [21.8, 269.4], [17, 272], [11.8, 267], [8.4, 255], [8.2, 243]]],
  ],
};

/** Thin dark lines over the regions, like the grooves between muscles. */
const GROOVES: Readonly<Record<BodyView, readonly Part[]>> = {
  front: [
    ['fun', [[12.2, 166], [12.4, 183], [15.6, 203], [17, 214]]],
    ['fun', [[21.6, 161], [23, 178], [21.6, 199]]],
    ['fun', [[17, 234], [18, 252], [18.4, 271]]],
    ['health', [[15, 95], [22.6, 91]]],
    ['health', [[15.2, 105], [20.8, 101.6]]],
    ['health', [[15.6, 115], [19.6, 112]]],
    ['family', [[44, 105], [46.4, 116], [48.4, 128]]],
    ['family', [[52.4, 152.6], [54.4, 161.6]]],
  ],
  back: [
    ['fun', [[16, 190.4], [16.6, 204], [17, 215]]],
    ['fun', [[16.8, 233], [17.4, 250], [17, 268]]],
    ['family', [[39, 80], [41.4, 93]]],
    ['family', [[44, 105], [46.4, 116], [48.4, 128]]],
    ['family', [[52.4, 152.6], [54.4, 161.6]]],
  ],
};

const round = (v: number) => Math.round(v * 100) / 100;

/** Catmull-Rom through the points, as cubic curves. */
function curves(points: readonly Point[], closed: boolean): string {
  const n = points.length;
  const at = (i: number) => points[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  const handle = (from: Point, self: Point, to: Point, length: number, sign: 1 | -1): string => {
    if (self[2] === 'c') return `${round(self[0])} ${round(self[1])}`;
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const k = (sign * length) / (3 * (Math.hypot(dx, dy) || 1));
    return `${round(self[0] + dx * k)} ${round(self[1] + dy * k)}`;
  };
  let d = `M${round(points[0][0])} ${round(points[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i += 1) {
    const a = at(i);
    const b = at(i + 1);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    d += ` C${handle(at(i - 1), a, b, length, 1)} ${handle(a, b, at(i + 2), length, -1)} ${round(b[0])} ${round(b[1])}`;
  }
  return closed ? `${d} Z` : d;
}

const place = (points: readonly Point[], view: BodyView, side: 1 | -1): Point[] =>
  points.map(([x, y, corner]) => [BODY_CX[view] + side * x, TOP + y, corner]);

/** One closed path across the middle: two halves would show a seam. */
function whole(points: readonly Point[], view: BodyView): string {
  return curves([...place(points, view, 1), ...place(points.slice(1, -1), view, -1).reverse()], true);
}

export interface BodyShape {
  view: BodyView;
  pillar: Pillar;
  /** Path data for both sides of the body. */
  d: string;
}

export const BODY_VIEWS: readonly BodyView[] = ['front', 'back'];

const shapes = (parts: Readonly<Record<BodyView, readonly Part[]>>, closed: boolean): BodyShape[] =>
  BODY_VIEWS.flatMap((view) =>
    parts[view].map(([pillar, points]) => ({
      view,
      pillar,
      // Only the head starts on the middle line.
      d:
        points[0][0] === 0
          ? whole(points, view)
          : `${curves(place(points, view, 1), closed)} ${curves(place(points, view, -1), closed)}`,
    })),
  );

export const SILHOUETTE: Readonly<Record<BodyView, string>> = {
  front: whole(OUTLINE.front, 'front'),
  back: whole(OUTLINE.back, 'back'),
};
export const BODY_REGIONS: readonly BodyShape[] = shapes(REGIONS, true);
export const BODY_GROOVES: readonly BodyShape[] = shapes(GROOVES, false);
