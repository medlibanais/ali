// Loading, empty and error faces of the dashboard cards. Each skeleton has
// the size of the card it stands for, so nothing jumps when data lands.

import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { borderWidth, colors, layout, radius, spacing, themed, withAlpha } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import Button from './Button';
import GlassCard, { BentoRow } from './GlassCard';
import Skeleton, { SkeletonCircle, SkeletonGroup } from './Skeleton';
import Txt from './Txt';

/** In place of a CardHeader: the title, the chip and the big number. */
export function CardHeaderSkeleton({ chip = true, value = true }: { chip?: boolean; value?: boolean }) {
  return (
    <View style={styles.header}>
      <View style={styles.headerTop}>
        <Skeleton height={9} width="38%" borderRadius={radius.xs} />
        {chip ? <Skeleton height={20} width={56} borderRadius={radius.pill} /> : null}
      </View>
      {value ? <Skeleton height={34} width={92} borderRadius={radius.xs} style={styles.number} /> : null}
    </View>
  );
}

export function StatTileSkeleton() {
  return (
    <GlassCard variant="stat" style={styles.half}>
      <CardHeaderSkeleton chip={false} />
      <Skeleton height={44} borderRadius={radius.xs} />
      <Skeleton height={9} width="70%" borderRadius={radius.xs} style={styles.caption} />
    </GlassCard>
  );
}

export function StatRowSkeleton() {
  return (
    <BentoRow>
      <StatTileSkeleton />
      <StatTileSkeleton />
    </BentoRow>
  );
}

const AXIS = 20;

/** Inside a chart card, in place of the chart: gridlines, a thin line or bars, and the axis labels. */
export function ChartSkeleton({ height, bars }: { height: number; /** How many bars; none draws a line. */ bars?: number }) {
  useTheme();
  const plot = height - AXIS;
  return (
    <View style={{ height }}>
      <View style={[styles.plot, { height: plot }]}>
        {(bars ? [2] : [0, 1, 2]).map((i) => (
          <View key={i} style={styles.grid} />
        ))}
        {bars ? (
          <View style={styles.bars}>
            {[0.5, 0.75, 0.4, 0.9, 0.6, 0.8, 0.65, 0.7].slice(0, bars).map((h, i) => (
              <View key={i} style={styles.bar}>
                <Skeleton height={Math.round(plot * h)} borderRadius={4} />
              </View>
            ))}
          </View>
        ) : (
          <Skeleton height={3} borderRadius={radius.pill} style={{ position: 'absolute', top: Math.round(plot * 0.3) }} />
        )}
      </View>
      <View style={styles.axis}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} height={8} width={34} borderRadius={radius.xs} />
        ))}
      </View>
    </View>
  );
}

export function BalanceMapSkeleton() {
  return (
    <View style={styles.map}>
      <View style={styles.figures}>
        {[0, 1].map((i) => (
          <View key={i} style={styles.figure}>
            <SkeletonCircle size={38} />
            <Skeleton width={78} height={112} borderRadius={radius.md} style={styles.part} />
            <Skeleton width={62} height={150} borderRadius={radius.md} style={styles.part} />
          </View>
        ))}
      </View>
      <View style={styles.list}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} height={16} style={styles.line} />
        ))}
      </View>
    </View>
  );
}

export function ListCardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <View>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={18} width={i === rows - 1 ? '60%' : '90%'} style={styles.line} />
      ))}
    </View>
  );
}

/** The top of Insights while the 60-day history loads. */
export function InsightsBoardSkeleton() {
  const { t } = useTranslation();
  return (
    <SkeletonGroup accessibilityLabel={t('skeletons.loadingYourInsights')} style={styles.board}>
      <Skeleton height={28} width="92%" />
      <Skeleton height={28} width="58%" />
      <GlassCard>
        <CardHeaderSkeleton />
        <BalanceMapSkeleton />
      </GlassCard>
      <GlassCard>
        <CardHeaderSkeleton />
        <ChartSkeleton height={190} />
      </GlassCard>
      <GlassCard>
        <CardHeaderSkeleton />
        <ChartSkeleton height={176} bars={8} />
      </GlassCard>
    </SkeletonGroup>
  );
}

export function CardError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  useTheme();
  return (
    <View style={styles.state} accessibilityLiveRegion="polite">
      <Txt variant="body" color={colors.ink} align="center" style={styles.stateText}>
        {t('dashboard.loadFailed')}
      </Txt>
      <Button variant="ghost" title={t('common.retry')} onPress={onRetry} />
    </View>
  );
}

export function CardEmpty({ text }: { text: string }) {
  useTheme();
  return (
    <View style={styles.state}>
      <Txt variant="body" color={colors.ink} align="center" style={styles.stateText}>
        {text}
      </Txt>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    half: { flex: 1 },
    header: { marginBottom: spacing.md },
    headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 21 },
    // With its margins as tall as the line of the number it stands for.
    number: { marginTop: spacing.xs + 8, marginBottom: 8 },
    caption: { marginTop: spacing.md },
    plot: { justifyContent: 'space-between' },
    grid: { height: borderWidth.hairline, backgroundColor: withAlpha(colors.ink, 0.08) },
    bars: {
      ...StyleSheet.absoluteFillObject,
      flexDirection: 'row',
      alignItems: 'flex-end',
    },
    // 84% of its slot, like the real bars.
    bar: { flex: 1, paddingHorizontal: '1%' },
    axis: { height: AXIS, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
    map: { gap: spacing.sm },
    figures: { flexDirection: 'row', justifyContent: 'center', height: 334 },
    figure: { width: 148, alignItems: 'center', justifyContent: 'center' },
    part: { marginTop: spacing.sm },
    list: { alignSelf: 'stretch' },
    line: { marginVertical: spacing.sm },
    board: { gap: layout.gap },
    state: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.lg, minHeight: 120 },
    stateText: { maxWidth: 280 },
  }),
);
