import React, { createContext, useContext, useImperativeHandle } from 'react';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import {
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  makeMutable,
  useAnimatedRef,
  useAnimatedReaction,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { handleTapCapture } from '../lib/tapOutside';
import { colors, layout, themed } from '../theme/tokens';
import HorizonBackground from './HorizonBackground';
import { useTheme } from '../theme/useTheme';

export interface ScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  contentStyle?: ViewStyle;
  keyboardAvoiding?: boolean;
  refreshControl?: React.ReactElement;
  /** Stable id for end-to-end tests; set on the scroll view when `scroll`. */
  testID?: string;
  /** Lets the screen move its own scroll view. */
  scroller?: React.RefObject<ScreenScroller>;
}

export interface ScreenScroller {
  /** Scrolls this many px further down. */
  scrollBy: (distance: number) => void;
}

const ScreenScrollContext = createContext<SharedValue<number> | null>(null);

/**
 * Scroll offset in px of the Screen around this component, for UI-thread
 * styles. Stays 0 on a Screen without `scroll`. Only works in components
 * rendered inside <Screen>, not in the one that renders it.
 */
export function useScreenScroll(): SharedValue<number> {
  const still = useSharedValue(0);
  return useContext(ScreenScrollContext) ?? still;
}

export interface DockScroll {
  offset: number;
  /** 1 scrolling down, -1 scrolling up, 0 at the top. */
  direction: -1 | 0 | 1;
}

/**
 * Last scroll of a tab screen, for the dock to read in a worklet. Screens
 * with their own list do not write here, so the dock must set it back to
 * `{ offset: 0, direction: 0 }` when it mounts and when the tab changes.
 */
export const dockScroll: SharedValue<DockScroll> = makeMutable<DockScroll>({ offset: 0, direction: 0 });

/** Travel in px one way before the direction flips, so a resting thumb does not flicker the dock. */
const TURN = 8;

/** The next direction, given the offset and the distance moved since the last turn. */
export function dockDirection(
  current: DockScroll['direction'],
  offset: number,
  travel: number,
): DockScroll['direction'] {
  'worklet';
  if (offset <= 0) return 0;
  if (Math.abs(travel) < TURN) return current;
  return travel > 0 ? 1 : -1;
}

export function Screen({
  children,
  scroll = false,
  padded = true,
  contentStyle,
  keyboardAvoiding = false,
  refreshControl,
  testID,
  scroller,
}: ScreenProps) {
  // Has to be Reanimated's own ref: on Android scrollViewOffset calls its
  // getTag(), and a plain useRef crashes every screen. The web does not.
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const reduceMotion = useReducedMotion();
  const theme = useTheme();
  // The tab bar floats over the content; keep the last items clear of it.
  const tabBarHeight = useContext(BottomTabBarHeightContext);
  // A sheet opened from a tab has its own Screen and must not move the dock.
  const drivesDock = useContext(ScreenScrollContext) === null && Boolean(tabBarHeight);
  const scrollY = useSharedValue(0);
  const travel = useSharedValue(0);
  useImperativeHandle(
    scroller,
    () => ({
      scrollBy: (distance) =>
        scrollRef.current?.scrollTo({ y: scrollY.value + distance, animated: !reduceMotion }),
    }),
    [scrollRef, scrollY, reduceMotion],
  );
  useAnimatedReaction(
    () => scrollY.value,
    (offset, last) => {
      if (!drivesDock || last === null || offset === last) return;
      const moved = offset - last;
      travel.value = moved * travel.value < 0 ? moved : travel.value + moved;
      dockScroll.value = {
        offset,
        direction: dockDirection(dockScroll.value.direction, offset, travel.value),
      };
    },
  );
  const tabInset = tabBarHeight ? { paddingBottom: tabBarHeight + 16 } : null;
  // Content stays readable on wide screens (web, tablets, landscape):
  // centered column capped at 720 logical pixels.
  const body = scroll ? (
    // scrollViewOffset and not useAnimatedScrollHandler: in Reanimated 3.10 a
    // handler passed to onScroll never fires on Android with a refreshControl.
    <Animated.ScrollView
      ref={scrollRef}
      scrollViewOffset={scrollY}
      testID={testID}
      style={styles.flex}
      contentContainerStyle={[
        styles.grow,
        styles.centerColumn,
        padded ? styles.padded : null,
        tabInset,
        contentStyle,
      ]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={refreshControl}
    >
      {children}
    </Animated.ScrollView>
  ) : (
    <View
      style={[
        styles.flex,
        styles.centerColumn,
        padded ? styles.padded : null,
        tabInset,
        contentStyle,
      ]}
    >
      {children}
    </View>
  );

  return (
    <SafeAreaView
      style={styles.safe}
      edges={['top', 'left', 'right', 'bottom']}
      onStartShouldSetResponderCapture={handleTapCapture}
    >
      <StatusBar
        barStyle={theme.dark ? 'light-content' : 'dark-content'}
        {...(theme.colors.horizon
          ? { translucent: true, backgroundColor: 'transparent' }
          : { backgroundColor: colors.paper })}
      />
      <HorizonBackground scrollY={scrollY} />
      <ScreenScrollContext.Provider value={scrollY}>
        {keyboardAvoiding ? (
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            {body}
          </KeyboardAvoidingView>
        ) : (
          body
        )}
      </ScreenScrollContext.Provider>
    </SafeAreaView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: colors.paper,
    },
    flex: {
      flex: 1,
    },
    grow: {
      flexGrow: 1,
    },
    centerColumn: {
      width: '100%',
      maxWidth: 720,
      alignSelf: 'center',
    },
    padded: {
      paddingHorizontal: layout.screen,
    },
  }),
);

export default Screen;
