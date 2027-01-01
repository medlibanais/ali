// Loading, empty and error faces of the dashboard cards. Each skeleton has
// the size of the card it stands for, so nothing jumps when data lands.

import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { colors, layout, radius, spacing } from '../theme/tokens';
import Button from './Button';
import GlassCard, { BentoRow } from './GlassCard';
import Skeleton, { SkeletonCircle, SkeletonGroup } from './Skeleton';
import Txt from './Txt';

export function StatTileSkeleton() {
  return (
    <GlassCard style={styles.half}>
      <Skeleton height={11} width="50%" />
      <SkeletonCircle size={96} style={styles.ring} />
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

/** Inside a chart card, in place of the chart. */
export function ChartSkeleton({ height, bars = false }: { height: number; bars?: boolean }) {
  if (!bars) return <Skeleton height={height} borderRadius={radius.sm} />;
  return (
    <View style={[styles.bars, { height }]}>
      {[0.5, 0.75, 0.4, 0.9, 0.6, 0.8, 0.65].map((h, i) => (
        <Skeleton key={i} height={Math.round((height - 24) * h)} width={22} borderRadius={6} />
      ))}
    </View>
  );
}

export function BalanceMapSkeleton() {
  return (
    <View style={styles.map}>
      <View style={styles.figure}>
        <SkeletonCircle size={42} />
        <Skeleton width={72} height={100} borderRadius={radius.md} style={styles.part} />
        <Skeleton width={62} height={130} borderRadius={radius.md} style={styles.part} />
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
        <BalanceMapSkeleton />
      </GlassCard>
      <GlassCard>
        <ChartSkeleton height={190} />
      </GlassCard>
      <GlassCard>
        <ChartSkeleton height={150} bars />
      </GlassCard>
    </SkeletonGroup>
  );
}

export function CardError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.state}>
      <Txt variant="body" color={colors.inkSoft} align="center">
        {t('dashboard.loadFailed')}
      </Txt>
      <Button variant="ghost" title={t('common.retry')} onPress={onRetry} />
    </View>
  );
}

export function CardEmpty({ text }: { text: string }) {
  return (
    <View style={styles.state}>
      <Txt variant="body" color={colors.inkSoft} align="center">
        {text}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  half: { flex: 1 },
  ring: { alignSelf: 'center', marginTop: spacing.lg },
  bars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  map: { flexDirection: 'row', alignItems: 'center' },
  figure: { width: 160, height: 320, alignItems: 'center', justifyContent: 'center' },
  part: { marginTop: spacing.sm },
  list: { flex: 1 },
  line: { marginVertical: spacing.sm },
  board: { gap: layout.gap },
  state: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.lg, minHeight: 96 },
});
