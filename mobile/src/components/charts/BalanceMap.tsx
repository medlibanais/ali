// BalanceMap: a body whose five zones are colored by pillar score, cool to
// hot. Work is the head, Spirituality the chest, Health the core, Family the
// arms and Fun the legs. Tap a zone (or its row) for the score and how many
// days it is based on. The rows say the same in words, so color is never the
// only signal.

import React, { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { PillarBalance } from '../../features/dashboard/series';
import { playHaptic } from '../../lib/haptics';
import { colors, heatColor, heatScale, layout, PILLAR_LABELS, radius, spacing, themed, withAlpha, type Pillar } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import { PillarGlyph } from '../icons';
import Txt from '../Txt';
import ChartTooltip from './ChartTooltip';

const W = 160;
const H = 320;

// Right half of the figure; the left half is the same paths mirrored.
const NEUTRAL = ['M80 48 L88 48 C89 57 93 62 107 67 C98 68 88 70 80 74 Z'];
const HALF: Record<Exclude<Pillar, 'work'>, string[]> = {
  spirituality: ['M81 77 C92 70 107 71 116 80 C119 92 113 104 100 108 C91 110 84 107 81 103 Z'],
  health: [
    'M81 108 C88 111 95 112 103 110 C104 122 102 137 101 151 C97 161 89 168 81 173 Z',
    'M106 109 C111 107 114 104 116 101 C115 116 111 128 110 140 C111 148 113 154 115 161 C110 163 106 161 104 153 C105 139 107 123 106 109 Z',
  ],
  family: [
    'M110 70 C122 69 131 77 132 91 C132 98 129 103 126 105 C123 96 121 87 119 81 C116 76 113 73 110 70 Z',
    'M124 107 C129 104 132 100 133 98 C138 111 140 125 139 139 C136 144 131 144 129 140 C127 129 124 118 124 107 Z',
    'M130 145 C134 148 138 147 140 143 C146 156 149 171 149 185 L143 187 C137 174 131 160 130 145 Z',
    'M143 190 L150 188 C154 194 155 204 152 212 C149 215 145 212 144 206 Z',
  ],
  fun: [
    'M81 178 C91 171 99 164 104 159 C108 165 113 168 117 169 C122 190 119 218 112 238 C106 242 99 242 96 238 C90 220 82 200 81 178 Z',
    'M97 245 C103 248 108 247 112 243 C118 258 115 277 109 292 L101 292 C98 276 94 260 97 245 Z',
    'M100 296 L110 296 C113 302 119 306 122 310 C116 315 105 314 100 310 Z',
  ],
};

/** Touch areas over the figure, all at least 44 px both ways. */
const ZONES: { pillar: Pillar; rects: { x: number; y: number; w: number; h: number }[]; tipY: number }[] = [
  { pillar: 'work', rects: [{ x: 54, y: 4, w: 52, h: 54 }], tipY: 58 },
  { pillar: 'spirituality', rects: [{ x: 44, y: 62, w: 72, h: 46 }], tipY: 10 },
  { pillar: 'health', rects: [{ x: 44, y: 108, w: 72, h: 54 }], tipY: 54 },
  { pillar: 'family', rects: [{ x: 0, y: 68, w: 44, h: 148 }, { x: 116, y: 68, w: 44, h: 148 }], tipY: 74 },
  { pillar: 'fun', rects: [{ x: 34, y: 164, w: 92, h: 150 }], tipY: 166 },
];

const ROWS: Pillar[] = ['work', 'spirituality', 'family', 'health', 'fun'];

export interface BalanceMapProps {
  balance: PillarBalance[];
}

export const BalanceMap = memo(function BalanceMap({ balance }: BalanceMapProps) {
  useTheme();
  const { t } = useTranslation();
  const [selected, setSelected] = useState<Pillar | null>(null);
  // The figure keeps its size (its zones are touch targets), so on narrow
  // phones the rows give way: first their icon, then they move below.
  const { width } = useWindowDimensions();
  const compact = width < 385;
  const stacked = width < 350;
  const of = (pillar: Pillar) => balance.find((b) => b.pillar === pillar);
  const fill = (pillar: Pillar) => {
    const value = of(pillar)?.value ?? null;
    return value === null ? withAlpha(colors.ink, 0.14) : heatColor(value);
  };
  const shade = (pillar: Pillar) => (selected !== null && selected !== pillar ? 0.38 : 1);
  const edge = (pillar: Pillar) => (selected === pillar ? colors.ink : 'transparent');
  const say = (pillar: Pillar) => {
    const b = of(pillar);
    return b && b.value !== null
      ? `${PILLAR_LABELS[pillar]}: ${t('dashboard.outOf100', { value: b.value })}, ${t('dashboard.balanceDays', { count: b.days })}`
      : `${PILLAR_LABELS[pillar]}: ${t('dashboard.noData')}`;
  };
  const toggle = (pillar: Pillar) => {
    playHaptic('pillar');
    setSelected((cur) => (cur === pillar ? null : pillar));
  };
  const open = selected === null ? undefined : of(selected);
  const zone = ZONES.find((z) => z.pillar === selected);

  const half = (
    <>
      {NEUTRAL.map((d) => (
        <Path key={d} d={d} fill={withAlpha(colors.ink, 0.14)} />
      ))}
      {(Object.keys(HALF) as (keyof typeof HALF)[]).map((pillar) =>
        HALF[pillar].map((d) => (
          <Path key={d} d={d} fill={fill(pillar)} opacity={shade(pillar)} stroke={edge(pillar)} strokeWidth={1.2} />
        )),
      )}
    </>
  );

  return (
    <View>
      <View style={[styles.row, stacked && styles.rowStacked]}>
        {/* The figure has no left or right meaning: it never mirrors. */}
        <View style={styles.figure}>
          <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
            <Ellipse cx={80} cy={26} rx={17} ry={21} fill={fill('work')} opacity={shade('work')} stroke={edge('work')} strokeWidth={1.2} />
            <G>{half}</G>
            <G transform={`translate(${W}, 0) scale(-1, 1)`}>{half}</G>
          </Svg>
          {/* For touch and mouse only: the rows are the accessible controls. */}
          {ZONES.map((z) =>
            z.rects.map((r, i) => (
              <Pressable
                key={`${z.pillar}${i}`}
                testID={i === 0 ? `balance-map-${z.pillar}` : undefined}
                aria-hidden
                importantForAccessibility="no-hide-descendants"
                // react-native-web's Pressable ignores `focusable`.
                tabIndex={-1}
                onPress={() => toggle(z.pillar)}
                style={{ position: 'absolute', left: r.x, top: r.y, width: r.w, height: r.h }}
              />
            )),
          )}
          {selected !== null && zone ? (
            <ChartTooltip
              key={selected}
              title={PILLAR_LABELS[selected]}
              note={t('dashboard.balanceDays', { count: open?.days ?? 0 })}
              value={open && open.value !== null ? t('dashboard.outOf100', { value: open.value }) : t('dashboard.noData')}
              center={W / 2}
              top={zone.tipY}
              maxWidth={W}
            />
          ) : null}
        </View>
        <View style={stacked ? styles.listStacked : styles.list}>
          {ROWS.map((pillar) => {
            const value = of(pillar)?.value ?? null;
            return (
              <Pressable
                key={pillar}
                accessibilityRole="button"
                accessibilityLabel={say(pillar)}
                accessibilityState={{ selected: selected === pillar }}
                aria-pressed={selected === pillar}
                onPress={() => toggle(pillar)}
                style={[styles.item, compact && !stacked && styles.itemCompact, selected === pillar && styles.itemOn]}
              >
                <View style={[styles.dot, { backgroundColor: fill(pillar) }]} />
                {compact && !stacked ? null : <PillarGlyph pillar={pillar} size={16} />}
                <Txt variant="caption" color={colors.ink} numberOfLines={1} style={styles.name}>
                  {PILLAR_LABELS[pillar]}
                </Txt>
                <Txt variant="bodySemi" style={styles.value}>
                  {value === null ? '-' : `${value}`}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={styles.legend} aria-hidden importantForAccessibility="no-hide-descendants">
        <Txt variant="caption" color={colors.inkFaint}>
          {t('dashboard.low')}
        </Txt>
        <View style={styles.scale}>
          <Svg width="100%" height={6}>
            <Defs>
              <LinearGradient id={`heat${heatScale()[0].slice(1)}`} x1="0" y1="0" x2="1" y2="0">
                {heatScale().map((c, i, all) => (
                  <Stop key={c} offset={`${i / (all.length - 1)}`} stopColor={c} />
                ))}
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width="100%" height={6} rx={3} fill={`url(#heat${heatScale()[0].slice(1)})`} />
          </Svg>
        </View>
        <Txt variant="caption" color={colors.inkFaint}>
          {t('dashboard.high')}
        </Txt>
      </View>
    </View>
  );
});

const styles = themed(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md },
    figure: { width: W, height: H, direction: 'ltr' },
    list: { flex: 1, minWidth: 0, maxWidth: 260 },
    item: {
      minHeight: layout.touch,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs + 2,
      paddingHorizontal: spacing.xs + 2,
      borderRadius: radius.sm,
    },
    itemCompact: { paddingHorizontal: 2 },
    rowStacked: { flexDirection: 'column' },
    listStacked: { alignSelf: 'stretch' },
    itemOn: { backgroundColor: withAlpha(colors.ink, 0.08) },
    dot: { width: 8, height: 8, borderRadius: 4 },
    name: { flex: 1, minWidth: 0 },
    value: { fontVariant: ['tabular-nums'] },
    // Cool to hot reads left to right, like the charts.
    legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md, direction: 'ltr' },
    scale: { flex: 1, height: 6 },
  }),
);

export default BalanceMap;
