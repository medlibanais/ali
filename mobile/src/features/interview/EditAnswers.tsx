// The interview answers, editable later: one card per pillar, one answer open
// at a time. Saving goes through submitOnboarding, like the interview itself,
// but sends only the goal columns that changed, so values this version of the
// app does not know stay as they are.

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useFold } from '../../components/Accordion';
import Button from '../../components/Button';
import { CardError, ListCardSkeleton } from '../../components/CardStates';
import CardHeader from '../../components/CardHeader';
import Field from '../../components/Field';
import GlassCard from '../../components/GlassCard';
import Hairline from '../../components/Hairline';
import { ChevronGlyph, CloseGlyph } from '../../components/icons';
import Screen from '../../components/Screen';
import { SkeletonGroup } from '../../components/Skeleton';
import Stepper from '../../components/Stepper';
import Txt from '../../components/Txt';
import { labelFor } from '../../i18n';
import { isDemo } from '../../lib/demoMode';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import {
  fetchProfile,
  submitOnboarding,
  type OnboardingPayload,
  type UserGoals,
  type UserProfile,
} from '../../store/slices/userSlice';
import { colors, layout, PILLAR_LABELS, pillarInk, PILLARS, spacing, themed, withAlpha } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import AnswerChip from './AnswerChip';
import {
  canContinue,
  cleanUsername,
  INITIAL_DRAFT,
  MAX_LENGTH,
  resetAnswer,
  stepsFor,
  toPayload,
  type Draft,
  type Step,
} from './interview';
import { useWording } from './useWording';

type Question = Exclude<Step, { kind: 'intro' }>;

const isQuestion = (step: Step): step is Question => step.kind !== 'intro';

/** Saved answers as a draft, and the fields that hold none. */
export function readAnswers(profile: UserProfile, goals: UserGoals): { draft: Draft; missing: string[] } {
  const saved: Record<Exclude<keyof Draft, 'otherHobbies' | 'otherTraits'>, unknown> = {
    firstName: profile.first_name,
    username: profile.username,
    focus: goals.focus_pillar,
    workoutsPerWeek: goals.workouts_per_week,
    sleepTargetHours: goals.sleep_target_hours,
    waterLitersPerDay: goals.water_liters_per_day,
    dreamBody: profile.dream_body,
    callFrequency: goals.call_parents_frequency,
    qualityHours: goals.quality_time_hours_per_week,
    deepWorkHours: goals.deep_work_hours_per_week,
    careerGoal: goals.career_goal,
    skill: goals.skill_to_develop,
    hobbies: goals.hobbies,
    weeklyFunHours: goals.weekly_fun_hours,
    religion: goals.religion,
    // Follows from the religion and was never typed (see toPayload).
    prayerFrequency: goals.prayer_frequency === '5_daily' ? null : goals.prayer_frequency,
    spiritualPractice: goals.spiritual_practice,
    dreamPersonality: profile.dream_personality,
  };
  const entries = Object.entries(saved);
  // undefined: demo rows do not have every column.
  const has = ([, value]: [string, unknown]) => value !== null && value !== undefined;
  const draft = { ...INITIAL_DRAFT, ...Object.fromEntries(entries.filter(has)) } as Draft;
  // The list holds the options and the person's own words; the form has a
  // field for each. Nothing may get lost on the way.
  for (const step of stepsFor(draft)) {
    if (step.kind !== 'many') continue;
    const all = draft[step.field];
    draft[step.field] = all.filter((word) => step.options.includes(word));
    const own = all.filter((word) => !step.options.includes(word));
    const spaced = own.join(', ');
    // Typed without spaces, they can be at the limit already: then the added
    // spaces would push the last word out.
    draft[step.other] = spaced.length > MAX_LENGTH[step.other] ? own.join(',') : spaced;
  }
  return { draft, missing: entries.filter((entry) => !has(entry)).map(([field]) => field) };
}

/** The goal columns that differ between two drafts. */
export function changedGoals(before: Draft, after: Draft): OnboardingPayload['goals'] {
  const was: Record<string, unknown> = { ...toPayload(before, '').goals };
  const now = toPayload(after, '').goals;
  const changed = Object.fromEntries(
    Object.entries(now).filter(([column, value]) => JSON.stringify(value) !== JSON.stringify(was[column])),
  ) as OnboardingPayload['goals'];
  // The two belong together: an old "5 daily" must not outlive the religion.
  if ('religion' in changed) changed.prayer_frequency = now.prayer_frequency;
  return changed;
}

function useLabels(): Record<Question['id'], string> {
  const { t } = useTranslation();
  return {
    hello: '',
    firstName: t('onboarding.firstName'),
    username: t('onboarding.username'),
    focus: t('answers.focus'),
    personality: t('answers.personality'),
    workouts: t('profile.workouts'),
    sleep: t('profile.sleep'),
    water: t('profile.water'),
    dreamBody: t('onboarding.dreamBody'),
    calls: t('profile.callingParents'),
    qualityTime: t('answers.qualityTime'),
    deepWork: t('profile.deepWork'),
    career: t('onboarding.careerGoal'),
    skill: t('onboarding.skillToDevelop'),
    hobbies: t('answers.hobbies'),
    funHours: t('profile.funTime'),
    religion: t('onboarding.religionOrBelief'),
    prayer: t('onboarding.prayerFrequency'),
    practice: t('onboarding.spiritualPractice'),
  };
}

function AnswerInput({
  step,
  draft,
  asked,
  onChange,
  onSubmit,
}: {
  step: Question;
  draft: Draft;
  asked: string;
  onChange: <K extends keyof Draft>(field: K, value: Draft[K]) => void;
  onSubmit: () => void;
}) {
  const { t } = useTranslation();
  switch (step.kind) {
    case 'text': {
      const isUsername = step.field === 'username';
      return (
        <Field
          label={t('interview.yourAnswer')}
          accessibilityLabel={asked}
          testID={`answer-input-${step.id}`}
          value={draft[step.field]}
          onChangeText={(text) => onChange(step.field, isUsername ? cleanUsername(text) : text)}
          placeholder={t(`onboarding.${step.placeholder}`)}
          maxLength={MAX_LENGTH[step.field]}
          autoCapitalize={isUsername ? 'none' : step.id === 'firstName' ? 'words' : 'sentences'}
          autoCorrect={!isUsername}
          returnKeyType="done"
          onSubmitEditing={onSubmit}
          containerStyle={styles.field}
        />
      );
    }
    case 'number':
      return (
        <Stepper
          value={draft[step.field]}
          onChange={(value) => onChange(step.field, value)}
          min={step.min}
          max={step.max}
          step={step.step}
        />
      );
    case 'pillar':
      return (
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={asked}>
          {PILLARS.map((pillar) => (
            <AnswerChip
              key={pillar}
              role="radio"
              label={PILLAR_LABELS[pillar]}
              pillar={pillar}
              selected={draft.focus === pillar}
              onPress={() => onChange('focus', pillar)}
            />
          ))}
        </View>
      );
    case 'choice':
      return (
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={asked}>
          {step.options.map((option) => (
            <AnswerChip
              key={option}
              role="radio"
              label={labelFor('options', option)}
              selected={draft[step.field] === option}
              onPress={() => onChange(step.field, option as Draft[typeof step.field])}
            />
          ))}
        </View>
      );
    case 'many': {
      const chosen = draft[step.field];
      return (
        <View style={styles.many}>
          <View style={styles.chips}>
            {step.options.map((option) => (
              <AnswerChip
                key={option}
                role="checkbox"
                label={labelFor('options', option)}
                selected={chosen.includes(option)}
                onPress={() =>
                  onChange(step.field, chosen.includes(option) ? chosen.filter((o) => o !== option) : [...chosen, option])
                }
              />
            ))}
          </View>
          <Field
            label={t('interview.addYourOwn')}
            testID={`answer-input-${step.id}`}
            value={draft[step.other]}
            onChangeText={(text) => onChange(step.other, text)}
            placeholder={t('interview.separateByComma')}
            maxLength={MAX_LENGTH[step.other]}
            returnKeyType="done"
            onSubmitEditing={onSubmit}
            containerStyle={styles.field}
          />
        </View>
      );
    }
  }
}

/** Mount it only while open. */
export function EditAnswers({ onClose }: { onClose: () => void }) {
  useTheme();
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const reduceMotion = useReducedMotion();
  const fold = useFold();
  const { profile, goals, loading } = useAppSelector((state) => state.user);
  const labels = useLabels();
  const saved = profile && goals ? readAnswers(profile, goals) : null;
  const { question: interviewQuestion, answer } = useWording(saved?.draft ?? INITIAL_DRAFT);
  // Two interview questions greet or say goodbye; here they only ask.
  const question = (step: Question): string => {
    if (step.id === 'focus') return t('answers.focusAsk');
    if (step.id === 'personality') return t('becoming.question');
    return interviewQuestion(step);
  };
  const [edit, setEdit] = useState<{ step: Question; before: Draft; after: Draft } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Another device may have changed them since Profile was opened.
  useEffect(() => {
    void dispatch(fetchProfile());
  }, [dispatch]);

  const open = (step: Question, draft: Draft) => {
    fold();
    setError(null);
    setEdit({ step, before: draft, after: draft });
  };
  const fallBack = () => {
    fold();
    setError(null);
    setEdit(null);
  };
  const back = () => {
    if (saving) return;
    if (edit) fallBack();
    else onClose();
  };
  const change = (next: (draft: Draft) => Draft) => {
    if (saving) return;
    setError(null);
    setEdit((cur) => cur && { ...cur, after: next(cur.after) });
  };

  const save = async () => {
    if (!edit || !profile || saving) return;
    const { step, before, after } = edit;
    if (!canContinue(step, after)) {
      setError(t(step.id === 'firstName' ? 'onboarding.tellUsYourFirst' : 'onboarding.n320CharsLowercase'));
      return;
    }
    const was = toPayload(before, profile.timezone);
    const now = { ...toPayload(after, profile.timezone), goals: changedGoals(before, after) };
    if (!Object.keys(now.goals).length && now.username === was.username && now.first_name === was.first_name) {
      fallBack();
      return;
    }
    setSaving(true);
    setError(null);
    const sent = await dispatch(submitOnboarding(now));
    // The list shows what the server holds now. Saving twice is harmless, so
    // a failed read keeps the answer open to try again.
    const result = submitOnboarding.fulfilled.match(sent) ? await dispatch(fetchProfile()) : sent;
    setSaving(false);
    if (result.meta.requestStatus === 'fulfilled') fallBack();
    // userSlice replaces the demo server's own message with a general one.
    else setError(isDemo() ? t('demo.notSaved') : (result.payload as string | undefined) ?? t('errors.saveAnswers'));
  };

  const editor = (step: Question, draft: Draft) => {
    const optional = !step.required && step.kind !== 'number' && step.field !== 'callFrequency';
    const cleared = resetAnswer(step, draft);
    return (
      <View style={styles.editor}>
        <Txt variant="heading" accessibilityRole="header">
          {question(step)}
        </Txt>
        <View pointerEvents={saving ? 'none' : 'auto'}>
          <AnswerInput
            step={step}
            draft={draft}
            asked={question(step)}
            onChange={(field, value) => change((cur) => ({ ...cur, [field]: value }))}
            onSubmit={() => void save()}
          />
        </View>
        {error ? (
          <Txt variant="body" color={colors.danger} accessibilityRole="alert" accessibilityLiveRegion="polite">
            {error}
          </Txt>
        ) : null}
        <Button testID="answer-save" title={t('common.save')} onPress={() => void save()} loading={saving} />
        <View style={styles.secondary}>
          <Button compact variant="ghost" title={t('common.cancel')} onPress={fallBack} disabled={saving} />
          {optional && JSON.stringify(cleared) !== JSON.stringify(draft) ? (
            <Button
              compact
              variant="ghost"
              testID="answer-clear"
              title={t('answers.clear')}
              onPress={() => change(() => cleared)}
              disabled={saving}
            />
          ) : null}
        </View>
      </View>
    );
  };

  const groups = ({ draft, missing }: { draft: Draft; missing: string[] }) => {
    const questions = stepsFor(draft).filter(isQuestion);
    return [null, ...PILLARS].map((pillar) => (
      <GlassCard key={pillar ?? 'you'} variant="list">
        <CardHeader
          title={pillar ? PILLAR_LABELS[pillar] : t('profile.you')}
          right={pillar ? <View style={[styles.dot, { backgroundColor: pillarInk(pillar) }]} /> : undefined}
        />
        {questions
          .filter((step) => (step.pillar ?? null) === pillar)
          .map((step, i) => {
            const shown = missing.includes(step.field) ? null : answer(step);
            return (
              <View key={step.id}>
                {i > 0 ? <Hairline style={styles.divider} /> : null}
                {edit?.step.id === step.id ? (
                  editor(edit.step, edit.after)
                ) : (
                  <Pressable
                    testID={`answer-${step.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${labels[step.id]}, ${shown ?? t('answers.none')}`}
                    onPress={() => open(step, draft)}
                    disabled={saving}
                    style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                  >
                    <View style={styles.rowText}>
                      <Txt variant="caption">{labels[step.id]}</Txt>
                      <Txt variant="bodySemi" color={shown ? colors.ink : colors.inkSoft} numberOfLines={3}>
                        {shown ?? t('answers.none')}
                      </Txt>
                    </View>
                    <ChevronGlyph color={colors.inkSoft} />
                  </Pressable>
                )}
              </View>
            );
          })}
      </GlassCard>
    ));
  };

  return (
    <Modal visible animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={back}>
      <Screen testID="answers-sheet" scroll keyboardAvoiding contentStyle={styles.sheet}>
        <View style={styles.header}>
          <View style={styles.rowText}>
            <Txt variant="title" accessibilityRole="header">
              {t('answers.title')}
            </Txt>
          </View>
          <Pressable
            testID="answers-close"
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={onClose}
            disabled={saving}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
          >
            <CloseGlyph />
          </Pressable>
        </View>
        {saved ? (
          <>
            <Txt variant="body">
              {t('answers.note')}
            </Txt>
            {groups(saved)}
          </>
        ) : loading ? (
          <SkeletonGroup style={styles.skeleton}>
            {[2, 4, 3].map((rows) => (
              <GlassCard key={rows}>
                <ListCardSkeleton rows={rows} />
              </GlassCard>
            ))}
          </SkeletonGroup>
        ) : (
          // Every account has its row of goals: none here means it was not read.
          // Empty questions in its place could overwrite the real answers.
          <GlassCard>
            <CardError onRetry={() => void dispatch(fetchProfile())} />
          </GlassCard>
        )}
      </Screen>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    sheet: { paddingTop: spacing.lg, paddingBottom: spacing.xxl, gap: layout.gap },
    skeleton: { gap: layout.gap },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    close: { width: layout.touch, height: layout.touch, alignItems: 'center', justifyContent: 'center' },
    dot: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
    divider: { backgroundColor: withAlpha(colors.ink, 0.1) },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 60,
      paddingVertical: spacing.sm,
    },
    // Hugs its text, so an answer that starts with a digit stays at the start in Arabic.
    rowText: { flex: 1, alignItems: 'flex-start' },
    pressed: { opacity: 0.7 },
    editor: { gap: spacing.md, paddingVertical: spacing.md },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    many: { gap: spacing.md },
    field: { marginBottom: 0 },
    secondary: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  }),
);

export default EditAnswers;
