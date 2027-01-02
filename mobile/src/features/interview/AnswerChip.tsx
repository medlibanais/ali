// AnswerChip: one large, tappable answer in the interview. Taller than the
// shared Chip, see-through like the cards, and it grows with its text.

import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { PillarGlyph } from '../../components/icons';
import { PressableScale } from '../../components/Motion';
import Txt from '../../components/Txt';
import { borderWidth, colors, radius, spacing, themed, withAlpha, type Pillar } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';

export interface AnswerChipProps {
  label: string;
  /** What a screen reader says when the label alone is too short ("3"). */
  spoken?: string;
  selected: boolean;
  onPress: () => void;
  /** radio for one choice, checkbox for several. */
  role: 'radio' | 'checkbox';
  /** Draws the pillar's symbol before the label. */
  pillar?: Pillar;
  /** Shares the row equally with its neighbours. */
  grow?: boolean;
  testID?: string;
}

export function AnswerChip({ label, spoken, selected, onPress, role, pillar, grow = false, testID }: AnswerChipProps) {
  useTheme();
  // react-native-web presses on Space only for buttons (Enter always works).
  const webKeys =
    Platform.OS === 'web'
      ? ({
          onKeyDown: (e: { key: string; repeat?: boolean; preventDefault: () => void }) => {
            if (e.key !== ' ') return;
            e.preventDefault();
            if (!e.repeat) onPress();
          },
        } as object)
      : null;
  return (
    <PressableScale
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={spoken ?? label}
      accessibilityState={{ checked: selected }}
      // The web build ignores accessibilityState.
      aria-checked={selected}
      onPress={onPress}
      outerStyle={grow ? styles.grow : styles.fit}
      style={[styles.chip, grow && styles.tight, selected && styles.selected]}
      {...webKeys}
    >
      {pillar ? <PillarGlyph pillar={pillar} size={20} color={selected ? colors.paper : undefined} /> : null}
      <Txt variant="bodySemi" color={selected ? colors.paper : colors.ink} style={styles.text}>
        {label}
      </Txt>
    </PressableScale>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    fit: { maxWidth: '100%' },
    grow: { flexGrow: 1, flexBasis: 0 },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      minHeight: 52,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radius.pill,
      borderWidth: borderWidth.hairline,
      borderColor: withAlpha(colors.ink, 0.24),
      backgroundColor: withAlpha(colors.ink, 0.06),
    },
    tight: { paddingHorizontal: spacing.xs },
    selected: { backgroundColor: colors.ink, borderColor: colors.ink },
    text: { flexShrink: 1 },
  }),
);

export default AnswerChip;
