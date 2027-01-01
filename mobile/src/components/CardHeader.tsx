// CardHeader: the top of a dashboard card. A tiny title with an outlined chip
// at the end, and below it one big thin number with its unit.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { borderWidth, colors, radius, spacing, themed, withAlpha } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import Txt from './Txt';

export interface CardHeaderProps {
  title: string;
  /** One short word or date. */
  chip?: string;
  /** Already formatted text, or an element that draws the number itself. */
  value?: string | React.ReactElement | null;
  /** Small word after the number. Not shown without a value. */
  unit?: string;
  /** One short quiet line. */
  note?: string;
  /** Shown in place of the chip. */
  right?: React.ReactNode;
  testID?: string;
}

export function CardHeader({ title, chip, value, unit, note, right, testID }: CardHeaderProps) {
  useTheme();
  return (
    <View testID={testID} style={styles.header}>
      <View style={styles.top}>
        <View style={styles.title}>
          <Txt variant="meta" accessibilityRole="header" numberOfLines={2}>
            {title}
          </Txt>
        </View>
        {right ??
          (chip ? (
            <View style={styles.chip}>
              <Txt variant="caption" color={colors.ink} numberOfLines={1} style={styles.chipText}>
                {chip}
              </Txt>
            </View>
          ) : null)}
      </View>
      {value ? (
        <View style={styles.number}>
          {typeof value === 'string' ? (
            // Shrinks before it cuts: half a number would be a wrong number.
            <Txt variant="stat" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={styles.value}>
              {value}
            </Txt>
          ) : (
            value
          )}
          {unit ? (
            <Txt variant="caption" numberOfLines={1} style={styles.unit}>
              {unit}
            </Txt>
          ) : null}
        </View>
      ) : null}
      {note ? (
        <View style={styles.note}>
          <Txt variant="caption" numberOfLines={2}>
            {note}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    header: { marginBottom: spacing.md },
    top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
    // Hugs its text, so a title that starts with a digit stays on the start
    // side in Arabic. The padding lines it up with the chip's text.
    title: { flex: 1, minWidth: 0, alignItems: 'flex-start', paddingTop: 3 },
    chip: {
      flexShrink: 0,
      maxWidth: '68%',
      borderRadius: radius.pill,
      borderWidth: borderWidth.hairline,
      borderColor: withAlpha(colors.ink, 0.24),
      paddingHorizontal: spacing.sm + 1,
      paddingVertical: 2,
    },
    chipText: { fontSize: 11, lineHeight: 15 },
    // A unit that does not fit beside the number moves below it.
    number: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: spacing.xs + 2, marginTop: spacing.xs },
    value: { flexShrink: 1 },
    unit: { flexShrink: 1 },
    note: { alignItems: 'flex-start', marginTop: 2 },
  }),
);

export default CardHeader;
