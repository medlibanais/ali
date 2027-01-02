// The mark of demo mode, above every screen. Tapping it leaves the demo.

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Txt from '../../components/Txt';
import { goldInk, borderWidth, colors, glassColors, layout, radius, spacing, themed } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import { useDemo } from './useDemo';

export function DemoBadge() {
  useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { active, stop } = useDemo();
  if (!active) return null;
  return (
    <View pointerEvents="box-none" style={[styles.layer, { top: insets.top }]}>
      <Pressable
        testID="demo-badge"
        accessibilityRole="button"
        accessibilityLabel={t('demo.leaveA11y')}
        onPress={stop}
        style={styles.target}
      >
        <View style={styles.pill}>
          <Txt variant="label" color={goldInk()}>
            {t('demo.badge')}
          </Txt>
        </View>
      </Pressable>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    layer: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 900, elevation: 900 },
    target: { minWidth: layout.touch, minHeight: layout.touch, alignItems: 'center' },
    pill: {
      marginTop: 2,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: 2,
      borderRadius: radius.pill,
      borderWidth: borderWidth.hairline,
      borderColor: goldInk(),
      backgroundColor: glassColors().tooltip,
    },
  }),
);

export default DemoBadge;
