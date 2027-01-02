// Shared progress bar: members done / members in the party. Every
// member renders it from the same realtime-refreshed party state, so a
// tap on one phone moves the bar on all of them.

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSharedValue, withTiming } from 'react-native-reanimated';
import SlideFill from '../../../components/SlideFill';
import Txt from '../../../components/Txt';
import { DURATION } from '../../../lib/motion';
import { easeStandard } from '../../../lib/motionRecipes';
import { radius, spacing, withAlpha } from '../../../theme/tokens';
import { useTheme } from '../../../theme/useTheme';

export interface PartyProgressBarProps {
  done: number;
  total: number;
  color: string;
  complete: boolean;
}

export function PartyProgressBar({ done, total, color, complete }: PartyProgressBarProps) {
  useTheme();
  const { t } = useTranslation();
  const ratio = total === 0 ? 0 : Math.min(1, done / total);
  const progress = useSharedValue(ratio);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    // With reduced motion Reanimated jumps to the end by itself.
    progress.value = withTiming(ratio, { duration: DURATION.max, easing: easeStandard });
  }, [ratio, progress]);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('friends.partyProgressA11y', { done, total })}
      accessibilityValue={{ min: 0, max: total, now: done }}
    >
      <View style={styles.labels}>
        <Txt variant="meta" style={styles.label}>
          {complete ? t('friends.partyComplete') : t('friends.partyProgress')}
        </Txt>
        <Txt variant="heading">{`${done}/${total}`}</Txt>
      </View>
      <View
        style={[styles.track, { backgroundColor: withAlpha(color, 0.18) }]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      >
        {width > 0 ? <SlideFill progress={progress} width={width} style={[styles.fill, { backgroundColor: color }]} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  labels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  label: {
    flexShrink: 1,
  },
  track: {
    height: 10,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  fill: {
    width: '100%',
    height: '100%',
    borderRadius: radius.pill,
  },
});

export default PartyProgressBar;
