// InsightHeadline: one human sentence that says what the numbers mean, with
// its key phrase in the accent color. The phrase is marked <a>...</a> inside
// the translation (see lib/accentText).

import React, { memo } from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import { parseAccent, plainText } from '../lib/accentText';
import { colors } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import Txt from './Txt';

export interface InsightHeadlineProps {
  /** The sentence, with <a>key phrase</a> around the part to highlight. */
  text: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
}

export const InsightHeadline = memo(function InsightHeadline({ text, style, testID }: InsightHeadlineProps) {
  useTheme();
  return (
    <Txt
      testID={testID}
      variant="headline"
      accessibilityRole="header"
      accessibilityLabel={plainText(text)}
      style={style}
    >
      {parseAccent(text).map((span, i) =>
        span.accent ? (
          <Txt key={i} variant="headline" color={colors.accent}>
            {span.text}
          </Txt>
        ) : (
          span.text
        ),
      )}
    </Txt>
  );
});

export default InsightHeadline;
