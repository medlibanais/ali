// BarChartSvg: XP per day or per week as rounded bars. The newest bar is
// bright, the others step back. Zero is a flat stub, a missing value is
// nothing at all. Same touch surface as the line chart.

import React, { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Line, Rect } from 'react-native-svg';
import { DURATION, EASE_STANDARD } from '../../lib/motion';
import { colors, heatScale, withAlpha } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import Txt from '../Txt';
import ChartTooltip from './ChartTooltip';
import type { ChartPoint } from './LineChartSvg';
import { barLayout, niceMax, type Bar } from './scale';
import { useScrub } from './useScrub';

export interface BarChartSvgProps {
  data: ChartPoint[];
  accessibilityLabel: string;
  formatValue: (value: number | null) => string;
  height?: number;
  color?: string;
  testID?: string;
}

const AnimatedRect = Animated.createAnimatedComponent(Rect);
const EASE = Easing.bezier(...EASE_STANDARD);
const PAD_TOP = 10;
const AXIS = 22;

function GrowingBar({ bar, baseline, color, grown }: { bar: Bar; baseline: number; color: string; grown: SharedValue<number> }) {
  const animatedProps = useAnimatedProps(() => ({
    y: baseline - bar.height * grown.value,
    height: bar.height * grown.value,
  }));
  return (
    <AnimatedRect x={bar.x} width={bar.width} rx={Math.min(6, bar.width / 2)} fill={color} animatedProps={animatedProps} />
  );
}

export const BarChartSvg = memo(function BarChartSvg({
  data,
  accessibilityLabel,
  formatValue,
  height = 150,
  color,
  testID,
}: BarChartSvgProps) {
  useTheme();
  const [width, setWidth] = useState(0);
  const fill = color ?? heatScale()[0];
  const reduceMotion = useReducedMotion();
  const grown = useSharedValue(reduceMotion ? 1 : 0);
  const ready = width > 0;
  useEffect(() => {
    if (ready) grown.value = reduceMotion ? 1 : withTiming(1, { duration: DURATION.max, easing: EASE });
  }, [ready, reduceMotion, grown]);

  const baseline = height - AXIS;
  const { bars, xs } = useMemo(() => {
    const values = data.map((d) => d.value);
    const layout = barLayout(values, width, baseline - PAD_TOP, niceMax(Math.max(0, ...values.map((v) => v ?? 0))));
    return { bars: layout, xs: layout.map((b) => b.center) };
  }, [data, width, baseline]);

  const { selected, surface } = useScrub(xs, accessibilityLabel, (i) =>
    data[i] ? `${data[i].title}: ${formatValue(data[i].value)}` : '',
  );
  // Dates need room: with many bars only every second one is named.
  const every = data.length > 7 ? 2 : 1;
  const slot = data.length > 0 ? width / data.length : 0;

  return (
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
              {[0, 0.5, 1].map((f) => {
                const y = baseline - (baseline - PAD_TOP) * f;
                return <Line key={f} x1={0} x2={width} y1={y} y2={y} stroke={withAlpha(colors.ink, 0.09)} strokeWidth={1} />;
              })}
              {bars.map((bar, i) => {
                if (data[i].value === null) return null;
                const bright = selected === null ? i === bars.length - 1 : i === selected;
                return bar.height > 0 ? (
                  <GrowingBar key={i} bar={bar} baseline={baseline} grown={grown} color={bright ? fill : withAlpha(fill, 0.6)} />
                ) : (
                  <Rect key={i} x={bar.x} y={baseline - 2} width={bar.width} height={2} rx={1} fill={withAlpha(colors.ink, 0.2)} />
                );
              })}
            </Svg>
            {data.map((d, i) => (data.length - 1 - i) % every !== 0 ? null : (
              <Txt
                key={i}
                variant="caption"
                align="center"
                numberOfLines={1}
                color={i === (selected ?? data.length - 1) ? colors.ink : colors.inkFaint}
                style={[styles.axisLabel, { left: slot * (i + 0.5) - (slot * every) / 2, width: slot * every }]}
              >
                {d.label}
              </Txt>
            ))}
          </View>
          <View {...surface} style={StyleSheet.absoluteFill} />
          {selected !== null ? (
            <ChartTooltip
              title={data[selected].title}
              value={formatValue(data[selected].value)}
              center={xs[selected]}
              top={-6}
              maxWidth={width}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  chart: { direction: 'ltr', width: '100%' },
  axisLabel: { position: 'absolute', bottom: 0, fontSize: 11, lineHeight: 15 },
});

export default BarChartSvg;
