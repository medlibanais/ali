// BalanceMap: a grey body, front and back, whose regions are colored by pillar
// score. Spirituality is the head, Health the chest and core, Work the
// shoulders and back (what you carry), Family the arms and hands, Fun the legs.
// Tap a region or its row for the score. The rows say the same in words, so
// color is never the only signal.

import React, { memo, useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import type { PillarBalance } from '../../features/dashboard/series';
import { playHaptic } from '../../lib/haptics';
import { DURATION } from '../../lib/motion';
import { easeStandard } from '../../lib/motionRecipes';
import { useTapOutside } from '../../lib/tapOutside';
import {
  colors,
  heatColor,
  isDarkPalette,
  layout,
  PILLAR_LABELS,
  radius,
  spacing,
  themed,
  withAlpha,
  type Pillar,
} from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import Txt from '../Txt';
import { BODY_CX, BODY_GROOVES, BODY_H, BODY_REGIONS, BODY_VIEWS, BODY_W, SILHOUETTE, type BodyShape } from './bodyShapes';
import ChartTooltip from './ChartTooltip';

/** From head to foot, like the figure. */
const ROWS: readonly Pillar[] = ['spirituality', 'health', 'work', 'family', 'fun'];

const MAX_SCALE = 1.1;
const DIMMED = 0.35;
/** Narrower than this (in text-size units) a name and its value need a full row. */
const TWO_COLUMNS = 280;

interface Zone {
  pillar: Pillar;
  /** Touch area, in units of the drawing. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** What the tooltip points at. */
  tip: { x: number; y: number };
}

// 51 units are 44 dp on a 320 dp phone, where the drawing is scaled to 0.865.
// Arms and shoulders reach into the empty space beside the body. Between the
// figures they have 46 units each, but there two areas of one pillar touch.
const ZONES: readonly Zone[] = BODY_VIEWS.flatMap((view) => {
  const cx = BODY_CX[view];
  const left = view === 'front' ? 0 : BODY_W / 2;
  const right = left + BODY_W / 2;
  const sides = (pillar: Pillar, from: number, y: number, h: number, tipX: number, tipY: number): Zone[] => [
    { pillar, x: left, y, w: cx - from - left, h, tip: { x: cx - tipX, y: tipY } },
    { pillar, x: cx + from, y, w: right - cx - from, h, tip: { x: cx + tipX, y: tipY } },
  ];
  const middle = (pillar: Pillar, half: number, y: number, h: number, tipY: number): Zone => ({
    pillar,
    x: cx - half,
    y,
    w: half * 2,
    h,
    tip: { x: cx, y: tipY },
  });
  return [
    middle('spirituality', 25.5, 0, 51, 12),
    ...sides('work', 25.5, 36, 51, 37, 60),
    middle(view === 'front' ? 'health' : 'work', 25.5, 51, 105, 62),
    ...sides('family', 25.5, 87, 69, 44, 96),
    ...sides('family', 42, 156, 26, 44, 96),
    middle('fun', 42, 156, BODY_H - 156, 168),
  ];
});

/** Where the tooltip goes for a row: the front, and for Work the back. */
const home = (pillar: Pillar): Zone => {
  const own = ZONES.filter((z) => z.pillar === pillar);
  return pillar === 'work' ? own[own.length - 1] : own[0];
};

const joined = (shapes: readonly BodyShape[], pillar: Pillar): string =>
  shapes
    .filter((s) => s.pillar === pillar)
    .map((s) => s.d)
    .join(' ');
const REGION = Object.fromEntries(ROWS.map((p) => [p, joined(BODY_REGIONS, p)])) as Record<Pillar, string>;
const GROOVE = Object.fromEntries(ROWS.map((p) => [p, joined(BODY_GROOVES, p)])) as Record<Pillar, string>;

interface FigureSize {
  width: number;
  height: number;
}

function GreyBody({ width, height }: FigureSize) {
  const id = `body${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const top = isDarkPalette() ? 0.38 : 0.24;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${BODY_W} ${BODY_H}`}>
      <Defs>
        <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={BODY_H}>
          <Stop offset={0} stopColor={colors.ink} stopOpacity={top} />
          <Stop offset={1} stopColor={colors.ink} stopOpacity={top * 0.62} />
        </LinearGradient>
      </Defs>
      {BODY_VIEWS.map((view) => (
        <Path key={view} d={SILHOUETTE[view]} fill={`url(#${id})`} />
      ))}
    </Svg>
  );
}

/** One pillar on both figures. A view of its own, so only its opacity animates. */
function PillarLayer({ pillar, color, dimmed, width, height }: FigureSize & { pillar: Pillar; color: string | null; dimmed: boolean }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withTiming(dimmed ? DIMMED : 1, { duration: DURATION.fast, easing: easeStandard });
  }, [dimmed, opacity]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, animated]}>
      <Svg width={width} height={height} viewBox={`0 0 ${BODY_W} ${BODY_H}`}>
        {color === null ? (
          <Path d={REGION[pillar]} fill={withAlpha(colors.ink, 0.06)} stroke={withAlpha(colors.ink, 0.4)} strokeWidth={0.8} />
        ) : (
          <>
            <Path d={REGION[pillar]} fill="none" stroke={withAlpha(colors.paper, 0.3)} strokeWidth={1.3} />
            <Path d={REGION[pillar]} fill={color} />
            {GROOVE[pillar] ? (
              <Path d={GROOVE[pillar]} fill="none" stroke={withAlpha(colors.paper, 0.4)} strokeWidth={0.7} strokeLinecap="round" />
            ) : null}
          </>
        )}
      </Svg>
    </Animated.View>
  );
}

export interface BalanceMapProps {
  balance: PillarBalance[];
  /** One more quiet tooltip line per pillar, already translated: "5 days above 70". */
  notes?: Partial<Record<Pillar, string>>;
}

export const BalanceMap = memo(function BalanceMap({ balance, notes }: BalanceMapProps) {
  useTheme();
  const { t } = useTranslation();
  const window = useWindowDimensions();
  const [room, setRoom] = useState(window.width - 2 * (layout.screen + spacing.lg));
  const [selected, setSelected] = useState<Zone | null>(null);
  const area = useRef<View>(null);
  const clear = useCallback(() => setSelected(null), []);
  useTapOutside(area, selected !== null, clear);

  const scale = Math.max(0, Math.min(MAX_SCALE, room / BODY_W));
  const size: FigureSize = { width: BODY_W * scale, height: BODY_H * scale };

  const of = (pillar: Pillar) => balance.find((b) => b.pillar === pillar);
  const colorOf = (pillar: Pillar) => {
    const value = of(pillar)?.value ?? null;
    return value === null ? null : heatColor(value);
  };
  const say = (pillar: Pillar) => {
    const b = of(pillar);
    if (!b || b.value === null) return `${PILLAR_LABELS[pillar]}: ${t('dashboard.noData')}`;
    const parts = [t('dashboard.outOf100', { value: b.value }), t('dashboard.balanceDays', { count: b.days }), notes?.[pillar]];
    return `${PILLAR_LABELS[pillar]}: ${parts.filter(Boolean).join(', ')}`;
  };
  const toggle = (zone: Zone) => {
    playHaptic('pillar');
    setSelected((cur) => (cur?.pillar === zone.pillar ? null : zone));
  };

  const open = selected ? of(selected.pillar) : undefined;
  const known = open !== undefined && open.value !== null;
  const twoColumns =
    room / Math.max(1, window.fontScale) >= TWO_COLUMNS && ROWS.every((p) => colorOf(p) !== null);

  return (
    // The ref covers the rows too, or a tap on the open row would close it
    // and open it again.
    <View ref={area} collapsable={false} onLayout={(e: LayoutChangeEvent) => setRoom(e.nativeEvent.layout.width)}>
      {/* For touch and mouse only: the rows are the accessible controls. The
          figure has no left or right meaning, so it never mirrors. */}
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={[styles.figure, size]}>
        <GreyBody {...size} />
        {ROWS.map((pillar) => (
          <PillarLayer
            key={pillar}
            pillar={pillar}
            color={colorOf(pillar)}
            dimmed={selected !== null && selected.pillar !== pillar}
            {...size}
          />
        ))}
        {/* react-native-web's Pressable ignores `focusable`, hence tabIndex. */}
        <Pressable accessible={false} tabIndex={-1} onPress={clear} style={StyleSheet.absoluteFill} />
        {ZONES.map((z, i) => (
          <Pressable
            key={i}
            testID={ZONES.findIndex((other) => other.pillar === z.pillar) === i ? `balance-map-${z.pillar}` : undefined}
            accessible={false}
            tabIndex={-1}
            onPress={() => toggle(z)}
            style={{ position: 'absolute', left: z.x * scale, top: z.y * scale, width: z.w * scale, height: z.h * scale }}
          />
        ))}
        {selected ? (
          <ChartTooltip
            title={PILLAR_LABELS[selected.pillar]}
            label={known ? t('dashboard.balanceDays', { count: open.days }) : undefined}
            value={known ? `${open.value}` : t('dashboard.noData')}
            color={colorOf(selected.pillar) ?? undefined}
            note={known ? notes?.[selected.pillar] : undefined}
            x={selected.tip.x * scale}
            y={selected.tip.y * scale}
            bounds={size}
          />
        ) : null}
      </View>
      <View style={styles.rows}>
        {ROWS.map((pillar) => {
          const color = colorOf(pillar);
          const on = selected?.pillar === pillar;
          return (
            <Pressable
              key={pillar}
              accessibilityRole="button"
              accessibilityLabel={say(pillar)}
              accessibilityState={{ selected: on }}
              aria-pressed={on}
              onPress={() => toggle(home(pillar))}
              style={[styles.row, twoColumns && styles.half, on && styles.rowOn]}
            >
              <View style={[styles.dot, color === null ? styles.dotEmpty : { backgroundColor: color }]} />
              <Txt variant="caption" numberOfLines={1} style={styles.name}>
                {PILLAR_LABELS[pillar]}
              </Txt>
              {color === null ? (
                <Txt variant="caption" numberOfLines={1}>
                  {t('dashboard.noData')}
                </Txt>
              ) : (
                <Txt variant="bodySemi" maxFontSizeMultiplier={1.6} style={styles.value}>
                  {`${of(pillar)?.value}`}
                </Txt>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

const styles = themed(() =>
  StyleSheet.create({
    // Above the rows: the tooltip may hang over them.
    figure: { alignSelf: 'center', direction: 'ltr', zIndex: 1 },
    rows: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.md },
    row: {
      width: '100%',
      minHeight: layout.touch,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.sm,
    },
    half: { width: '50%' },
    rowOn: { backgroundColor: withAlpha(colors.ink, 0.08) },
    dot: { width: 8, height: 8, borderRadius: 4 },
    dotEmpty: { borderWidth: 1, borderColor: colors.inkSoft },
    name: { flex: 1, minWidth: 0 },
    value: { fontVariant: ['tabular-nums'] },
  }),
);

export default BalanceMap;
