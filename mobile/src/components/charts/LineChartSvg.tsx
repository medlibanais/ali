// LineChartSvg: a thin smooth line over time. Missing days are gaps. Tap or
// drag anywhere to read a day (useScrub). The line draws itself once per
// session and then stays put when the data changes.
//
// react-native-svg repaints a whole <Svg> when one prop inside it changes. So
// nothing inside an <Svg> is animated here: the line is uncovered by a moving
// clip, the fill fades as a layer, and the scrubber is made of plain views.

import React, { memo, useId, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Mask, Path, Rect, Stop } from 'react-native-svg';
import { drawLine, PRESS_SPRING } from '../../lib/motionRecipes';
import { useTapOutside } from '../../lib/tapOutside';
import { useReveal } from '../../lib/useReveal';
import { borderWidth, colors, withAlpha } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import Txt from '../Txt';
import ChartTooltip from './ChartTooltip';
import { areaPath, fadeStops, gapPath, linearScale, niceRange, segmentsOf, smoothPath, type Pt } from './scale';
import { NOTHING_PICKED, useScrub } from './useScrub';

export interface ChartPoint {
  /** Short axis label. */
  label: string;
  /** Null = no data that day. */
  value: number | null;
  /** Full name of the point in the tooltip and for screen readers. */
  title: string;
}

export interface LineChartSvgProps {
  /** One point per day, oldest first. Keep the array stable between renders. */
  data: ChartPoint[];
  /** Says what the line shows, ideally with the facts from summaryOf(). */
  accessibilityLabel: string;
  /** What the tooltip says for a value, e.g. "72 / 100". */
  formatValue: (value: number | null) => string;
  height?: number;
  color?: string;
  max?: number;
  /** Draws in once per session under this key. Unset: once per mount. */
  revealKey?: string;
  /** Quiet text before the value in the tooltip, e.g. "Life score". */
  seriesLabel?: string;
  /** A second, lighter line on the same days. Keep the object stable. */
  compare?: { values: (number | null)[]; label: string };
  testID?: string;
}

/** Room for "100" left of the line at the largest text size. */
const GUTTER = 32;
/** Keeps the halo of the newest day inside. */
const PAD_END = 9;
const PAD_TOP = 10;
const AXIS = 28;
const LABEL_W = 84;
const LABEL_SCALE = 1.3;
const TICK_H = 20;
const FEATHER = 28;
const HALO = 15;
const END_DOT = 6;
const SCRUB_DOT = 11;
/** The line is complete at this share of the (easing out) reveal, about 70 %
 *  of its time; the fill uses the rest. */
const DRAWN = 0.94;

interface Geometry {
  points: (Pt | null)[];
  line: string;
  area: string;
  gaps: string;
  /** A lone day between two gaps would vanish without a dot. */
  singles: Pt[];
  fade: ReturnType<typeof fadeStops>;
  /** Where the fill is strongest. */
  top: number;
  end: Pt | null;
  compare: string;
  compareSingles: Pt[];
  ticks: { y: number; label: string }[];
  dates: { label: string; left: number; align: 'left' | 'center' | 'right' }[];
}

const joined = (segments: Pt[][]) =>
  segments
    .filter((s) => s.length > 1)
    .map((s) => smoothPath(s).d)
    .join(' ');
const alone = (segments: Pt[][]) => segments.filter((s) => s.length === 1).map((s) => s[0]);

function layOut(data: ChartPoint[], compare: (number | null)[], xs: number[], width: number, bottom: number, max: number): Geometry {
  const range = niceRange([...data.map((d) => d.value), ...compare], max);
  const y = linearScale([range.lo, range.hi], [bottom, PAD_TOP]);
  const place = (v: number | null | undefined, i: number): Pt | null =>
    v === null || v === undefined ? null : { x: xs[i], y: y(Math.max(0, Math.min(max, v))) };
  const points = data.map((d, i) => place(d.value, i));
  const known = points.filter((p): p is Pt => p !== null);
  const segments = segmentsOf(points);
  const second = segmentsOf(xs.map((_, i) => place(compare[i], i)));
  const last = data.length - 1;
  const named = last > 1 ? [0, Math.floor(last / 2), last] : data.map((_, i) => i);
  return {
    points,
    line: joined(segments),
    area: segments.map((s) => areaPath(s, bottom)).join(' ').trim(),
    gaps: gapPath(segments),
    singles: alone(segments),
    fade: fadeStops(segments, width, FEATHER),
    top: Math.min(bottom - 1, ...known.map((p) => p.y)),
    end: known.length > 0 ? known[known.length - 1] : null,
    compare: joined(second),
    compareSingles: alone(second),
    ticks: range.ticks.map((t) => ({ y: y(t), label: String(Math.round(t * 100) / 100) })),
    dates: named.map((i) => {
      if (last > 0 && i === 0) return { label: data[i].label, left: GUTTER, align: 'left' };
      if (last > 0 && i === last) return { label: data[i].label, left: width - LABEL_W, align: 'right' };
      return { label: data[i].label, left: xs[i] - LABEL_W / 2, align: 'center' };
    }),
  };
}

interface PlotProps {
  geometry: Geometry;
  width: number;
  height: number;
  stroke: string;
  progress: SharedValue<number>;
}

/** Everything that stays still while a finger moves over the chart. */
const Plot = memo(function Plot({ geometry, width, height, stroke, progress }: PlotProps) {
  useTheme();
  const id = `line${useId().replace(/[^a-zA-Z0-9]/g, '')}${stroke.slice(1)}`;
  const bottom = height - AXIS;
  const cover = useAnimatedStyle(() => ({
    transform: [{ translateX: (Math.min(1, progress.value / DRAWN) - 1) * width }],
  }));
  const counter = useAnimatedStyle(() => ({
    transform: [{ translateX: (1 - Math.min(1, progress.value / DRAWN)) * width }],
  }));
  const after = useAnimatedStyle(() => ({
    opacity: Math.max(0, (progress.value - DRAWN) / (1 - DRAWN)),
  }));
  const { end } = geometry;

  return (
    <>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        {geometry.ticks.map((t) => (
          <Line
            key={t.label}
            x1={GUTTER}
            x2={width}
            y1={t.y}
            y2={t.y}
            stroke={withAlpha(colors.ink, 0.14)}
            strokeWidth={1}
            strokeDasharray="2 5"
          />
        ))}
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, after]}>
        {geometry.area ? (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id={`${id}f`} gradientUnits="userSpaceOnUse" x1={0} y1={geometry.top} x2={0} y2={bottom}>
                <Stop offset={0} stopColor={stroke} stopOpacity={0.22} />
                <Stop offset={1} stopColor={stroke} stopOpacity={0} />
              </LinearGradient>
              {/* White is not a color here: it is how much a mask lets through. */}
              <LinearGradient id={`${id}s`} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={width} y2={0}>
                {geometry.fade.map((s, i) => (
                  <Stop key={i} offset={s.offset} stopColor="white" stopOpacity={s.opacity} />
                ))}
              </LinearGradient>
              <Mask id={`${id}m`} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
                <Rect x={0} y={0} width={width} height={height} fill={`url(#${id}s)`} />
              </Mask>
            </Defs>
            <Path d={geometry.area} fill={`url(#${id}f)`} mask={`url(#${id}m)`} />
          </Svg>
        ) : null}
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.clip, cover]}>
        <Animated.View style={[StyleSheet.absoluteFill, counter]}>
          <Svg width={width} height={height}>
            {geometry.gaps ? (
              <Path d={geometry.gaps} stroke={withAlpha(stroke, 0.4)} strokeWidth={1} strokeDasharray="2 4" fill="none" />
            ) : null}
            {geometry.compare ? (
              <Path d={geometry.compare} stroke={withAlpha(colors.ink, 0.8)} strokeWidth={1.25} fill="none" strokeLinecap="round" />
            ) : null}
            {geometry.compareSingles.map((p) => (
              <Circle key={p.x} cx={p.x} cy={p.y} r={1.75} fill={withAlpha(colors.ink, 0.8)} />
            ))}
            {geometry.line ? (
              <Path d={geometry.line} stroke={stroke} strokeWidth={1.75} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            ) : null}
            {geometry.singles.map((p) => (
              <Circle key={p.x} cx={p.x} cy={p.y} r={2.25} fill={stroke} />
            ))}
          </Svg>
        </Animated.View>
      </Animated.View>
      {end ? (
        <Animated.View style={[StyleSheet.absoluteFill, after]}>
          <View style={[styles.dot, disc(end, HALO), { backgroundColor: withAlpha(stroke, 0.22) }]} />
          <View style={[styles.dot, disc(end, END_DOT), { backgroundColor: stroke }]} />
        </Animated.View>
      ) : null}
      {geometry.ticks.map((t) => (
        <View key={t.label} style={[styles.tick, { top: Math.max(0, t.y - TICK_H / 2) }]}>
          <Txt variant="meta" color={colors.inkSoft} maxFontSizeMultiplier={LABEL_SCALE} numberOfLines={1} style={styles.small}>
            {t.label}
          </Txt>
        </View>
      ))}
      {geometry.dates.map((d) => (
        <Txt
          key={d.left}
          variant="meta"
          color={colors.inkSoft}
          maxFontSizeMultiplier={LABEL_SCALE}
          align={d.align}
          numberOfLines={1}
          style={[styles.small, styles.date, { left: d.left }]}
        >
          {d.label}
        </Txt>
      ))}
    </>
  );
});

const disc = (p: Pt, size: number) => ({
  left: p.x - size / 2,
  top: p.y - size / 2,
  width: size,
  height: size,
  borderRadius: size / 2,
});

interface ScrubberProps {
  points: (Pt | null)[];
  picked: SharedValue<number>;
  bottom: number;
  stroke: string;
}

/** The hairline and its dot. They follow `picked` without a React render. */
const Scrubber = memo(function Scrubber({ points, picked, bottom, stroke }: ScrubberProps) {
  useTheme();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const shown = useSharedValue(0);
  useAnimatedReaction(
    () => points[picked.value] ?? null,
    (to, from) => {
      shown.value = to ? 1 : 0;
      if (!to) return;
      // It appears in place and glides only from one day to another, with the
      // spring of the tooltip, which keeps its speed when the target changes.
      x.value = from ? withSpring(to.x, PRESS_SPRING) : to.x;
      y.value = from ? withSpring(to.y, PRESS_SPRING) : to.y;
    },
    [points, picked],
  );
  const hairline = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateX: x.value }] }));
  const dot = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateX: x.value }, { translateY: y.value }],
  }));
  return (
    <>
      <Animated.View
        style={[styles.hairline, { height: bottom - PAD_TOP, backgroundColor: withAlpha(colors.ink, 0.35) }, hairline]}
      />
      <Animated.View style={[styles.scrubDot, { backgroundColor: stroke, borderColor: colors.ink }, dot]} />
    </>
  );
});

export const LineChartSvg = memo(function LineChartSvg({
  data,
  accessibilityLabel,
  formatValue,
  height = 190,
  color,
  max = 100,
  revealKey,
  seriesLabel,
  compare,
  testID,
}: LineChartSvgProps) {
  useTheme();
  const [width, setWidth] = useState(0);
  const touch = useRef<View>(null);
  const picked = useSharedValue(NOTHING_PICKED);
  const stroke = color ?? colors.accent;
  const bottom = height - AXIS;

  const { xs, usable, geometry } = useMemo(() => {
    // A single day has no direction, so the scale puts it in the middle.
    const x = linearScale([0, Math.max(0, data.length - 1)], [GUTTER, Math.max(GUTTER, width - PAD_END)]);
    const positions = data.map((_, i) => x(i));
    return {
      xs: positions,
      usable: data.map((d) => d.value !== null),
      geometry: layOut(data, compare?.values ?? [], positions, width, bottom, max),
    };
  }, [data, compare, width, bottom, max]);

  const { progress } = useReveal(revealKey ?? null, drawLine, { ready: width > 0 && geometry.end !== null });
  const { selected, surface, frame, clear } = useScrub(
    xs,
    accessibilityLabel,
    (i) => `${data[i].title}: ${formatValue(data[i].value)}`,
    { usable, picked },
  );
  useTapOutside(touch, selected !== null, clear);
  const point = selected === null ? null : geometry.points[selected];

  return (
    // Time runs left to right in every language.
    <View
      testID={testID}
      style={[styles.chart, { height }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      {...frame}
    >
      {width > 0 ? (
        <>
          <View
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
            aria-hidden
            importantForAccessibility="no-hide-descendants"
          >
            <Plot geometry={geometry} width={width} height={height} stroke={stroke} progress={progress} />
            <Scrubber points={geometry.points} picked={picked} bottom={bottom} stroke={stroke} />
            {geometry.end ? null : (
              <View style={[styles.empty, { bottom: AXIS }]}>
                <Txt variant="caption">{formatValue(null)}</Txt>
              </View>
            )}
          </View>
          <View ref={touch} collapsable={false} {...surface} style={StyleSheet.absoluteFill} />
          {selected !== null && point ? (
            <ChartTooltip
              title={data[selected].title}
              label={seriesLabel}
              value={formatValue(data[selected].value)}
              color={stroke}
              note={compare ? `${compare.label}: ${formatValue(compare.values[selected] ?? null)}` : undefined}
              x={point.x}
              y={point.y}
              bounds={{ width, height }}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  chart: { direction: 'ltr', width: '100%', position: 'relative' },
  clip: { overflow: 'hidden' },
  dot: { position: 'absolute' },
  tick: { position: 'absolute', left: 0, height: TICK_H, justifyContent: 'center' },
  date: { position: 'absolute', bottom: 0, width: LABEL_W },
  // As in the bar chart: dates and numbers, not a title.
  small: { textTransform: 'none', letterSpacing: 0 },
  hairline: { position: 'absolute', left: -0.5, top: PAD_TOP, width: 1 },
  scrubDot: {
    position: 'absolute',
    left: -SCRUB_DOT / 2,
    top: -SCRUB_DOT / 2,
    width: SCRUB_DOT,
    height: SCRUB_DOT,
    borderRadius: SCRUB_DOT / 2,
    borderWidth: borderWidth.hairline,
  },
  empty: { position: 'absolute', start: 0, end: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
});

export default LineChartSvg;
