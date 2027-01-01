// A dashboard card with a tiny label, an optional value on the right and a
// chart (or its loading, empty or error face) underneath.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { CardEmpty, CardError } from '../../components/CardStates';
import GlassCard from '../../components/GlassCard';
import Txt from '../../components/Txt';
import { appLocale } from '../../i18n';
import { spacing } from '../../theme/tokens';

export interface ChartCardProps {
  label: string;
  hint?: string;
  right?: React.ReactNode;
  status: 'loading' | 'error' | 'ready';
  skeleton: React.ReactNode;
  /** Shown instead of the chart when there is nothing to draw. */
  empty?: string | null;
  onRetry: () => void;
  children: React.ReactNode;
  testID?: string;
}

export function ChartCard({ label, hint, right, status, skeleton, empty, onRetry, children, testID }: ChartCardProps) {
  return (
    <GlassCard testID={testID}>
      <View style={styles.head}>
        <View style={styles.titles}>
          <Txt variant="meta" accessibilityRole="header">
            {label}
          </Txt>
          {hint ? <Txt variant="caption">{hint}</Txt> : null}
        </View>
        {right}
      </View>
      {status === 'loading' ? skeleton : status === 'error' ? <CardError onRetry={onRetry} /> : empty ? <CardEmpty text={empty} /> : children}
    </GlassCard>
  );
}

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);

export const weekdayShort = (iso: string): string =>
  at(iso).toLocaleDateString(appLocale(), { weekday: 'short', timeZone: 'UTC' });

export const dayMonth = (iso: string): string =>
  at(iso).toLocaleDateString(appLocale(), { day: 'numeric', month: 'short', timeZone: 'UTC' });

export const dayTitle = (iso: string): string =>
  at(iso).toLocaleDateString(appLocale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md, marginBottom: spacing.md },
  // Each line hugs its text, so one that starts with a digit stays on the start side in Arabic.
  titles: { flex: 1, minWidth: 0, gap: 2, alignItems: 'flex-start' },
});

export default ChartCard;
