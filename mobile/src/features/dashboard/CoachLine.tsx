import { useQueryClient } from '@tanstack/react-query';
import React, { memo, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { SparklesGlyph } from '../../components/icons';
import Txt from '../../components/Txt';
import { useAppSelector } from '../../store/hooks';
import { selectActiveCount, selectDoneCount, selectPillarProgress } from '../../store/selectors/today';
import { accentInk, colors, layout, PILLARS, spacing, themed } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import { todayInTimezone } from '../analytics/yearHeatmap';
import { coachLine, useCoachSays } from './coachSays';
import { useQuestsStatus } from './useDashboard';

/** One line from the Future Self; a tap opens the coach with a first question. */
export const CoachLine = memo(function CoachLine({ onOpen }: { onOpen: (prompt?: string) => void }) {
  useTheme();
  const { t, i18n } = useTranslation();
  const userId = useAppSelector((state) => state.auth.userId);
  const date = todayInTimezone(useAppSelector((state) => state.user.profile?.timezone));
  const done = useAppSelector(selectDoneCount);
  const total = useAppSelector(selectActiveCount);
  const pillars = useAppSelector(selectPillarProgress);
  const ready = useQuestsStatus() === 'ready';
  const says = useCoachSays(userId, date, i18n.language, ready);

  const queryClient = useQueryClient();
  const replying = useAppSelector((state) => state.chat.sending);
  const wasReplying = useRef(replying);
  useEffect(() => {
    if (wasReplying.current && !replying) void queryClient.invalidateQueries({ queryKey: ['coachLine'] });
    wasReplying.current = replying;
  }, [replying, queryClient]);

  const line = ready ? coachLine({ done, total, openPillars: PILLARS.filter((p) => pillars[p].done < pillars[p].total), says }) : null;
  if (!line) return null;
  const text =
    'care' in line
      ? t(line.care)
      : [t(line.count, { done: line.done, total: line.total }), line.line ?? (line.next && t(line.next))].filter(Boolean).join(' ');
  const prompt =
    'care' in line || !line.pillar ? undefined : t('dashboard.coach.ask', { pillar: t(`dashboard.pillarThe.${line.pillar}`) });
  return (
    <Pressable
      testID="today-coach-line"
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityHint={t('dashboard.coach.open')}
      onPress={() => onOpen(prompt)}
      style={styles.row}
    >
      <View style={styles.glyph}>
        <SparklesGlyph size={16} color={accentInk()} />
      </View>
      <Txt variant="body" color={colors.ink} style={styles.text}>
        {text}
      </Txt>
    </Pressable>
  );
});

const styles = themed(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: layout.touch, paddingVertical: spacing.sm },
    glyph: { width: 16 },
    text: { flex: 1 },
  }),
);

export default CoachLine;
