import React from 'react';
import { StyleSheet, Text, TextProps, TextStyle, type StyleProp } from 'react-native';
import { useTranslation } from 'react-i18next';
import { arabicFontFor } from '../theme/fonts';
import { colors, fonts, isDarkPalette, softType, themed, withAlpha } from '../theme/tokens';
import {
  ARABIC_LINE,
  frenchSpaces,
  META_ALPHA,
  META_ALPHA_HORIZON,
  TYPE,
  type TxtVariant,
} from '../theme/type';
import { useTheme } from '../theme/useTheme';

export type { TxtVariant };

export interface TxtProps extends TextProps {
  variant?: TxtVariant;
  color?: string;
  align?: TextStyle['textAlign'];
  children: React.ReactNode;
}

function variantColor(variant: TxtVariant): string {
  if (variant === 'caption' || variant === 'label') return colors.inkSoft;
  if (variant !== 'meta') return colors.ink;
  if (!isDarkPalette()) return colors.inkSoft;
  return withAlpha(colors.ink, colors.horizon ? META_ALPHA_HORIZON : META_ALPHA);
}

const variantStyles = themed(() => {
  const soft = softType();
  const styles = {} as Record<TxtVariant, TextStyle>;
  for (const variant of Object.keys(TYPE) as TxtVariant[]) {
    const step = TYPE[variant];
    styles[variant] = {
      fontFamily: fonts[soft ? step.font : step.zineFont ?? step.font],
      fontSize: step.size,
      lineHeight: step.line,
      letterSpacing: step.tracking,
      textTransform: step.upper ? 'uppercase' : undefined,
      fontVariant: step.tabular ? ['tabular-nums'] : undefined,
      color: variantColor(variant),
    };
  }
  return styles;
});

const ARABIC_LETTER = /[\u0600-\u06FF]/;

const isPlainNumber = (children: React.ReactNode): boolean =>
  React.Children.toArray(children).every(
    (child) => typeof child !== 'object' && !ARABIC_LETTER.test(String(child)),
  );

/**
 * Arabic: Cairo at the same weight, taller lines, and no letter spacing,
 * which would break the joins between letters. Reads the final style, so a
 * size set by the caller gets its room too.
 */
function arabicStyle(composed: StyleProp<TextStyle>): TextStyle {
  const { fontFamily, fontSize = TYPE.body.size, lineHeight = 0 } = StyleSheet.flatten(composed);
  return {
    fontFamily: arabicFontFor(fontFamily, fontSize),
    lineHeight: Math.max(lineHeight, Math.ceil(fontSize * ARABIC_LINE)),
    letterSpacing: 0,
  };
}

const frenchNode = (node: React.ReactNode): React.ReactNode =>
  typeof node === 'string' ? frenchSpaces(node) : node;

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
  const step = TYPE[variant];
  const composed = [
    variantStyles[variant],
    color ? { color } : null,
    align ? { textAlign: align } : null,
    style,
  ];
  // The Arabic app writes Western digits, so a big number keeps Inter Light:
  // Cairo has no matching thin weight in the bundle.
  const arabic =
    i18n.language === 'ar' && !(step.tabular && isPlainNumber(children))
      ? arabicStyle(composed)
      : null;
  let content = children;
  if (i18n.language === 'fr') {
    content = Array.isArray(children) ? children.map(frenchNode) : frenchNode(children);
  }
  return (
    <Text
      style={[...composed, arabic]}
      maxFontSizeMultiplier={step.maxScale}
      {...rest}
    >
      {content}
    </Text>
  );
}

export default Txt;
