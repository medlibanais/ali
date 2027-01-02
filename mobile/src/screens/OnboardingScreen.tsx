// The onboarding interview: a short chat, one question at a time. The last
// answer stays above the question and can be tapped to change it. Questions
// and answers are described in features/interview. Once the answers are saved
// the same screen shows what they changed (DashboardReveal).

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Button from '../components/Button';
import Field from '../components/Field';
import GlassCard from '../components/GlassCard';
import { CoachIcon } from '../components/icons';
import InsightHeadline from '../components/InsightHeadline';
import { FadeInUp } from '../components/Motion';
import ProfileAvatar from '../components/ProfileAvatar';
import Screen from '../components/Screen';
import Stepper from '../components/Stepper';
import Txt from '../components/Txt';
import AnswerChip from '../features/interview/AnswerChip';
import DashboardReveal from '../features/interview/DashboardReveal';
import {
  canContinue,
  cleanUsername,
  clearInterview,
  INITIAL_DRAFT,
  loadInterview,
  MAX_LENGTH,
  resetAnswer,
  saveInterview,
  stepsFor,
  toPayload,
  USERNAME_RE,
  type Draft,
  type StepId,
} from '../features/interview/interview';
import { useWording } from '../features/interview/useWording';
import { appLocale, labelFor } from '../i18n';
import { plainText } from '../lib/accentText';
import { DURATION, staggerDelay } from '../lib/motion';
import type { OnboardingStackParamList } from '../navigation/types';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { submitOnboarding } from '../store/slices/userSlice';
import { borderWidth, colors, glassColors, layout, PILLAR_LABELS, PILLARS, radius, spacing, themed, withAlpha } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Onboarding'>;

function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function Dots({ count, index, label }: { count: number; index: number; label: string }) {
  return (
    <View
      style={styles.dots}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 1, max: count, now: index + 1 }}
    >
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.dot, i < index && styles.dotDone, i === index && styles.dotNow]} />
      ))}
    </View>
  );
}

export function OnboardingScreen({ navigation }: Props) {
  useTheme();
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const userId = useAppSelector((state) => state.auth.userId);
  const profile = useAppSelector((state) => state.user.profile);

  const [start] = useState(() => (userId ? loadInterview(userId) : null));
  const [draft, setDraft] = useState<Draft>(() => start?.draft ?? { ...INITIAL_DRAFT, firstName: profile?.first_name ?? '' });
  const [stepId, setStepId] = useState<StepId>(start?.step ?? 'hello');
  const [skipped, setSkipped] = useState<StepId[]>(start?.skipped ?? []);
  const [submitting, setSubmitting] = useState(false);
  // The answers are saved and the reveal is on screen.
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const steps = useMemo(() => stepsFor(draft), [draft]);
  const index = Math.max(0, steps.findIndex((s) => s.id === stepId));
  const step = steps[index];
  const previous = index > 1 ? steps[index - 1] : null;
  const last = index === steps.length - 1;
  const { question, answer, amount } = useWording(draft);
  const view = finished ? 'reveal' : step.id;
  const asked = finished ? t('interview.reveal.title', { name: draft.firstName.trim() }) : question(step);

  // One tap acts on one question. A press counts only for the question it was
  // made on, and not until that question has been up for a moment, so the
  // second half of a double tap never lands on the next one.
  const shown = useRef<{ id: StepId | 'reveal'; at: number }>({ id: view, at: 0 });
  const scroll = useRef<ScrollView>(null);
  useLayoutEffect(() => {
    shown.current = { id: view, at: Date.now() };
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [view]);
  const claimPress = (): boolean => {
    const now = Date.now();
    // abs: a clock set back must not lock the buttons.
    if (submitting || shown.current.id !== view || Math.abs(now - shown.current.at) < DURATION.max) return false;
    shown.current.at = now;
    return true;
  };

  // Phones: say the new question. The web build cannot announce, so there the
  // live region around the question does it; never both.
  const announced = useRef<StepId | 'reveal'>(view);
  useEffect(() => {
    if (announced.current === view) return;
    announced.current = view;
    if (Platform.OS !== 'web') AccessibilityInfo.announceForAccessibility(plainText(asked));
  }, [view, asked]);

  // With the keyboard up a small phone has about 200 dp left for the chat:
  // everything but the question and the field makes room. The field is the
  // last thing in the chat, so the end is where it is.
  const [keyboardUp, setKeyboardUp] = useState(false);
  // The event for "gone" can come late: a question without a field never waits for it.
  const typing = keyboardUp && !finished && (step.kind === 'text' || step.kind === 'many');
  useEffect(() => {
    const up = Keyboard.addListener('keyboardDidShow', () => setKeyboardUp(true));
    const down = Keyboard.addListener('keyboardDidHide', () => setKeyboardUp(false));
    return () => {
      up.remove();
      down.remove();
    };
  }, []);
  useEffect(() => {
    if (typing) scroll.current?.scrollToEnd({ animated: false });
  }, [typing]);

  // This screen stays mounted under the avatar screen: once the answers are
  // saved, going back must not put the draft on the device again.
  const saved = useRef(false);
  // A layout effect runs with the render itself. A later one could still be
  // waiting when the session ends, and write the draft back after its removal.
  useLayoutEffect(() => {
    if (userId && stepId !== 'hello' && !saved.current) saveInterview(userId, { step: stepId, skipped, draft });
  }, [userId, stepId, skipped, draft]);

  const set = <K extends keyof Draft>(field: K, value: Draft[K]) => {
    setError(null);
    setDraft((cur) => ({ ...cur, [field]: value }));
  };
  const go = useCallback((id: StepId) => {
    setError(null);
    shown.current = { id, at: Date.now() };
    setStepId(id);
  }, []);

  const back = useCallback((): boolean => {
    if (submitting) return true;
    if (finished) {
      setFinished(false);
      return true;
    }
    if (index === 0) return false;
    go(steps[index - 1].id);
    return true;
  }, [finished, go, index, steps, submitting]);

  // Android's back button steps back through the questions.
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => navigation.isFocused() && back());
    return () => sub.remove();
  }, [back, navigation]);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    const result = await dispatch(submitOnboarding(toPayload(draft, deviceTimezone())));
    if (submitOnboarding.fulfilled.match(result)) {
      saved.current = true;
      if (userId) clearInterview(userId);
      // Before the button wakes up: these updates can render one by one.
      setFinished(true);
    } else {
      setError(result.payload ?? t('onboarding.couldNotSaveYour'));
    }
    setSubmitting(false);
  };

  const next = () => {
    if (!claimPress()) return;
    if (finished) {
      // Next step: the Future Self avatar, generated from a photo (the
      // hand-built SVG creator is one tap away from there).
      navigation.navigate('AiAvatar', { fromOnboarding: true });
      return;
    }
    if (!canContinue(step, draft)) {
      setError(t(step.id === 'firstName' ? 'onboarding.tellUsYourFirst' : 'onboarding.n320CharsLowercase'));
      return;
    }
    setSkipped((cur) => cur.filter((id) => id !== step.id));
    if (last) void submit();
    else go(steps[index + 1].id);
  };

  const skip = () => {
    if (!claimPress()) return;
    const after = resetAnswer(step, draft);
    setDraft(after);
    setSkipped((cur) => [...cur.filter((id) => id !== step.id), step.id]);
    const list = stepsFor(after);
    go(list[list.findIndex((s) => s.id === step.id) + 1].id);
  };

  const skipRest = () => {
    if (claimPress()) go('username');
  };

  // Back moves under the finger when the skip buttons go away.
  const pressBack = () => {
    if (claimPress()) back();
  };

  const input = () => {
    switch (step.kind) {
      case 'intro':
        return (
          <Txt variant="body" color={colors.inkSoft}>
            {t('interview.helloNote')}
          </Txt>
        );
      case 'text': {
        const isUsername = step.field === 'username';
        return (
          <View>
            {step.ideas && !typing ? (
              <View style={[styles.chips, styles.above]} accessibilityRole="radiogroup" accessibilityLabel={asked}>
                {step.ideas.map((idea) => {
                  const words = t(`interview.ideas.${idea}`);
                  const selected = draft[step.field].trim() === words;
                  return (
                    <AnswerChip
                      key={idea}
                      role="radio"
                      label={words}
                      selected={selected}
                      onPress={() => set(step.field, selected ? '' : words)}
                    />
                  );
                })}
              </View>
            ) : null}
            <Field
              label={t(step.ideas ? 'interview.ownWords' : 'interview.yourAnswer')}
              containerStyle={styles.field}
              accessibilityLabel={asked}
              testID={step.id === 'firstName' ? 'onboarding-first-name' : isUsername ? 'onboarding-username' : `interview-${step.id}`}
              value={draft[step.field]}
              onChangeText={(text) => set(step.field, isUsername ? cleanUsername(text) : text)}
              placeholder={t(`onboarding.${step.placeholder}`)}
              maxLength={MAX_LENGTH[step.field]}
              autoCapitalize={isUsername ? 'none' : step.id === 'firstName' ? 'words' : 'sentences'}
              autoCorrect={!isUsername}
              returnKeyType={last ? 'done' : 'next'}
              blurOnSubmit={false}
              onSubmitEditing={next}
            />
            {isUsername ? (
              <Txt
                variant="caption"
                style={styles.note}
                color={draft.username.length > 0 && !USERNAME_RE.test(draft.username) ? colors.danger : colors.inkSoft}
              >
                {t('onboarding.n320CharsLowercase')}
              </Txt>
            ) : null}
          </View>
        );
      }
      case 'number':
        return (
          <View style={styles.number}>
            <View style={styles.quick} accessibilityRole="radiogroup" accessibilityLabel={asked}>
              {step.quick.map((value) => (
                <AnswerChip
                  key={value}
                  grow
                  role="radio"
                  label={value.toLocaleString(appLocale())}
                  spoken={amount(step, value)}
                  selected={draft[step.field] === value}
                  onPress={() => set(step.field, value)}
                />
              ))}
            </View>
            <Stepper
              value={draft[step.field]}
              onChange={(v) => set(step.field, v)}
              min={step.min}
              max={step.max}
              step={step.step}
            />
          </View>
        );
      case 'pillar':
        return (
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={asked}>
            {PILLARS.map((pillar) => (
              <AnswerChip
                key={pillar}
                role="radio"
                testID={`interview-focus-${pillar}`}
                label={PILLAR_LABELS[pillar]}
                pillar={pillar}
                selected={draft.focus === pillar}
                onPress={() => set('focus', draft.focus === pillar ? null : pillar)}
              />
            ))}
          </View>
        );
      case 'choice':
        return (
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={asked}>
            {step.options.map((option) => {
              const selected = draft[step.field] === option;
              // A second tap takes a religion back; the calls always have an answer.
              const value = selected && step.field === 'religion' ? '' : option;
              return (
                <AnswerChip
                  key={option}
                  role="radio"
                  label={labelFor('options', option)}
                  selected={selected}
                  // Both fields are checked against `options` when a draft loads.
                  onPress={() => set(step.field, value as Draft[typeof step.field])}
                />
              );
            })}
          </View>
        );
      case 'many': {
        const chosen = draft[step.field];
        return (
          <View>
            <Txt variant="caption" style={styles.above}>
              {t('interview.pickAny')}
            </Txt>
            <View style={styles.chips}>
              {step.options.map((option) => (
                <AnswerChip
                  key={option}
                  role="checkbox"
                  label={labelFor('options', option)}
                  selected={chosen.includes(option)}
                  onPress={() =>
                    set(step.field, chosen.includes(option) ? chosen.filter((o) => o !== option) : [...chosen, option])
                  }
                />
              ))}
            </View>
            <Field
              label={t('interview.addYourOwn')}
              containerStyle={styles.lastField}
              testID={`interview-${step.id}-own`}
              value={draft[step.other]}
              onChangeText={(text) => set(step.other, text)}
              placeholder={t('interview.separateByComma')}
              maxLength={MAX_LENGTH[step.other]}
              returnKeyType="done"
            />
          </View>
        );
      }
    }
  };

  const previousAnswer = previous
    ? (skipped.includes(previous.id) ? null : answer(previous)) ?? t('interview.skipped')
    : '';

  const title = finished
    ? t('interview.reveal.next')
    : step.kind === 'intro'
      ? t('interview.begin')
      : last
        ? t('onboarding.startMyJourney')
        : t('onboarding.continue');
  const sensitive = step.pillar === 'spirituality';

  return (
    <Screen padded={false} keyboardAvoiding>
      <ScrollView
        ref={scroll}
        testID="onboarding-scroll"
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {finished ? null : (
          <Dots count={steps.length} index={index} label={t('interview.progress', { step: index + 1, total: steps.length })} />
        )}

        <View style={[styles.speaker, typing && styles.gone]}>
          <View style={styles.avatar} aria-hidden importantForAccessibility="no-hide-descendants">
            {/* Seen through the avatar's grey disc until its picture is drawn. */}
            <View style={styles.badge}>
              <CoachIcon size={26} color={colors.onAccent} />
            </View>
            {/* The look the avatar screen asks for next, so it is drawn once. */}
            <ProfileAvatar profile={profile} size={AVATAR} mood="happy" animated={false} />
          </View>
          <View style={styles.name}>
            <Txt variant="bodySemi">{t('coach.futureYou')}</Txt>
            {step.pillar && !finished ? (
              <Txt variant="caption" color={colors.ink}>
                {PILLAR_LABELS[step.pillar]}
              </Txt>
            ) : null}
          </View>
        </View>

        <View style={styles.chat}>
          {previous && !finished ? (
            <FadeInUp key={`p-${previous.id}`} style={[styles.previous, typing && styles.gone]}>
              <Txt variant="caption" color={colors.ink} numberOfLines={2}>
                {question(previous)}
              </Txt>
              <Pressable
                testID="interview-previous"
                accessibilityRole="button"
                accessibilityLabel={t('interview.editAnswer', { answer: previousAnswer })}
                onPress={pressBack}
                disabled={submitting}
                style={({ pressed }) => [styles.reply, pressed && styles.pressed]}
              >
                <Txt variant="bodySemi" numberOfLines={2}>
                  {previousAnswer}
                </Txt>
              </Pressable>
            </FadeInUp>
          ) : null}

          {/* Stays mounted while its content changes: that is what browsers announce. */}
          <View aria-live={Platform.OS === 'web' ? 'polite' : undefined}>
            {/* The words come in one after another, as if typed. The whole
                sentence is there from the first frame and nothing waits for it. */}
            <InsightHeadline
              testID={finished ? 'interview-reveal' : `onboarding-step-${index + 1}`}
              text={asked}
              revealKey={`interview.${view}`}
            />
          </View>
          {finished ? (
            <DashboardReveal draft={draft} />
          ) : (
            <FadeInUp key={`a-${step.id}`} delay={staggerDelay(previous ? 1 : 0)} style={styles.input}>
              <GlassCard>
                {sensitive ? (
                  <Txt variant="caption" style={styles.above}>
                    {t('interview.optional')}
                  </Txt>
                ) : null}
                {input()}
              </GlassCard>
            </FadeInUp>
          )}
        </View>
      </ScrollView>

      {/* Outside the scroll view: Continue and Skip are always in reach. */}
      <View style={styles.footer}>
        {error ? (
          <Txt variant="caption" color={colors.danger} align="center" accessibilityRole="alert" accessibilityLiveRegion="polite">
            {error}
          </Txt>
        ) : null}
        {submitting ? (
          <Txt variant="caption" color={colors.ink} align="center" accessibilityLiveRegion="polite">
            {t('interview.saving')}
          </Txt>
        ) : null}
        <Button
          title={title}
          testID="onboarding-continue"
          onPress={next}
          disabled={!canContinue(step, draft)}
          loading={submitting}
        />
        {finished || (typing && step.required) ? null : (
          <View style={styles.secondary}>
            {index > 0 && !typing ? (
              <Button compact variant="ghost" title={t('onboarding.back')} onPress={pressBack} disabled={submitting} testID="onboarding-back" />
            ) : null}
            {!step.required && step.kind !== 'intro' ? (
              <>
                <Button compact variant={sensitive ? 'secondary' : 'ghost'} title={t('common.skip')} onPress={skip} testID="onboarding-skip" />
                {typing ? null : (
                  <Button compact variant="ghost" title={t('interview.skipRest')} onPress={skipRest} testID="onboarding-skip-rest" />
                )}
              </>
            ) : null}
          </View>
        )}
      </View>
    </Screen>
  );
}

/** Below 64 the avatar waits without a shimmer, so the badge shows through. */
const AVATAR = 60;

const styles = themed(() =>
  StyleSheet.create({
    scroll: { flex: 1 },
    content: { flexGrow: 1, paddingHorizontal: layout.screen, paddingTop: spacing.md },
    gone: { display: 'none' },
    dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, height: 16 },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: withAlpha(colors.ink, 0.18) },
    dotDone: { backgroundColor: withAlpha(colors.accent, 0.6) },
    dotNow: { width: 20, backgroundColor: colors.accent },
    chat: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.lg },
    previous: { marginBottom: spacing.lg },
    // The person's own words sit at the end side, as in any chat.
    reply: {
      alignSelf: 'flex-end',
      maxWidth: '84%',
      minHeight: layout.touch,
      justifyContent: 'center',
      marginTop: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radius.card,
      borderBottomEndRadius: 6,
      backgroundColor: withAlpha(colors.accent, 0.2),
    },
    pressed: { opacity: 0.8 },
    speaker: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md },
    avatar: {
      width: AVATAR + 2,
      height: AVATAR + 2,
      borderRadius: AVATAR / 2 + 1,
      borderWidth: borderWidth.hairline,
      borderColor: glassColors().border,
      overflow: 'hidden',
    },
    badge: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    name: { flexShrink: 1 },
    input: { marginTop: spacing.lg },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    above: { marginBottom: spacing.md },
    number: { gap: spacing.lg },
    quick: { flexDirection: 'row', gap: spacing.sm },
    field: { marginBottom: 0 },
    lastField: { marginTop: spacing.lg, marginBottom: 0 },
    note: { marginTop: spacing.sm },
    footer: { gap: spacing.sm, paddingHorizontal: layout.screen, paddingVertical: spacing.sm },
    secondary: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', minHeight: layout.touch },
  }),
);

export default OnboardingScreen;
