// BarChartSvg: XP per day or per week as violet bars on a hairline. The
// current bar is brighter. A zero is a thin line, a missing value a faint
// tick. Tap a bar, anywhere in its column, to read it. Maths: barScale.ts.
//
// The bars are plain views that slide up from behind the baseline: only a
// transform moves, and the rounded tops never stretch. Animated SVG heights
// would redraw the bitmap of the whole chart on every frame on Android.

import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';
import { appLocale } from '../../i18n';
import { growBar, itemProgress, type MotionForm } from '../../lib/motionRecipes';
import { useTapOutside } from '../../lib/tapOutside';
import { playTo, useGroupReveal } from '../../lib/useReveal';
import { borderWidth, colors, heatScale, isDarkPalette, mix, spacing, withAlpha } from '../../theme/tokens';
import { ARABIC_LINE, TYPE } from '../../theme/type';
import { useTheme } from '../../theme/useTheme';
import Txt from '../Txt';
import {
  currentIndex,
  labelBox,
  placeBars,
  placeLabels,
  placeValues,
  VALUE_GAP,
  type BarPoint,
  type PlacedValue,
} from './barScale';
import ChartTooltip from './ChartTooltip';
import { useScrub } from './useScrub';

export interface BarChartSvgProps {
  /** Oldest first: 7 days or 8 weeks. */
  data: BarPoint[];
  accessibilityLabel: string;
  /** The value in the tooltip and for screen readers, e.g. "120 XP". */
  formatValue: (value: number | null) => string;
  /** Whole chart, with the reference label and the axis. */
  height?: number;
  /** Dashed line with its label above the chart, e.g. pastAverage(data). */
  reference?: { value: number; label: string } | null;
  /** Quiet text before the value in the tooltip. */
  tooltipLabel?: string;
  /** The bars grow in fully once per session under this key. */
  revealKey?: string;
  testID?: string;
}

const TEXT = TYPE.meta;
const DASH = '3 4';
const DASH_SAMPLE = 17;

/** Opaque, so a bright sky behind the glass cannot wash them out. */
function barColors(): { calm: string; bright: string } {
  const violet = heatScale()[0];
  return isDarkPalette()
    ? { calm: mix(violet, colors.ink, 0.28), bright: mix(violet, colors.ink, 0.5) }
    : { calm: mix(violet, colors.card, 0.3), bright: violet };
}

/** Glides to a new target, but starts on the first one. */
function useGlide(target: number): SharedValue<number> {
  const reduceMotion = useReducedMotion();
  const value = useSharedValue(target);
  const shown = useRef(target);
  useEffect(() => {
    if (shown.current === target) return;
    shown.current = target;
    value.value = playTo(target, growBar, reduceMotion ? 'reduced' : 'repeat');
  }, [target, reduceMotion, value]);
  return value;
}

interface Entrance {
  clock: SharedValue<number>;
  form: Readonly<MotionForm>;
  index: number;
  count: number;
}

interface BarProps extends Entrance {
  left: number;
  width: number;
  height: number;
  plot: number;
  color: string;
}

function Bar({ left, width, height, plot, color, clock, form, index, count }: BarProps) {
  const level = useGlide(height);
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: plot - level.value * itemProgress(clock.value, form, index, count) }],
  }));
  return <Animated.View style={[styles.bar, { left, width, height: plot, backgroundColor: color }, slide]} />;
}

interface ValueProps extends Entrance {
  place: PlacedValue;
  box: number;
  bottom: number;
  color: string;
  children: string;
}

function Value({ place, box, bottom, color, children, clock, form, index, count }: ValueProps) {
  const rise = useGlide(place.rise);
  const ride = useAnimatedStyle(() => ({
    opacity: itemProgress(clock.value, form, index, count),
    transform: [{ translateY: -rise.value }],
  }));
  return (
    <Animated.View style={[styles.value, { left: place.left, width: box, bottom }, ride]}>
      <Txt variant="meta" align="center" numberOfLines={1} color={color} style={styles.small}>
        {children}
      </Txt>
    </Animated.View>
  );
}

// Android draws a dashed border on one side as a solid one, so this is SVG.
function DashedLine({ width }: { width: number }) {
  return (
    <Svg width={width} height={2}>
      <Line x1={0} x2={width} y1={1} y2={1} stroke={withAlpha(colors.ink, 0.6)} strokeWidth={1} strokeDasharray={DASH} />
    </Svg>
  );
}

export const BarChartSvg = memo(function BarChartSvg({
  data,
  accessibilityLabel,
  formatValue,
  height = 150,
  reference,
  tooltipLabel,
  revealKey,
  testID,
}: BarChartSvgProps) {
  useTheme();
  const [width, setWidth] = useState(0);
  const ready = width > 0;
  const { clock, form } = useGroupReveal(revealKey ?? null, growBar, data.length, { ready: ready && data.length > 0 });

  const fontScale = Math.min(useWindowDimensions().fontScale, TEXT.maxScale);
  const fontSize = TEXT.size * fontScale;
  // Room for the tallest script, so the chart is the same in every language.
  const textLine = Math.ceil(TEXT.size * ARABIC_LINE) * fontScale;
  const legend = reference ? textLine + spacing.xs : 0;
  const axis = textLine + spacing.xs;
  const chart = height - legend;
  const plot = Math.max(0, chart - axis - textLine - VALUE_GAP);
  const line = reference ? reference.value : null;

  const current = currentIndex(data);
  const { bars, centers, lineAt, labels, labelBoxes, numbers, values, valueBoxes } = useMemo(() => {
    const placed = placeBars(data, width, plot, line);
    const mid = placed.bars.map((b) => b.center);
    const names = data.map((d) => labelBox(d.label, fontSize));
    const texts = data.map((d) => (d.value === null ? null : d.value.toLocaleString(appLocale())));
    const boxes = texts.map((n) => (n === null ? null : labelBox(n, fontSize)));
    return {
      bars: placed.bars,
      centers: mid,
      lineAt: placed.line,
      labels: placeLabels(mid, names, width, current),
      labelBoxes: names,
      numbers: texts,
      values: placeValues(placed.bars, boxes, width, current, textLine, placed.line),
      valueBoxes: boxes,
    };
  }, [data, width, plot, line, fontSize, textLine, current]);

  const { selected, surface, frame, clear } = useScrub(
    centers,
    reference ? `${accessibilityLabel}. ${reference.label}` : accessibilityLabel,
    (i) => `${data[i].title}: ${formatValue(data[i].value)}`,
  );
  const touchArea = useRef<View>(null);
  useTapOutside(touchArea, selected !== null, clear);

  const bright = selected ?? current;
  const fill = barColors();
  const fadeIn = useAnimatedStyle(() => ({ opacity: itemProgress(clock.value, form, 0, 1) }));
  const entrance = { clock, form, count: data.length };

  return (
    <View testID={testID} style={{ height }}>
      {reference ? (
        <View style={[styles.legend, { height: legend }]} aria-hidden importantForAccessibility="no-hide-descendants">
          <DashedLine width={DASH_SAMPLE} />
          <Txt variant="meta" numberOfLines={1} color={colors.inkSoft} style={[styles.small, styles.legendText]}>
            {reference.label}
          </Txt>
        </View>
      ) : null}
      <View {...frame} style={[styles.chart, { height: chart }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {ready ? (
          <>
            <View
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
              aria-hidden
              importantForAccessibility="no-hide-descendants"
            >
              <View style={[styles.plot, { height: plot, bottom: axis }]}>
                {bars.map((bar, i) => (
                  <React.Fragment key={data[i].title}>
                    {data[i].value === null ? (
                      <View style={[styles.tick, { left: bar.center - 1, backgroundColor: withAlpha(colors.ink, 0.35) }]} />
                    ) : null}
                    <Bar
                      {...entrance}
                      index={i}
                      left={bar.left}
                      width={bar.width}
                      height={bar.height}
                      plot={plot}
                      color={i === bright ? fill.bright : fill.calm}
                    />
                  </React.Fragment>
                ))}
              </View>
              <View style={[styles.baseline, { bottom: axis - borderWidth.hairline, backgroundColor: withAlpha(colors.ink, 0.16) }]} />
              {lineAt !== null ? (
                <Animated.View style={[styles.reference, { bottom: axis + lineAt - 1 }, fadeIn]}>
                  <DashedLine width={width} />
                </Animated.View>
              ) : null}
              {values.map((place, i) => {
                const text = numbers[i];
                // The tooltip says it while the bar is open.
                if (!place || text === null || i === selected) return null;
                return (
                  <Value
                    key={data[i].title}
                    {...entrance}
                    index={i}
                    place={place}
                    box={valueBoxes[i] ?? 0}
                    bottom={axis}
                    color={i === current ? colors.ink : colors.inkSoft}
                  >
                    {text}
                  </Value>
                );
              })}
              {labels.map((left, i) =>
                left === null ? null : (
                  <Txt
                    key={data[i].title}
                    variant="meta"
                    align="center"
                    numberOfLines={1}
                    color={i === bright ? colors.ink : colors.inkSoft}
                    style={[styles.small, styles.axisLabel, { left, width: labelBoxes[i] }]}
                  >
                    {data[i].label}
                  </Txt>
                ),
              )}
            </View>
            <View ref={touchArea} collapsable={false} {...surface} style={StyleSheet.absoluteFill} />
            {selected !== null ? (
              <ChartTooltip
                title={data[selected].title}
                label={tooltipLabel}
                value={formatValue(data[selected].value)}
                color={data[selected].value === null ? undefined : fill.bright}
                x={centers[selected]}
                y={chart - axis - bars[selected].height}
                bounds={{ width, height: chart }}
              />
            ) : null}
          </>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  // Time runs left to right in every language.
  chart: { direction: 'ltr', width: '100%' },
  // Cuts the bars off at the baseline.
  plot: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  bar: { position: 'absolute', top: 0, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  tick: { position: 'absolute', bottom: 0, width: 2, height: 5, borderRadius: 1 },
  baseline: { position: 'absolute', left: 0, right: 0, height: borderWidth.hairline },
  reference: { position: 'absolute', left: 0 },
  value: { position: 'absolute' },
  // The 11 px step without its capitals: dates and numbers, not a title.
  small: { textTransform: 'none', letterSpacing: 0 },
  axisLabel: { position: 'absolute', bottom: 0 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.xs },
  legendText: { flexShrink: 1 },
});

export default BarChartSvg;
