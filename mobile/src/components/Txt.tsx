import React from 'react';
import { StyleSheet, Text, TextProps, TextStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { arabicFontFor } from '../theme/fonts';
import { colors, fonts, isDarkPalette, softType, themed, withAlpha } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

export type TxtVariant =
  | 'display'
  | 'title'
  | 'headline'
  | 'stat'
  | 'meta'
  | 'heading'
  | 'body'
  | 'bodySemi'
  | 'label'
  | 'caption';

export interface TxtProps extends TextProps {
  variant?: TxtVariant;
  color?: string;
  align?: TextStyle['textAlign'];
  children: React.ReactNode;
}

// Titles of the 'soft' themes: sentence case with tight tracking, where the
// others shout in condensed capitals.
const softTitle = (fontSize: number, lineHeight: number): TextStyle => ({
  fontFamily: fonts.bodySemi,
  fontSize,
  lineHeight,
  letterSpacing: -0.6,
  textTransform: 'none',
});

const variantStyles = themed((): Record<TxtVariant, TextStyle> => ({
  display: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    ...(softType() ? softTitle(34, 40) : null),
    color: colors.ink,
  },
  title: {
    fontFamily: fonts.title,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    ...(softType() ? softTitle(28, 34) : null),
    color: colors.ink,
  },
  // The insight sentence on Today and Insights.
  headline: {
    ...softTitle(30, 34),
    color: colors.ink,
  },
  // Big light numbers; fixed-width digits so a counting number stays still.
  stat: {
    fontFamily: fonts.light,
    fontSize: 44,
    lineHeight: 50,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  // Tiny uppercase labels above numbers and charts.
  meta: {
    fontFamily: fonts.caption,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.88,
    textTransform: 'uppercase',
    color: isDarkPalette() ? withAlpha(colors.ink, 0.55) : colors.inkSoft,
  },
  // Section headings use Inter Bold: Anton is reserved for the one
  // uppercase screen title, so each screen has a single loud voice.
  heading: {
    fontFamily: fonts.bold,
    fontSize: 19,
    lineHeight: 25,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  bodySemi: {
    fontFamily: fonts.bodySemi,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  label: {
    fontFamily: softType() ? fonts.bodySemi : fonts.mono,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.inkSoft,
  },
  caption: {
    fontFamily: fonts.caption,
    fontSize: 13,
    lineHeight: 18,
    color: colors.inkSoft,
  },
}));

export function Txt({
  variant = 'body',
  color,
  align,
  style,
  children,
  ...rest
}: TxtProps) {
  useTheme();
  const { i18n } = useTranslation();
  const composed = [
    variantStyles[variant],
    color ? { color } : null,
    align ? { textAlign: align } : null,
    style,
  ];
  // Arabic: swap to Cairo (same weight) and drop letter spacing, which
  // would break the joins between Arabic letters.
  const arabic: TextStyle | null =
    i18n.language === 'ar'
      ? {
          fontFamily: arabicFontFor(
            StyleSheet.flatten(composed).fontFamily,
          ),
          letterSpacing: 0,
        }
      : null;
  return (
    <Text
      style={[...composed, arabic]}
      {...rest}
    >
      {children}
    </Text>
  );
}

export default Txt;
