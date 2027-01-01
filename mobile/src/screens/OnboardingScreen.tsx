// The onboarding interview: a short chat, one question at a time. The last
// answer stays above the question and can be tapped to change it. Questions
// and answers are described in features/interview.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { BackHandler, Platform, Pressable, StyleSheet, View } from 'react-native';
import Button from '../components/Button';
import Chip from '../components/Chip';
import Field from '../components/Field';
import GlassCard from '../components/GlassCard';
import { CoachIcon } from '../components/icons';
import { FadeInUp } from '../components/Motion';
import Screen from '../components/Screen';
import Stepper from '../components/Stepper';
import Txt from '../components/Txt';
import {
  canContinue,
  cleanUsername,
  clearInterview,
  INITIAL_DRAFT,
  loadInterview,
  resetAnswer,
  saveInterview,
  stepsFor,
  toPayload,
  USERNAME_RE,
  type Draft,
  type Step,
  type StepId,
} from '../features/interview/interview';
import { labelFor } from '../i18n';
import { staggerDelay } from '../lib/motion';
import type { OnboardingStackParamList } from '../navigation/types';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { submitOnboarding } from '../store/slices/userSlice';
import { colors, layout, PILLAR_LABELS, pillarInk, PILLARS, radius, spacing, themed, withAlpha } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Onboarding'>;

function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function useWording(draft: Draft) {
  const { t } = useTranslation();
  const question = (step: Step): string =>
    step.id === 'focus' ? t('interview.focus', { name: draft.firstName.trim() }) : t(`interview.${step.id}`);
  /** The answer as the person would say it; null when there is none. */
  const answer = (step: Step): string | null => {
    switch (step.kind) {
      case 'intro':
        return null;
      case 'text':
        return draft[step.field].trim() || null;
      case 'pillar':
        return draft.focus ? PILLAR_LABELS[draft.focus] : null;
      case 'choice':
        return draft[step.field] ? labelFor('options', draft[step.field]) : null;
      case 'many':
        return draft[step.field].map((o) => labelFor('options', o)).join(', ') || null;
      case 'number': {
        const value = draft[step.field];
        return step.unit === 'times' ? t('interview.times', { count: value }) : t(`interview.${step.unit}`, { value });
      }
    }
  };
  return { question, answer };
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
  const savedName = useAppSelector((state) => state.user.profile?.first_name);

  const [start] = useState(() => (userId ? loadInterview(userId) : null));
  const [draft, setDraft] = useState<Draft>(() => start?.draft ?? { ...INITIAL_DRAFT, firstName: savedName ?? '' });
  const [stepId, setStepId] = useState<StepId>(start?.step ?? 'hello');
  const [skipped, setSkipped] = useState<StepId[]>(start?.skipped ?? []);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const steps = useMemo(() => stepsFor(draft), [draft]);
  const index = Math.max(0, steps.findIndex((s) => s.id === stepId));
  const step = steps[index];
  const previous = index > 1 ? steps[index - 1] : null;
  const last = index === steps.length - 1;
  const { question, answer } = useWording(draft);

  useEffect(() => {
    if (userId && stepId !== 'hello') saveInterview(userId, { step: stepId, skipped, draft });
  }, [userId, stepId, skipped, draft]);

  const set = <K extends keyof Draft>(field: K, value: Draft[K]) => {
    setError(null);
    setDraft((cur) => ({ ...cur, [field]: value }));
  };
  const go = useCallback((id: StepId) => {
    setError(null);
    setStepId(id);
  }, []);

  const back = useCallback((): boolean => {
    if (submitting) return true;
    if (index === 0) return false;
    go(steps[index - 1].id);
    return true;
  }, [go, index, steps, submitting]);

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
    setSubmitting(false);
    if (submitOnboarding.fulfilled.match(result)) {
      if (userId) clearInterview(userId);
      // Next step: the Future Self avatar, generated from a photo (the
      // hand-built SVG creator is one tap away from there).
      navigation.navigate('AiAvatar', { fromOnboarding: true });
    } else {
      setError(result.payload ?? t('onboarding.couldNotSaveYour'));
    }
  };

  const next = () => {
    if (submitting) return;
    if (!canContinue(step, draft)) {
      setError(t(step.id === 'firstName' ? 'onboarding.tellUsYourFirst' : 'onboarding.n320CharsLowercase'));
      return;
    }
    setSkipped((cur) => cur.filter((id) => id !== step.id));
    if (last) void submit();
    else go(steps[index + 1].id);
  };

  const skip = () => {
    const after = resetAnswer(step, draft);
    setDraft(after);
    setSkipped((cur) => [...cur.filter((id) => id !== step.id), step.id]);
    const list = stepsFor(after);
    go(list[list.findIndex((s) => s.id === step.id) + 1].id);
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
            <Field
              label={t('interview.yourAnswer')}
              accessibilityLabel={question(step)}
              testID={step.id === 'firstName' ? 'onboarding-first-name' : isUsername ? 'onboarding-username' : `interview-${step.id}`}
              value={draft[step.field]}
              onChangeText={(text) => set(step.field, isUsername ? cleanUsername(text) : text)}
              placeholder={t(`onboarding.${step.placeholder}`)}
              error={error}
              maxLength={isUsername ? 20 : 120}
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
          <Stepper
            value={draft[step.field]}
            onChange={(v) => set(step.field, v)}
            min={step.min}
            max={step.max}
            step={step.step}
          />
        );
      case 'pillar':
        return (
          <View style={styles.chips}>
            {PILLARS.map((pillar) => (
              <Chip
                key={pillar}
                testID={`interview-focus-${pillar}`}
                label={PILLAR_LABELS[pillar]}
                dotColor={pillarInk(pillar)}
                selected={draft.focus === pillar}
                onPress={() => set('focus', draft.focus === pillar ? null : pillar)}
              />
            ))}
          </View>
        );
      case 'choice':
        return (
          <View style={styles.chips}>
            {step.options.map((option) => (
              <Chip
                key={option}
                label={labelFor('options', option)}
                selected={draft[step.field] === option}
                // Both fields are checked against `options` when a draft loads.
                onPress={() => set(step.field, option as Draft[typeof step.field])}
              />
            ))}
          </View>
        );
      case 'many': {
        const chosen = draft[step.field];
        return (
          <View>
            <Txt variant="caption" style={styles.pick}>
              {t('interview.pickAny')}
            </Txt>
            <View style={styles.chips}>
              {step.options.map((option) => (
                <Chip
                  key={option}
                  label={labelFor('options', option)}
                  selected={chosen.includes(option)}
                  onPress={() =>
                    set(step.field, chosen.includes(option) ? chosen.filter((o) => o !== option) : [...chosen, option])
                  }
                />
              ))}
            </View>
          </View>
        );
      }
    }
  };

  const previousAnswer = previous
    ? (skipped.includes(previous.id) ? null : answer(previous)) ?? t('interview.skipped')
    : '';

  return (
    <Screen testID="onboarding-scroll" scroll keyboardAvoiding contentStyle={styles.content}>
      <Dots count={steps.length} index={index} label={t('interview.progress', { step: index + 1, total: steps.length })} />

      <View style={styles.chat}>
        {previous ? (
          <FadeInUp key={`p-${previous.id}`} style={styles.previous}>
            <Txt variant="caption" numberOfLines={2}>
              {question(previous)}
            </Txt>
            <Pressable
              testID="interview-previous"
              accessibilityRole="button"
              accessibilityLabel={t('interview.editAnswer', { answer: previousAnswer })}
              onPress={back}
              disabled={submitting}
              style={({ pressed }) => [styles.reply, pressed && styles.pressed]}
            >
              <Txt variant="bodySemi" numberOfLines={2}>
                {previousAnswer}
              </Txt>
            </Pressable>
          </FadeInUp>
        ) : null}

        <FadeInUp key={step.id} delay={staggerDelay(previous ? 1 : 0)}>
          <View style={styles.speaker}>
            <View style={styles.badge}>
              <CoachIcon size={18} color={colors.onAccent} />
            </View>
            <Txt variant="meta">{step.pillar ? PILLAR_LABELS[step.pillar] : t('common.appName')}</Txt>
          </View>
          <Txt
            testID={`onboarding-step-${index + 1}`}
            variant="headline"
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            style={styles.question}
          >
            {question(step)}
          </Txt>
          <GlassCard>{input()}</GlassCard>
        </FadeInUp>
      </View>

      {error && step.kind !== 'text' ? (
        <Txt variant="caption" color={colors.danger} accessibilityLiveRegion="polite" style={styles.note}>
          {error}
        </Txt>
      ) : null}
      {submitting ? (
        <Txt variant="caption" align="center" accessibilityLiveRegion="polite" style={styles.note}>
          {t('interview.saving')}
        </Txt>
      ) : null}

      <View style={styles.footer}>
        <Button
          title={step.kind === 'intro' ? t('interview.begin') : last ? t('onboarding.startMyJourney') : t('onboarding.continue')}
          testID="onboarding-continue"
          onPress={next}
          disabled={!canContinue(step, draft)}
          loading={submitting}
        />
        <View style={styles.secondary}>
          {index > 0 ? (
            <Button variant="ghost" title={t('onboarding.back')} onPress={back} disabled={submitting} testID="onboarding-back" />
          ) : null}
          {!step.required && step.kind !== 'intro' ? (
            <>
              <Button variant="ghost" title={t('common.skip')} onPress={skip} testID="onboarding-skip" />
              <Button variant="ghost" title={t('interview.skipRest')} onPress={() => go('username')} testID="onboarding-skip-rest" />
            </>
          ) : null}
        </View>
      </View>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    content: { paddingTop: spacing.lg, paddingBottom: spacing.xl },
    dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, height: 16 },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: withAlpha(colors.ink, 0.18) },
    dotDone: { backgroundColor: withAlpha(colors.accent, 0.6) },
    dotNow: { width: 20, backgroundColor: colors.accent },
    chat: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.xl },
    previous: { marginBottom: spacing.xl },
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
    speaker: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    badge: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    question: { marginTop: spacing.md, marginBottom: spacing.lg },
    chips: { flexDirection: 'row', flexWrap: 'wrap' },
    pick: { marginBottom: spacing.md },
    note: { marginTop: spacing.sm },
    footer: { gap: spacing.sm },
    secondary: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', minHeight: layout.touch },
  }),
);

export default OnboardingScreen;
