// LineChartSvg: a smooth line over time with faint gridlines. Missing days
// are gaps. Tap or drag anywhere to read a day (useScrub). The line draws
// itself in once, then stays put when the data changes.

import React, { memo, useEffect, useId, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { DURATION, EASE_STANDARD } from '../../lib/motion';
import { colors, spacing, withAlpha } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import Txt from '../Txt';
import ChartTooltip from './ChartTooltip';
import { areaPath, linearScale, segmentsOf, smoothPath, type CurvePath, type Pt } from './scale';
import { useScrub } from './useScrub';

export interface ChartPoint {
  /** Short axis label. */
  label: string;
  /** Null = no data that day. */
  value: number | null;
  /** Full name of the point in the tooltip and for screen readers. */
  title: string;
}

export interface LineChartSvgProps {
  data: ChartPoint[];
  accessibilityLabel: string;
  /** What the tooltip says for a value, e.g. "72 / 100". */
  formatValue: (value: number | null) => string;
  height?: number;
  color?: string;
  max?: number;
  testID?: string;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);
const EASE = Easing.bezier(...EASE_STANDARD);
const PAD_X = 8;
const PAD_TOP = 12;
const AXIS = 22;

function DrawnPath({ curve, color, drawn }: { curve: CurvePath; color: string; drawn: SharedValue<number> }) {
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: curve.length * (1 - drawn.value) }));
  return (
    <AnimatedPath
      d={curve.d}
      stroke={color}
      strokeWidth={2.5}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={`${curve.length} ${curve.length}`}
      animatedProps={animatedProps}
    />
  );
}

export const LineChartSvg = memo(function LineChartSvg({
  data,
  accessibilityLabel,
  formatValue,
  height = 190,
  color,
  max = 100,
  testID,
}: LineChartSvgProps) {
  useTheme();
  const [width, setWidth] = useState(0);
  const stroke = color ?? colors.accent;
  const fillId = `line${useId().replace(/[^a-zA-Z0-9]/g, '')}${stroke.slice(1)}`;
  const reduceMotion = useReducedMotion();
  const drawn = useSharedValue(reduceMotion ? 1 : 0);
  const ready = width > 0;
  useEffect(() => {
    if (ready) drawn.value = reduceMotion ? 1 : withTiming(1, { duration: DURATION.max, easing: EASE });
  }, [ready, reduceMotion, drawn]);

  const bottom = height - AXIS;
  const geometry = useMemo(() => {
    const x = linearScale([0, Math.max(1, data.length - 1)], [PAD_X, Math.max(PAD_X, width - PAD_X)]);
    const y = linearScale([0, max], [bottom, PAD_TOP]);
    const points: (Pt | null)[] = data.map((d, i) =>
      d.value === null ? null : { x: x(i), y: y(Math.max(0, Math.min(max, d.value))) },
    );
    const segments = segmentsOf(points);
    return {
      xs: data.map((_, i) => x(i)),
      points,
      curves: segments.filter((s) => s.length > 1).map((s) => ({ line: smoothPath(s), area: areaPath(s, bottom) })),
      // A lone day between two gaps would vanish without a dot.
      singles: segments.filter((s) => s.length === 1).map((s) => s[0]),
      grid: [0, 0.5, 1].map((f) => ({ y: y(max * f), label: `${Math.round(max * f)}` })),
    };
  }, [data, width, max, bottom]);

  const { selected, surface } = useScrub(geometry.xs, accessibilityLabel, (i) =>
    data[i] ? `${data[i].title}: ${formatValue(data[i].value)}` : '',
  );
  const point = selected === null ? null : geometry.points[selected];
  const lastIndex = data.reduce((last, d, i) => (d.value === null ? last : i), -1);
  const last = lastIndex >= 0 ? geometry.points[lastIndex] : null;
  const axis = data.length > 2 ? [0, Math.floor((data.length - 1) / 2), data.length - 1] : data.map((_, i) => i);

  return (
    // Time runs left to right in every language.
    <View testID={testID} style={[styles.chart, { height }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {ready ? (
        <>
          <View
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
            aria-hidden
            importantForAccessibility="no-hide-descendants"
          >
            <Svg width={width} height={height}>
              <Defs>
                <LinearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={stroke} stopOpacity={0.26} />
                  <Stop offset="1" stopColor={stroke} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              {geometry.grid.map((g) => (
                <Line key={g.label} x1={0} x2={width} y1={g.y} y2={g.y} stroke={withAlpha(colors.ink, 0.09)} strokeWidth={1} />
              ))}
              {geometry.curves.map((c, i) => (
                <Path key={`a${i}`} d={c.area} fill={`url(#${fillId})`} />
              ))}
              {geometry.curves.map((c, i) => (
                <DrawnPath key={`l${i}`} curve={c.line} color={stroke} drawn={drawn} />
              ))}
              {geometry.singles.map((p) => (
                <Circle key={p.x} cx={p.x} cy={p.y} r={2.5} fill={stroke} />
              ))}
              {last && selected === null ? (
                <>
                  <Circle cx={last.x} cy={last.y} r={8} fill={withAlpha(stroke, 0.25)} />
                  <Circle cx={last.x} cy={last.y} r={4} fill={stroke} />
                </>
              ) : null}
              {selected !== null ? (
                <Line
                  x1={geometry.xs[selected]}
                  x2={geometry.xs[selected]}
                  y1={PAD_TOP}
                  y2={bottom}
                  stroke={withAlpha(colors.ink, 0.3)}
                  strokeWidth={1}
                />
              ) : null}
              {point ? <Circle cx={point.x} cy={point.y} r={5} fill={stroke} stroke={colors.ink} strokeWidth={2} /> : null}
            </Svg>
            {geometry.grid.slice(1).map((g) => (
              <Txt key={g.label} variant="caption" color={colors.inkFaint} style={[styles.tick, { top: g.y + 1 }]}>
                {g.label}
              </Txt>
            ))}
            {axis.map((i, slot) => (
              <Txt
                key={i}
                variant="caption"
                color={colors.inkFaint}
                align={slot === 0 ? 'left' : slot === axis.length - 1 ? 'right' : 'center'}
                style={[
                  styles.axisLabel,
                  { left: Math.max(0, Math.min(width - LABEL_W, geometry.xs[i] - LABEL_W / 2)) },
                ]}
                numberOfLines={1}
              >
                {data[i].label}
              </Txt>
            ))}
          </View>
          <View {...surface} style={StyleSheet.absoluteFill} />
          {selected !== null ? (
            <ChartTooltip
              title={data[selected].title}
              value={formatValue(data[selected].value)}
              center={geometry.xs[selected]}
              // Out of the line's way: low when the point is high.
              top={point && point.y < height * 0.42 ? bottom - 58 : 0}
              maxWidth={width}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
});

const LABEL_W = 64;

const styles = StyleSheet.create({
  chart: { direction: 'ltr', width: '100%' },
  tick: { position: 'absolute', left: 0, fontSize: 10, lineHeight: 14 },
  axisLabel: { position: 'absolute', bottom: 0, width: LABEL_W, fontSize: 11, lineHeight: 15, paddingHorizontal: spacing.xs / 2 },
});

export default LineChartSvg;
