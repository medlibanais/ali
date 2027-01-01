// Party Quests hub: your parties, start a new one, or join with a code.

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Button from '../components/Button';
import Card from '../components/Card';
import Chip from '../components/Chip';
import Screen from '../components/Screen';
import SegmentedControl from '../components/SegmentedControl';
import Skeleton from '../components/Skeleton';
import StateCard from '../components/StateCard';
import { useInputText } from '../components/useInputText';
import Txt from '../components/Txt';
import { useToast } from '../components/Toast';
import { PillarGlyph } from '../components/icons';
import {
  DESCRIPTION_MAX,
  PARTY_SIZE_MAX,
  PARTY_SIZE_MIN,
  PARTY_XP,
  partyErrorText,
  partyInviteMessage,
  useCreateParty,
  useMyParties,
  type PartyDifficulty,
  type PartySummary,
} from '../features/party/api';
import i18n from '../i18n';
import type { AppStackParamList } from '../navigation/types';
import {
  borderWidth,
  colors,
  PILLAR_LABELS,
  pillarInk,
  PILLARS,
  radius,
  spacing,
  themed,
  type Pillar,
} from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

type Props = NativeStackScreenProps<AppStackParamList, 'PartyQuests'>;

const DIFFICULTIES: readonly { value: PartyDifficulty; label: string }[] = [
  { value: 'easy', get label() { return i18n.t('difficulty.easy'); } },
  { value: 'medium', get label() { return i18n.t('difficulty.medium'); } },
  { value: 'hard', get label() { return i18n.t('difficulty.hard'); } },
];

const STATUS_TEXT: Record<PartySummary['status'], string> = {
  get open() { return i18n.t('party.statusOpen'); },
  get completed() { return i18n.t('friends.partyComplete'); },
  get cancelled() { return i18n.t('party.statusCancelled'); },
  get expired() { return i18n.t('party.statusExpired'); },
};

function PartyRow({ party, onPress }: { party: PartySummary; onPress: () => void }) {
  const { t } = useTranslation();
  const doneCount = t('party.doneCount', { done: party.done_count, total: party.member_count });
  const ratio = party.member_count === 0 ? 0 : party.done_count / party.member_count;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${party.description}, ${STATUS_TEXT[party.status]}, ${doneCount}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <PillarGlyph pillar={party.pillar} size={22} />
      <View style={styles.rowBody}>
        <Txt variant="bodySemi" numberOfLines={2}>
          {party.description}
        </Txt>
        <View style={styles.miniTrack}>
          <View
            style={[
              styles.miniFill,
              { width: `${ratio * 100}%`, backgroundColor: pillarInk(party.pillar) },
            ]}
          />
        </View>
        <Txt variant="caption" color={colors.inkSoft}>
          {STATUS_TEXT[party.status]} · {doneCount} · {party.xp_reward} XP
        </Txt>
      </View>
    </Pressable>
  );
}

export function PartyQuestsScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const inputText = useInputText();
  useTheme();
  const toast = useToast();
  const parties = useMyParties();
  const create = useCreateParty();

  const [pillar, setPillar] = useState<Pillar>('health');
  const [description, setDescription] = useState('');
  const [difficulty, setDifficulty] = useState<PartyDifficulty>('medium');
  const [size, setSize] = useState(4);
  const [code, setCode] = useState('');

  const trimmed = description.trim();
  const canStart = trimmed.length >= 3 && trimmed.length <= DESCRIPTION_MAX;
  const startParty = async () => {
    if (!canStart) return;
    try {
      const state = await create.submit({
        pillar,
        description,
        difficulty,
        maxParticipants: size,
      });
      if (!state) return;
      setDescription('');
      navigation.navigate('PartyQuest', { id: state.id });
      // Offer the invite straight away; the screen also has a button.
      Share.share({ message: partyInviteMessage(state.invite_code, state.description) }).catch(
        () => undefined,
      );
    } catch (e) {
      toast.showToast({ message: partyErrorText(e) });
    }
  };

  return (
    <Screen scroll keyboardAvoiding>
      {/* The navigation bar already shows the screen title. */}
      <Txt variant="body" style={styles.lead}>
        {t('party.lead')}
      </Txt>

      <Txt variant="heading" style={styles.section}>
        {t('party.yourParties')}
      </Txt>
      {parties.isLoading ? (
        <Skeleton height={72} borderRadius={radius.card} />
      ) : parties.data === undefined ? (
        <StateCard
          title={t('party.couldNotLoadParties')}
          body={t('friends.checkYourConnectionAnd')}
          action={t('common.retry')}
          onAction={() => void parties.refetch()}
        />
      ) : parties.data.length === 0 ? (
        <StateCard title={t('party.noParties')} body={t('party.startBelow')} />
      ) : (
        <Card padded={false}>
          {parties.data.map((p) => (
            <PartyRow
              key={p.id}
              party={p}
              onPress={() => navigation.navigate('PartyQuest', { id: p.id })}
            />
          ))}
        </Card>
      )}

      <Txt variant="heading" style={styles.section}>
        {t('party.startParty')}
      </Txt>
      <Card>
        <Txt variant="label">{t('party.pillar')}</Txt>
        <View style={styles.chips}>
          {PILLARS.map((p) => (
            <Chip
              key={p}
              label={PILLAR_LABELS[p]}
              selected={pillar === p}
              onPress={() => setPillar(p)}
              dotColor={pillarInk(p)}
            />
          ))}
        </View>

        <Txt variant="label" style={styles.fieldLabel}>
          {t('party.theQuest')}
        </Txt>
        <TextInput
          style={[styles.input, styles.multiline, inputText]}
          value={description}
          editable={!create.isPending}
          onChangeText={(text) => {
            create.startNewDraftAfterSuccess();
            setDescription(text.slice(0, DESCRIPTION_MAX));
          }}
          placeholder={t('party.questExample')}
          placeholderTextColor={colors.inkSoft}
          multiline
          maxLength={DESCRIPTION_MAX}
          accessibilityLabel={t('party.questDescription')}
        />
        <View style={styles.counter}>
          <Txt variant="caption">{`${trimmed.length}/${DESCRIPTION_MAX}`}</Txt>
        </View>

        {/* The XP stands here: beside a word it does not fit in a segment. */}
        <View style={[styles.fieldLabel, styles.labelRow]}>
          <Txt variant="label">{t('party.difficulty')}</Txt>
          <Txt variant="caption" color={colors.ink}>
            {t('party.xpEach', { count: PARTY_XP[difficulty] })}
          </Txt>
        </View>
        <SegmentedControl options={DIFFICULTIES} value={difficulty} onChange={setDifficulty} />

        <Txt variant="label" style={styles.fieldLabel}>
          {t('party.size')}
        </Txt>
        <View style={styles.stepper}>
          <Pressable
            onPress={() => setSize((s) => Math.max(PARTY_SIZE_MIN, s - 1))}
            disabled={size <= PARTY_SIZE_MIN}
            accessibilityRole="button"
            accessibilityLabel={t('party.fewerPeople')}
            style={styles.stepButton}
          >
            <Txt variant="heading">−</Txt>
          </Pressable>
          <Txt variant="bodySemi" accessibilityLiveRegion="polite">
            {t('party.upTo', { count: size })}
          </Txt>
          <Pressable
            onPress={() => setSize((s) => Math.min(PARTY_SIZE_MAX, s + 1))}
            disabled={size >= PARTY_SIZE_MAX}
            accessibilityRole="button"
            accessibilityLabel={t('party.morePeople')}
            style={styles.stepButton}
          >
            <Txt variant="heading">+</Txt>
          </Pressable>
        </View>

        <Button
          title={t('party.startAndInvite')}
          onPress={startParty}
          disabled={!canStart}
          loading={create.isPending}
          style={styles.startButton}
        />
        <Txt variant="caption">
          {t('party.rules')}
        </Txt>
      </Card>

      <Txt variant="heading" style={styles.section}>
        {t('party.haveCode')}
      </Txt>
      <View style={styles.codeRow}>
        <TextInput
          style={[styles.input, styles.codeInput]}
          value={code}
          onChangeText={(text) => setCode(text.toUpperCase())}
          placeholder="A1B2C3D4E5"
          placeholderTextColor={colors.inkSoft}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel={t('party.code')}
        />
        <Button
          title={t('party.open')}
          onPress={() => navigation.navigate('PartyInvite', { code: code.trim() })}
          disabled={code.trim().length < 6}
        />
      </View>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    lead: { marginTop: spacing.lg },
    section: { marginTop: spacing.xl, marginBottom: spacing.sm },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      minHeight: 64,
      borderBottomWidth: borderWidth.hairline,
      borderBottomColor: colors.line,
    },
    pressed: { opacity: 0.7 },
    rowBody: { flex: 1, gap: spacing.xs },
    miniTrack: {
      height: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.line,
      overflow: 'hidden',
    },
    miniFill: { height: '100%', borderRadius: radius.pill },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
    fieldLabel: { marginTop: spacing.lg, marginBottom: spacing.sm },
    counter: { alignItems: 'flex-end', marginTop: spacing.xs },
    labelRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: spacing.sm,
    },
    input: {
      borderWidth: borderWidth.hairline,
      borderColor: colors.line,
      borderRadius: radius.sm,
      backgroundColor: colors.card,
      paddingHorizontal: spacing.md,
      minHeight: 48,
      color: colors.ink,
      fontSize: 16,
    },
    multiline: { minHeight: 72, paddingTop: spacing.md, textAlignVertical: 'top' },
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    stepButton: {
      minWidth: 44,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      borderWidth: borderWidth.hairline,
      borderColor: colors.line,
    },
    startButton: { marginTop: spacing.xl, marginBottom: spacing.sm },
    codeRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
    codeInput: { flex: 1, minWidth: 0 },
  }),
);

export default PartyQuestsScreen;
