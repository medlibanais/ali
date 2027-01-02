// FloatingDock: the tab bar as a centered glass pill. Each tab is a round
// 44 px icon button; the active one opens into a pill with its name, and the
// highlight slides between tabs. It leaves while the page scrolls down and
// comes back on the way up, moved by transform only: the space screens keep
// free for it never changes. Same routes and events as the standard tab
// bar, so tab listeners (haptics, the avatar flight to Profile) keep working.

import React, { useCallback, useContext, useEffect, useState } from 'react';
import { BottomTabBarHeightCallbackContext, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { CommonActions } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { dockHide, dockSlide, easeStandard } from '../lib/motionRecipes';
import { useDockBlur } from '../lib/useDockBlur';
import { playTo } from '../lib/useReveal';
import { borderWidth, colors, glassColors, layout, radius, spacing, themed, withAlpha } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import Glass from './Glass';
import { dockScroll } from './Screen';
import Txt from './Txt';

export type DockIcon = (props: { color: string; size: number }) => React.ReactElement;

export interface FloatingDockProps extends BottomTabBarProps {
  icons: Record<string, DockIcon>;
}

const ITEM = layout.touch;
const GAP = spacing.xs;
const PAD = (layout.dockHeight - ITEM) / 2;

function useSlide(target: number): SharedValue<number> {
  const reduceMotion = useReducedMotion();
  const value = useSharedValue(target);
  useEffect(() => {
    value.value = playTo(target, dockSlide, reduceMotion ? 'reduced' : 'first');
  }, [target, reduceMotion, value]);
  return value;
}

/** True while a screen reader runs: its user cannot see where the dock went. */
function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((enabled) => live && setOn(enabled))
      .catch(() => undefined);
    const listener = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      live = false;
      listener?.remove();
    };
  }, []);
  // The browser cannot tell, and always answers yes.
  return Platform.OS !== 'web' && on;
}

/** 0 = the dock is there, 1 = gone. Follows the scroll of the open tab. */
function useHiding(tabKey: string): { hidden: SharedValue<number>; show: () => void } {
  const reduceMotion = useReducedMotion();
  const keep = useScreenReader();
  const hidden = useSharedValue(0);
  const { duration } = dockHide[reduceMotion ? 'reduced' : 'first'];
  const show = useCallback(() => {
    dockScroll.value = { offset: 0, direction: 0 };
  }, []);
  // Quests and Coach have their own lists and never report a scroll.
  useEffect(show, [tabKey, show]);
  useAnimatedReaction(
    () => (!keep && dockScroll.value.direction === 1 ? 1 : 0),
    (target, last) => {
      if (target === last) return;
      hidden.value = withTiming(target, { duration, easing: easeStandard, reduceMotion: ReduceMotion.Never });
    },
    [keep, duration],
  );
  return { hidden, show };
}

function DockItem({
  testID,
  label,
  labelWidth,
  Icon,
  focused,
  onPress,
  onLongPress,
  onFocus,
}: {
  testID: string;
  label: string;
  labelWidth: number;
  Icon: DockIcon;
  focused: boolean;
  onPress: () => void;
  onLongPress: () => void;
  onFocus: () => void;
}) {
  const width = useSlide(focused ? ITEM + labelWidth : ITEM);
  const shown = useSlide(focused ? 1 : 0);
  const itemStyle = useAnimatedStyle(() => ({ width: width.value }));
  const labelStyle = useAnimatedStyle(() => ({ opacity: shown.value }));
  return (
    <Animated.View style={[styles.item, itemStyle]}>
      <Pressable
        testID={testID}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: focused }}
        aria-selected={focused}
        onPress={onPress}
        onLongPress={onLongPress}
        onFocus={onFocus}
        style={styles.press}
      >
        <View style={styles.icon}>
          <Icon color={focused ? colors.onAccent : colors.inkSoft} size={22} />
        </View>
        <Animated.View style={[styles.shown, { width: labelWidth + spacing.xs }, labelStyle]}>
          <Txt variant="bodySemi" color={colors.onAccent} style={styles.label} numberOfLines={1} maxFontSizeMultiplier={1.05}>
            {label}
          </Txt>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

export function FloatingDock({ state, descriptors, navigation, insets, icons }: FloatingDockProps) {
  useTheme();
  const { i18n } = useTranslation();
  const rtl = i18n.dir(i18n.language) === 'rtl';
  const [widths, setWidths] = useState<Record<string, number>>({});

  // Screens pad their content by this much (Screen adds the safe area).
  const reportHeight = useContext(BottomTabBarHeightCallbackContext);
  useEffect(() => {
    reportHeight?.(layout.dockHeight + layout.dockBottom);
  }, [reportHeight]);

  const labelOf = (key: string, name: string) => descriptors[key].options.title ?? name;
  const active = state.routes[state.index];
  // On a narrow phone a long name is cut short instead of pushing the dock
  // past the edges.
  const { width: screenWidth } = useWindowDimensions();
  const count = state.routes.length;
  const space = screenWidth - 2 * spacing.xs - 2 * PAD - 2 - count * ITEM;
  // Before that, the icons move together. Same gap on every tab, or the dock
  // would jump.
  const gap = space - (count - 1) * GAP >= Math.max(0, ...Object.values(widths)) ? GAP : 0;
  const room = space - (count - 1) * gap;
  const widthOf = (label: string) => Math.min(widths[label] ?? 0, Math.max(0, room));
  const activeLabel = labelOf(active.key, active.name);
  const blur = useDockBlur();
  const reduceMotion = useReducedMotion();
  const { hidden, show } = useHiding(active.key);
  // Far enough to take the glow of the active tab along.
  const away = layout.dockHeight + layout.dockBottom + insets.bottom + spacing.lg;
  const hideStyle = useAnimatedStyle(() =>
    reduceMotion
      ? // No slide: fade, then step aside so nothing invisible can be tapped.
        { opacity: 1 - hidden.value, transform: [{ translateY: hidden.value === 1 ? away : 0 }] }
      : { opacity: 1, transform: [{ translateY: hidden.value * away }] },
  );
  const offset = useSlide(PAD + state.index * (ITEM + gap));
  const pillWidth = useSlide(ITEM + widthOf(activeLabel));
  const pillStyle = useAnimatedStyle(() =>
    rtl ? { right: offset.value, width: pillWidth.value } : { left: offset.value, width: pillWidth.value },
  );

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: layout.dockBottom + insets.bottom }]}>
      {/* Off-screen copies of the labels: their real width in this font and
          language is what the active item opens to. */}
      <View style={styles.clip} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
        <View style={styles.measure}>
        {state.routes.map((route) => {
          const label = labelOf(route.key, route.name);
          return (
            <View
              key={route.key}
              style={styles.measured}
              onLayout={(e) => {
                const w = Math.ceil(e.nativeEvent.layout.width);
                setWidths((cur) => (cur[label] === w ? cur : { ...cur, [label]: w }));
              }}
            >
              <Txt variant="bodySemi" style={styles.label}>
                {label}
              </Txt>
            </View>
          );
        })}
        </View>
      </View>
      <Animated.View style={[styles.dock, { gap }, hideStyle]} accessibilityRole="tablist">
        {/* Without blur the page shows through sharply: a denser tint keeps
            the icons readable. */}
        <Glass
          style={styles.glass}
          intensity={60}
          tint={Platform.OS !== 'android' || blur ? 0.5 : 0.86}
          androidBlur={blur}
        />
        <Animated.View pointerEvents="none" style={[styles.pill, pillStyle]} />
        {state.routes.map((route, index) => {
          const focused = index === state.index;
          const label = labelOf(route.key, route.name);
          return (
            <DockItem
              key={route.key}
              testID={`tab-${route.name}`}
              onFocus={show}
              label={label}
              labelWidth={widthOf(label)}
              Icon={icons[route.name]}
              focused={focused}
              onPress={() => {
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) {
                  navigation.dispatch({ ...CommonActions.navigate({ name: route.name, merge: true }), target: state.key });
                }
              }}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
      </Animated.View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
    dock: {
      flexDirection: 'row',
      alignItems: 'center',
      height: layout.dockHeight,
      paddingHorizontal: PAD,
      borderRadius: radius.pill,
      borderWidth: borderWidth.hairline,
      borderColor: colors.glass ? glassColors().border : colors.outline ?? colors.line,
    },
    glass: { ...StyleSheet.absoluteFillObject, borderRadius: radius.pill },
    pill: {
      position: 'absolute',
      top: PAD - borderWidth.hairline,
      height: ITEM,
      borderRadius: radius.pill,
      backgroundColor: colors.accent,
      shadowColor: colors.accent,
      shadowOpacity: 0.4,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 2 },
    },
    item: { height: ITEM, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: withAlpha(colors.ink, 0) },
    press: {
      flexDirection: 'row',
      alignItems: 'center',
      height: ITEM,
      // `item` clips the browser's focus ring, so draw it inside the button.
      // Without its own clip, the ring would stretch around the hidden label.
      ...(Platform.OS === 'web'
        ? ({ borderRadius: radius.pill, overflow: 'hidden', outlineOffset: -3 } as ViewStyle)
        : null),
    },
    icon: { width: ITEM, height: ITEM, alignItems: 'center', justifyContent: 'center' },
    label: { fontSize: 14, lineHeight: 20 },
    // The icon has air around it, so the name can start a little earlier.
    shown: { marginStart: -spacing.xs, paddingEnd: spacing.sm },
    // Clipped to nothing, so the long row never widens the page on web.
    clip: { position: 'absolute', width: 0, height: 0, overflow: 'hidden' },
    measure: { position: 'absolute', flexDirection: 'row', width: 1200, left: 0, top: 0 },
    measured: { paddingEnd: spacing.sm },
  }),
);

export default FloatingDock;
