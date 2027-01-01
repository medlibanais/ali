// BigNumber: the big thin number of a card. It counts up once, the first time
// it appears in a session, and later rolls from the old to the new value.
//
// The text on screen is a normal Txt with the real number. Only while the
// number moves, that Txt is transparent and a text field lies over it: a text
// field is the one thing Android lets the UI thread write into, so counting
// needs no render per frame. Screen readers and tests always find the real
// number. Web cannot write into it that way and shows the final number.

import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type TextInputProps,
  type TextStyle,
} from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { isRtlLanguage } from '../i18n/languages';
import { formatNumber, roundNumber, type NumberFormat } from '../lib/formatNumber';
import { countUp } from '../lib/motionRecipes';
import { playTo, useReveal } from '../lib/useReveal';
import { colors, fonts, softType, themed } from '../theme/tokens';
import { TYPE } from '../theme/type';
import { useTheme } from '../theme/useTheme';
import Txt from './Txt';

export interface BigNumberProps {
  /** null shows the translated "No data", without the testID. */
  value: number | null;
  /** Counts up once per session under this name, e.g. 'today.streak'. */
  revealKey?: string;
  size?: 'stat' | 'statSmall';
  format?: NumberFormat;
  color?: string;
  /** False: the same look, always the exact number, never in motion. */
  animate?: boolean;
  testID?: string;
}

type Size = NonNullable<BigNumberProps['size']>;

// Without this Reanimated sends `text` down a path where Android drops it.
Animated.addWhitelistedNativeProps({ text: true });
const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

/** The animation ends on the UI thread, a little after the clock here. */
const SETTLE_MARGIN = 80;
/** Room past the last digit, so a rounded pixel never scrolls the field. */
const SLACK = 8;

// Shrinks before it cuts: half a number would be a wrong number.
const ONE_LINE = { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.5 } as const;

/** Least width of `text` in px at full size; digits of Inter Light are 0.629 em. */
function naturalWidth(text: string, size: Size, fontScale: number): number {
  const { size: fontSize, tracking, maxScale } = TYPE[size];
  const digits = text.replace(/\D/g, '').length;
  const em = digits * 0.629 + (text.length - digits) * 0.18;
  return (em * fontSize + text.length * tracking) * Math.min(fontScale, maxScale);
}

/** Not by length: a minus is narrow, and Arabic puts an invisible mark before it. */
function wider(a: string, b: string, size: Size): string {
  return naturalWidth(a, size, 1) > naturalWidth(b, size, 1) ? a : b;
}

interface CountingTextProps {
  amount: SharedValue<number>;
  progress: SharedValue<number>;
  /** True: `amount` is still multiplied by the entrance. */
  entrance: boolean;
  from: number;
  language: string;
  size: Size;
  format: NumberFormat;
  color?: string;
}

function CountingText({ amount, progress, entrance, from, language, size, format, color }: CountingTextProps) {
  // Frozen: React Native would write a new one over the running number.
  const [start] = useState(() => formatNumber(from, language, format));
  const animatedProps = useAnimatedProps<TextInputProps>(() => {
    const shown = entrance ? amount.value * progress.value : amount.value;
    const props: TextInputProps & { text: string } = { text: formatNumber(shown, language, format) };
    return props;
  });
  return (
    <AnimatedTextInput
      animatedProps={animatedProps}
      defaultValue={start}
      editable={false}
      focusable={false}
      accessible={false}
      importantForAccessibility="no"
      caretHidden
      maxFontSizeMultiplier={TYPE[size].maxScale}
      style={[inputStyles[size], { textAlign: isRtlLanguage(language) ? 'right' : 'left' }, color ? { color } : null]}
    />
  );
}

interface MovingNumberProps {
  /** Already rounded to what `format` shows. */
  value: number;
  revealKey: string;
  size: Size;
  format: NumberFormat;
  color?: string;
  testID?: string;
}

function MovingNumber({ value, revealKey, size, format, color, testID }: MovingNumberProps) {
  const language = useTranslation().i18n.language;
  const { fontScale } = useWindowDimensions();
  // A 0 does not use up the entrance: the first real number gets it.
  const { progress, visit } = useReveal(revealKey, countUp, { ready: value !== 0 });
  const entrance = visit === 'first';
  const still = visit === 'reduced';
  // Shown is amount x progress, so a change during the entrance has no jump.
  const amount = useSharedValue(value);
  /** The last number that stood still. */
  const [settled, setSettled] = useState(entrance ? 0 : value);
  /** The card is too narrow for the full size, which only Txt can shrink. */
  const [tight, setTight] = useState(false);
  const entered = useRef(!entrance);
  const endsAt = useRef(0);
  /** The longest number aimed at since the last rest. */
  const reach = useRef(value);

  useEffect(() => {
    if (still) return undefined;
    const entering = !entered.current;
    // Before the entrance the screen shows 0 whatever the amount is.
    amount.value = entering ? value : playTo(value, countUp, 'repeat');
    if (entering && value === 0) return undefined;
    entered.current = true;
    const aimed = formatNumber(value, language, format);
    if (wider(aimed, formatNumber(reach.current, language, format), size) === aimed) reach.current = value;
    const now = Date.now();
    endsAt.current = Math.max(endsAt.current, now + countUp[entering ? 'first' : 'repeat'].duration);
    const timer = setTimeout(() => {
      reach.current = value;
      setSettled(value);
    }, endsAt.current - now + SETTLE_MARGIN);
    return () => clearTimeout(timer);
  }, [value, still, amount, language, format, size]);

  const text = formatNumber(value, language, format);
  const moving = !still && settled !== value;
  const counting = moving && !tight;
  const widest = counting
    ? [settled, reach.current].reduce((widestYet, n) => wider(formatNumber(n, language, format), widestYet, size), text)
    : text;

  const onLayout = (e: LayoutChangeEvent) => {
    const narrow = e.nativeEvent.layout.width + SLACK / 2 < naturalWidth(widest, size, fontScale);
    setTight((was) => narrow || (moving && was));
  };

  return (
    <View style={styles.box} onLayout={onLayout}>
      {/* Transparent, not opacity 0: Android hides that from screen readers. */}
      <Txt testID={testID} variant={size} color={counting ? 'transparent' : color} {...ONE_LINE}>
        {text}
      </Txt>
      {counting && widest !== text ? (
        <Txt variant={size} color="transparent" numberOfLines={1} importantForAccessibility="no" style={styles.sizer}>
          {widest}
        </Txt>
      ) : null}
      {counting ? (
        // Takes no touches: a text field would swallow the tap on the card.
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={styles.overlay}>
          <CountingText
            amount={amount}
            progress={progress}
            entrance={entrance}
            from={settled}
            language={language}
            size={size}
            format={format}
            color={color}
          />
        </View>
      ) : null}
    </View>
  );
}

export function BigNumber({
  value,
  revealKey,
  size = 'stat',
  format = 'integer',
  color,
  animate = true,
  testID,
}: BigNumberProps) {
  useTheme();
  const { t, i18n } = useTranslation();
  const ownKey = useId();
  if (value === null || !Number.isFinite(value)) {
    return (
      <View style={[styles.noData, { minHeight: TYPE[size].line }]}>
        <Txt variant="body" color={colors.inkSoft}>
          {t('dashboard.noData')}
        </Txt>
      </View>
    );
  }
  if (!animate || Platform.OS === 'web') {
    return (
      <View style={styles.box}>
        <Txt testID={testID} variant={size} color={color} {...ONE_LINE}>
          {formatNumber(value, i18n.language, format)}
        </Txt>
      </View>
    );
  }
  return (
    <MovingNumber
      value={roundNumber(value, format)}
      revealKey={revealKey ?? ownKey}
      size={size}
      format={format}
      color={color}
      testID={testID}
    />
  );
}

/** What Txt draws for this step; digits keep Inter in Arabic there as well. */
function inputLook(size: Size): TextStyle {
  const step = TYPE[size];
  return {
    flex: 1,
    padding: 0,
    textAlignVertical: 'top',
    fontFamily: fonts[softType() ? step.font : step.zineFont ?? step.font],
    fontSize: step.size,
    lineHeight: step.line,
    letterSpacing: step.tracking,
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  };
}

const inputStyles = themed<Record<Size, TextStyle>>(() => ({
  stat: inputLook('stat'),
  statSmall: inputLook('statSmall'),
}));

const styles = StyleSheet.create({
  box: { flexShrink: 1 },
  // Holds the width of a longer number on the way to a shorter one.
  sizer: { height: 0 },
  overlay: { position: 'absolute', top: 0, bottom: 0, start: 0, end: -SLACK },
  // As tall as the number, so the card keeps its height.
  noData: { flexShrink: 1, justifyContent: 'flex-end' },
});

export default BigNumber;
