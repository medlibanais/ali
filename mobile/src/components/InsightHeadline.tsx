// InsightHeadline: one human sentence that says what the numbers mean, with
// its key phrase in the accent color, and under it a quiet line of facts. The
// phrase is marked <a>...</a> inside the translation (see lib/accentText).
//
// Word by word: Android cannot fade a part of a Text, and a row of word views
// would need its own spacing, line breaks and Arabic punctuation. So the real
// sentence is laid out once and stays invisible while copies of it lie on top,
// each with a single visible word that fades in. Color does not change how
// text is measured, so every word is exactly where it ends up.

import React, { memo, useMemo, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { runOnJS, useAnimatedReaction, useAnimatedStyle } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { parseAccent, plainText, splitWords, type AccentSpan } from '../lib/accentText';
import { headlineWord, itemProgress } from '../lib/motionRecipes';
import { useGroupReveal, type GroupReveal } from '../lib/useReveal';
import { accentInk, colors, spacing, themed, withAlpha } from '../theme/tokens';
import { frenchSpaces } from '../theme/type';
import { useTheme } from '../theme/useTheme';
import Txt from './Txt';

export interface InsightHeadlineProps {
  /** The sentence, with <a>key phrase</a> around the part to highlight. */
  text: string;
  /**
   * Quiet facts under the sentence, drawn with a slash between them. An empty
   * list keeps the line free for facts that are still loading.
   */
  facts?: string[];
  /**
   * Names the entrance: the words fade in once per session under this key.
   * Without it the sentence is simply there, so leave it out while loading.
   */
  revealKey?: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
}

type Playing = Pick<GroupReveal, 'clock' | 'form'>;

interface EnteringProps extends Playing {
  index: number;
  count: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/** One item of the group, fading and rising into place. */
function Entering({ clock, form, index, count, style, children }: EnteringProps) {
  const moving = useAnimatedStyle(() => {
    const progress = itemProgress(clock.value, form, index, count);
    return { opacity: progress, transform: [{ translateY: (1 - progress) * form.rise }] };
  });
  return <Animated.View style={[style, moving]}>{children}</Animated.View>;
}

/** Plain Text, not Txt: it may set the color only, or it would measure differently. */
const colored = (spans: AccentSpan[]) =>
  spans.map(({ text, accent }, i) => (
    <Text key={i} style={{ color: accent ? accentInk() : colors.ink }}>
      {text}
    </Text>
  ));

const joined = (words: AccentSpan[][]): string =>
  words.map((spans) => spans.map((span) => span.text).join('')).join('');

function FactLine({ facts }: { facts: string[] }) {
  if (facts.length === 0) {
    return (
      <Txt variant="caption" importantForAccessibility="no" style={styles.factLine}>
        {' '}
      </Txt>
    );
  }
  return (
    <View accessible accessibilityLabel={facts.join('. ')} style={styles.factLine}>
      <View style={styles.facts}>
        {facts.map((fact, i) => (
          <View key={i} style={styles.fact}>
            <Txt variant="caption" style={styles.slash}>
              /
            </Txt>
            <Txt variant="caption" style={styles.factText}>
              {fact}
            </Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

interface BlockProps extends Omit<InsightHeadlineProps, 'revealKey'> {
  words: AccentSpan[][];
  /** Set while the words fade in. */
  playing?: Playing;
}

interface CopiesProps extends Playing {
  words: AccentSpan[][];
  count: number;
  style?: StyleProp<TextStyle>;
}

/** The sentence once per word, with only that word visible. */
function Copies({ words, count, style, clock, form }: CopiesProps) {
  return (
    <View
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      {words.map((word, i) => (
        <Entering key={i} clock={clock} form={form} index={i} count={count} style={StyleSheet.absoluteFill}>
          <Txt variant="headline" style={[style, styles.invisible]}>
            {joined(words.slice(0, i))}
            {colored(word)}
            {joined(words.slice(i + 1))}
          </Txt>
        </Entering>
      ))}
    </View>
  );
}

function Block({ text, words, facts, style, testID, playing }: BlockProps) {
  const count = words.length + 1;
  return (
    <View>
      <View>
        <Txt
          testID={testID}
          variant="headline"
          accessibilityRole="header"
          accessibilityLabel={plainText(text)}
          style={[style, playing && styles.invisible]}
        >
          {playing ? plainText(text) : colored(parseAccent(text))}
        </Txt>
        {playing ? <Copies {...playing} words={words} count={count} style={style} /> : null}
      </View>
      {!facts ? null : playing ? (
        <Entering {...playing} index={words.length} count={count}>
          <FactLine facts={facts} />
        </Entering>
      ) : (
        <FactLine facts={facts} />
      )}
    </View>
  );
}

function RevealedBlock({ revealKey, ...block }: BlockProps & { revealKey: string }) {
  const { visit, clock, form } = useGroupReveal(revealKey, headlineWord, block.words.length + 1);
  const [done, setDone] = useState(visit === 'repeat');
  useAnimatedReaction(
    () => clock.value >= 1,
    (ended, before) => {
      if (ended && !before) runOnJS(setDone)(true);
    },
  );
  return <Block {...block} playing={done ? undefined : { clock, form }} />;
}

export const InsightHeadline = memo(function InsightHeadline({ text, revealKey, ...rest }: InsightHeadlineProps) {
  useTheme();
  const { i18n } = useTranslation();
  // Txt does this per string, which is too late for a sentence in pieces.
  const sentence = i18n.language === 'fr' ? frenchSpaces(text) : text;
  const words = useMemo(() => splitWords(sentence), [sentence]);
  const block = { ...rest, text: sentence, words };
  return revealKey === undefined ? <Block {...block} /> : <RevealedBlock key={revealKey} revealKey={revealKey} {...block} />;
});

/** Width of a slash with the space around it. */
const SLASH = 22;

const styles = themed(() =>
  StyleSheet.create({
    invisible: { color: 'transparent' },
    // The slash before the first fact of every line falls outside and is cut.
    factLine: { marginTop: spacing.sm, overflow: 'hidden' },
    facts: { flexDirection: 'row', flexWrap: 'wrap', marginStart: -SLASH },
    fact: { flexDirection: 'row', maxWidth: '100%' },
    slash: { width: SLASH, textAlign: 'center', color: withAlpha(colors.ink, 0.4) },
    factText: { flexShrink: 1 },
  }),
);

export default InsightHeadline;
