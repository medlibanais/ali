// StateCard: the empty or error face of a whole section. One sentence, at most
// one quiet line, and one way forward, on glass so it stays readable where the
// sky is brightest. Inside a card, use CardError and CardEmpty instead.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import Button from './Button';
import GlassCard from './GlassCard';
import Txt from './Txt';

interface StateCardBase {
  title: string;
  body?: string;
}

/** An action needs its label, and a label its action. */
export type StateCardProps = StateCardBase &
  ({ action: string; onAction: () => void } | { action?: undefined; onAction?: undefined });

export function StateCard({ title, body, action, onAction }: StateCardProps) {
  useTheme();
  return (
    <GlassCard>
      <View style={styles.state} accessibilityLiveRegion="polite">
        <Txt variant="heading" align="center">
          {title}
        </Txt>
        {body ? (
          <Txt variant="body" color={colors.inkSoft} align="center" style={styles.body}>
            {body}
          </Txt>
        ) : null}
        {action && onAction ? (
          <Button title={action} variant="secondary" compact onPress={onAction} style={styles.action} />
        ) : null}
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  state: { alignItems: 'center', paddingVertical: spacing.lg },
  body: { marginTop: spacing.sm, maxWidth: 300 },
  action: { marginTop: spacing.lg },
});

export default StateCard;
