import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import GlassCard from '../../components/GlassCard';
import LoadingDots from '../../components/LoadingDots';
import { DIFFICULTY_LABELS } from '../../components/QuestRow';
import Skeleton, { SkeletonGroup } from '../../components/Skeleton';
import StateCard from '../../components/StateCard';
import { useInputText } from '../../components/useInputText';
import Txt from '../../components/Txt';
import { CloseGlyph, PillarGlyph, SearchGlyph } from '../../components/icons';
import {
  accentInk,
  borderWidth,
  colors,
  fonts,
  glassColors,
  isDarkPalette,
  layout,
  PILLAR_LABELS,
  pillarInk,
  radius,
  spacing,
  themed,
  TYPE,
  withAlpha,
} from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import type { QuestSearchResult } from './logic';
import type { QuestSearchState } from './useQuestSearch';

interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  searching: boolean;
}

export function QuestSearchBar({ value, onChangeText, searching }: SearchBarProps) {
  const { t } = useTranslation();
  const inputText = useInputText();
  useTheme();
  return (
    <View style={styles.bar}>
      <View style={styles.leading} pointerEvents="none">
        {searching ? (
          <LoadingDots color={accentInk()} size={4} accessibilityLabel={t('questSearch.searching')} />
        ) : (
          <SearchGlyph size={20} color={colors.inkSoft} />
        )}
      </View>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={t('questSearch.searchAllQuestsE')}
        placeholderTextColor={colors.inkSoft}
        accessibilityLabel={t('questSearch.searchTheQuestLibrary')}
        accessibilityHint={t('questSearch.findsQuestsByMeaning')}
        returnKeyType="search"
        autoCorrect={false}
        maxLength={200}
        maxFontSizeMultiplier={TYPE.body.maxScale}
        style={[styles.input, inputText]}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel={t('questSearch.clearSearch')}
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
        >
          <CloseGlyph size={18} color={colors.inkSoft} />
        </Pressable>
      ) : null}
    </View>
  );
}

function ResultCard({ quest }: { quest: QuestSearchResult }) {
  const { t } = useTranslation();
  const minutes = quest.timeEstimateMinutes ? t('questSearch.min', { timeEstimateMinutes: quest.timeEstimateMinutes }) : '';
  return (
    <GlassCard
      style={styles.card}
      accessibilityLabel={t('questSearch.questXpRelevancePercent', { title: quest.title, pillar: PILLAR_LABELS[quest.pillar], xpReward: quest.xpReward, relevance: quest.relevance, description: quest.description })}
    >
      <View style={styles.cardHead}>
        <View style={[styles.glyph, { backgroundColor: withAlpha(pillarInk(quest.pillar), 0.16) }]}>
          <PillarGlyph pillar={quest.pillar} size={18} />
        </View>
        <View style={styles.cardTitle}>
          <Txt variant="bodySemi" numberOfLines={2}>
            {quest.title}
          </Txt>
          <Txt variant="caption" color={colors.inkSoft}>
            {`${PILLAR_LABELS[quest.pillar]} · ${DIFFICULTY_LABELS[quest.difficulty]} · ${quest.xpReward} XP${minutes}`}
          </Txt>
        </View>
      </View>
      <Txt variant="body" color={colors.inkSoft} style={styles.desc}>
        {quest.description}
      </Txt>
    </GlassCard>
  );
}

export function QuestSearchResults({ search }: { search: QuestSearchState }) {
  const { t } = useTranslation();
  useTheme();
  if (search.error) {
    return (
      <StateCard title={search.error} action={t('questSearch.tryAgain')} onAction={search.retry} />
    );
  }
  if (!search.query) {
    return (
      <Txt variant="body" style={styles.message}>
        {t('questSearch.typeAtLeast3')}
      </Txt>
    );
  }
  if (search.results.length === 0) {
    return search.searching ? (
      <SkeletonGroup accessibilityLabel={t('questSearch.searchingTheQuestLibrary')}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} height={112} borderRadius={radius.card} style={styles.skeleton} />
        ))}
      </SkeletonGroup>
    ) : (
      <StateCard title={t('questSearch.noQuestsFound')} />
    );
  }
  return (
    <View accessibilityRole="list" accessibilityLabel={t('questSearch.topQuestsFor', { length: search.results.length, query: search.query })}>
      <Txt variant="label" color={colors.ink} style={styles.heading}>
        {t('questSearch.questLibraryBestMatches')}
      </Txt>
      {search.results.map((q) => (
        <ResultCard key={q.id} quest={q} />
      ))}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 48,
      borderWidth: borderWidth.hairline,
      borderColor: isDarkPalette() ? glassColors().border : colors.line,
      borderRadius: radius.pill,
      backgroundColor: glassColors().fill,
      marginBottom: spacing.md,
    },
    leading: {
      width: layout.touch,
      alignItems: 'center',
      justifyContent: 'center',
    },
    input: {
      flex: 1,
      minHeight: layout.touch,
      fontFamily: fonts.body,
      fontSize: TYPE.body.size,
      color: colors.ink,
      paddingVertical: 0,
    },
    clear: {
      width: layout.touch,
      height: layout.touch,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      opacity: 0.6,
    },
    heading: {
      marginBottom: spacing.sm,
    },
    card: {
      marginBottom: spacing.md,
    },
    cardHead: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    glyph: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      marginEnd: spacing.md,
    },
    cardTitle: {
      flex: 1,
    },
    desc: {
      marginTop: spacing.sm,
    },
    message: {
      marginVertical: spacing.md,
    },
    skeleton: {
      marginBottom: spacing.md,
    },
  }),
);
