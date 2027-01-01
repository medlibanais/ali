// Accordion: a frosted card whose body folds away. Use it for detail that
// supports the main story of a screen but is not needed at first glance.

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutAnimation, Platform, Pressable, StyleSheet, UIManager, View, ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { cardRise } from '../lib/motionRecipes';
import { colors, spacing, themed } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import Card from './Card';
import { ChevronGlyph } from './icons';
import Txt from './Txt';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

/** Call it right before something folds or unfolds. Does nothing with reduced motion. */
export function useFold(): () => void {
  const reduceMotion = useReducedMotion();
  return () => {
    if (reduceMotion) return;
    LayoutAnimation.configureNext(
      LayoutAnimation.create(
        cardRise.first.duration,
        LayoutAnimation.Types.easeInEaseOut,
        LayoutAnimation.Properties.opacity,
      ),
    );
  };
}

export interface AccordionProps {
  title: string;
  /** One line shown under the title while folded, e.g. a key number. */
  summary?: string;
  defaultOpen?: boolean;
  style?: ViewStyle;
  children: React.ReactNode;
}

export function Accordion({ title, summary, defaultOpen = false, style, children }: AccordionProps) {
  useTheme();
  const { i18n } = useTranslation();
  const [open, setOpen] = useState(defaultOpen);
  const fold = useFold();
  // The glyph is mirrored in right-to-left, so it turns the other way.
  const up = open !== (i18n.dir(i18n.language) === 'rtl');
  const toggle = () => {
    fold();
    setOpen((v) => !v);
  };
  return (
    <Card style={style}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        onPress={toggle}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        <View style={styles.headerText}>
          <Txt variant="heading">{title}</Txt>
          {summary && !open ? (
            <Txt variant="caption" color={colors.inkSoft} style={styles.summary} numberOfLines={1}>
              {summary}
            </Txt>
          ) : null}
        </View>
        <View style={up ? styles.turnBack : styles.turn}>
          <ChevronGlyph size={18} color={colors.inkSoft} />
        </View>
      </Pressable>
      {open ? <View style={styles.body}>{children}</View> : null}
    </Card>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 44,
    },
    headerText: {
      flex: 1,
    },
    summary: {
      marginTop: 2,
    },
    turn: {
      transform: [{ rotate: '90deg' }],
    },
    turnBack: {
      transform: [{ rotate: '-90deg' }],
    },
    pressed: {
      opacity: 0.75,
    },
    body: {
      marginTop: spacing.md,
    },
  }),
);

export default Accordion;
