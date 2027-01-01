// A dashboard card: title, chip and one big number, then a chart (or its
// loading, empty or error face).

import React from 'react';
import BigNumber from '../../components/BigNumber';
import CardHeader from '../../components/CardHeader';
import { CardEmpty, CardError } from '../../components/CardStates';
import GlassCard from '../../components/GlassCard';
import Skeleton from '../../components/Skeleton';
import { appLocale } from '../../i18n';

export interface ChartCardProps {
  label: string;
  /** One short word in the corner. */
  chip?: string;
  /** In place of the chip. */
  right?: React.ReactNode;
  /** The big number. Only shown with the chart, never beside an empty text. */
  value?: number | null;
  unit?: string;
  /** Counts the number up once per session under this name. */
  revealKey?: string;
  status: 'loading' | 'error' | 'ready';
  skeleton: React.ReactNode;
  /** Shown instead of the chart when there is nothing to draw. */
  empty?: string | null;
  onRetry: () => void;
  children: React.ReactNode;
  testID?: string;
}

export function ChartCard({ label, chip, right, value, unit, revealKey, status, skeleton, empty, onRetry, children, testID }: ChartCardProps) {
  const shown = status === 'ready' && !empty && value !== undefined && value !== null;
  const number = shown ? (
    <BigNumber value={value} revealKey={revealKey} />
  ) : status === 'loading' && value !== undefined ? (
    <Skeleton height={34} width={92} style={{ marginVertical: 9 }} />
  ) : null;
  return (
    <GlassCard testID={testID}>
      <CardHeader title={label} chip={chip} right={right} value={number} unit={shown ? unit : undefined} />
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

export default ChartCard;
