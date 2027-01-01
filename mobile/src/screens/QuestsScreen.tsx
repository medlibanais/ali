import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import i18n from '../i18n';
import { isRtlLanguage } from '../i18n/languages';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { BottomTabBarHeightContext, type BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useIsFocused, type CompositeScreenProps } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Chip from '../components/Chip';
import QuestRow from '../components/QuestRow';
import Screen from '../components/Screen';
import Skeleton, { SkeletonGroup } from '../components/Skeleton';
import StateCard from '../components/StateCard';
import Txt from '../components/Txt';
import { ChevronGlyph } from '../components/icons';
import { QuestSearchBar, QuestSearchResults } from '../features/questSearch/QuestSearch';
import { useQuestSearch } from '../features/questSearch/useQuestSearch';
import type { Quest } from '../api/types';
import type { AppStackParamList, MainTabParamList } from '../navigation/types';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { fetchDailyQuests } from '../store/slices/questsSlice';
import {
  colors,
  glassColors,
  isDarkPalette,
  layout,
  PILLAR_LABELS,
  PILLARS,
  Pillar,
  pillarInk,
  radius,
  softSurface,
  spacing,
  themed,
  withAlpha,
} from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Quests'>,
  NativeStackScreenProps<AppStackParamList>
>;

type Filter = 'all' | Pillar;

const FILTER_OPTIONS: { value: Filter; label: string }[] = [
  { value: 'all', get label() { return i18n.t('quests.all'); } },
  { value: 'health', get label() { return i18n.t('quests.health'); } },
  { value: 'family', get label() { return i18n.t('quests.family'); } },
  { value: 'work', get label() { return i18n.t('quests.work'); } },
  { value: 'fun', get label() { return i18n.t('quests.fun'); } },
  { value: 'spirituality', get label() { return i18n.t('quests.spirituality'); } },
];

function QuestsSkeleton() {
  return (
    <SkeletonGroup>
      <Skeleton height={layout.touch} borderRadius={radius.pill} style={styles.skeletonChips} />
      {[0, 1, 2, 3, 4].map((i) => (
        <Skeleton key={i} height={ESTIMATED_ROW - spacing.md} borderRadius={radius.card} style={styles.skeletonRow} />
      ))}
    </SkeletonGroup>
  );
}

type Row =
  | { type: 'open'; quest: Quest }
  /** unassigned: the day has no quests at all, so nothing was finished. */
  | { type: 'empty'; unassigned: boolean }
  | { type: 'doneHeader'; count: number }
  | { type: 'done'; quest: Quest };

const rowKey = (row: Row): string =>
  row.type === 'open' || row.type === 'done' ? row.quest.quest_id : row.type;
// Row kinds are recycled separately, so a quest row never reuses the
// "Completed" header's views.
const rowType = (row: Row): Row['type'] => row.type;

/** Average QuestRow height (64 px card + 12 px gap) for FlashList's first layout. */
const ESTIMATED_ROW = 76;

export function QuestsScreen({ navigation }: Props) {
  const { t, i18n: { language } } = useTranslation();
  useTheme();
  const dispatch = useAppDispatch();
  // Each pick is its own subscription: undoing a quest elsewhere does not
  // re-render this screen through unrelated state.
  const quests = useAppSelector((state) => state.quests.quests);
  const loading = useAppSelector((state) => state.quests.loading);
  const date = useAppSelector((state) => state.quests.date);
  const error = useAppSelector((state) => state.quests.error);
  const [filter, setFilter] = useState<Filter>('all');
  const [completedOpen, setCompletedOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const isFocused = useIsFocused();
  const search = useQuestSearch(isFocused ? searchText : '');
  const searchActive = searchText.trim().length > 0;

  // Rows pass under the floating dock, and the last one stops above it.
  const dock = (useContext(BottomTabBarHeightContext) ?? 0) + spacing.lg;

  const load = useCallback(() => {
    dispatch(fetchDailyQuests(undefined));
  }, [dispatch]);

  useEffect(() => {
    if (date === null) load();
  }, [load, date]);

  // Only the first load decides these: a failed tick or skip also sets
  // `error`, and then the list is still right.
  const loadFailed = date === null && !loading && error !== null;
  const initialLoading = !loadFailed && (date === null || (loading && quests.length === 0));

  const summary = useMemo(() => {
    const dayQuests = quests.filter((q) => !q.skipped);
    const done = dayQuests.filter((q) => q.completed);
    const xpLeft = dayQuests
      .filter((q) => !q.completed)
      .reduce((sum, q) => sum + q.xp_reward, 0);
    const shares = PILLARS.map((pillar) => ({
      pillar,
      share: dayQuests.length
        ? done.filter((q) => q.pillar === pillar).length / dayQuests.length
        : 0,
    }));
    return { total: dayQuests.length, doneCount: done.length, xpLeft, shares };
  }, [quests]);

  const rows = useMemo((): Row[] => {
    const active = quests.filter((q) => !q.skipped && !q.completed);
    const visible = (filter === 'all' ? active : active.filter((q) => q.pillar === filter)).sort(
      (a, b) =>
        PILLARS.indexOf(a.pillar) - PILLARS.indexOf(b.pillar) ||
        (a.priority ?? 1) - (b.priority ?? 1),
    );
    const done = quests.filter(
      (q) => q.completed && (filter === 'all' || q.pillar === filter),
    );
    const out: Row[] = visible.length
      ? visible.map((quest) => ({ type: 'open', quest }))
      : [{ type: 'empty', unassigned: quests.length === 0 }];
    if (done.length > 0) {
      out.push({ type: 'doneHeader', count: done.length });
      if (completedOpen) for (const quest of done) out.push({ type: 'done', quest });
    }
    return out;
  }, [quests, filter, completedOpen]);

  // Stable, so memoized QuestRows skip when only another quest changed.
  const openQuest = useCallback(
    (quest: Quest) => navigation.navigate('QuestDetail', { quest }),
    [navigation],
  );
  const toggleCompleted = useCallback(() => setCompletedOpen((open) => !open), []);
  // In Arabic the chevron is mirrored, so the same turn points the other way.
  const chevronTurnsBack = completedOpen !== isRtlLanguage(language);
  const showPillarLabel = filter === 'all';

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<Row>) => {
      switch (item.type) {
        case 'open':
          return (
            <QuestRow quest={item.quest} onPress={openQuest} showPillarLabel={showPillarLabel} />
          );
        case 'done':
          return <QuestRow quest={item.quest} />;
        case 'empty':
          if (item.unassigned) {
            return <StateCard title={t('quests.noneToday')} action={t('common.retry')} onAction={load} />;
          }
          return filter === 'all' ? (
            <StateCard title={t('quests.nothingLeftToDo')} body={t('quests.everythingInThisView')} />
          ) : (
            <StateCard
              title={t('quests.noQuestsLeftToday', { pillar: PILLAR_LABELS[filter].toLowerCase() })}
            />
          );
        case 'doneHeader':
          return (
            <View style={styles.completedSection}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('quests.completedA11y', { count: item.count })}
                accessibilityState={{ expanded: completedOpen }}
                onPress={toggleCompleted}
                style={({ pressed }) => [styles.completedHeader, pressed && styles.pressed]}
              >
                <Txt variant="bodySemi" style={styles.completedLabel}>
                  {t('quests.completed', { length: item.count })}
                </Txt>
                <View style={chevronTurnsBack ? styles.turnBack : styles.turn}>
                  <ChevronGlyph color={colors.inkSoft} />
                </View>
              </Pressable>
            </View>
          );
      }
    },
    [openQuest, showPillarLabel, filter, completedOpen, chevronTurnsBack, toggleCompleted, load, t],
  );

  // Fixed above the list, so the search field keeps focus while the body
  // below switches between the list, the skeleton and search results.
  const top = (
    <View style={styles.padded}>
      <Txt variant="title" accessibilityRole="header" style={styles.title}>
        {t('quests.todaySQuests')}
      </Txt>
      {summary.total > 0 ? (
        <>
          {/* Full ink: the sky behind it is too bright for the soft grey. */}
          <Txt variant="caption" color={colors.ink} style={styles.facts}>
            {t('quests.ofDoneXpLeft', { doneCount: summary.doneCount, length: summary.total, xpLeft: summary.xpLeft })}
          </Txt>
          <View style={styles.progressTrack} importantForAccessibility="no-hide-descendants">
            {summary.shares.map(({ pillar, share }) =>
              share > 0 ? (
                <View key={pillar} style={{ flex: share, backgroundColor: pillarInk(pillar) }} />
              ) : null,
            )}
            <View style={{ flex: Math.max(0.0001, 1 - summary.doneCount / summary.total) }} />
          </View>
        </>
      ) : null}
      <QuestSearchBar
        value={searchText}
        onChangeText={setSearchText}
        searching={search.searching}
      />
    </View>
  );

  const chips = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.filterScroll}
      contentContainerStyle={styles.filterContent}
    >
      {FILTER_OPTIONS.map((option) => (
        <Chip
          key={option.value}
          label={option.label}
          selected={filter === option.value}
          onPress={() => setFilter(option.value)}
          dotColor={option.value === 'all' ? undefined : pillarInk(option.value)}
        />
      ))}
    </ScrollView>
  );

  return (
    <Screen padded={false} contentStyle={styles.toBottom}>
      {top}
      {searchActive ? (
        <ScrollView
          contentContainerStyle={[styles.padded, { paddingBottom: dock }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <QuestSearchResults search={search} />
        </ScrollView>
      ) : loadFailed ? (
        <View style={styles.padded}>
          <StateCard title={error} action={t('common.retry')} onAction={load} />
        </View>
      ) : initialLoading ? (
        <View style={styles.padded}>
          <QuestsSkeleton />
        </View>
      ) : (
        // FlashList recycles row views instead of mounting one per quest,
        // and only draws the rows on screen.
        <FlashList
          data={rows}
          renderItem={renderItem}
          keyExtractor={rowKey}
          getItemType={rowType}
          estimatedItemSize={ESTIMATED_ROW}
          extraData={completedOpen}
          ListHeaderComponent={chips}
          contentContainerStyle={{ paddingHorizontal: layout.screen, paddingBottom: dock }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        />
      )}
    </Screen>
  );
}

const styles = themed(() => StyleSheet.create({
  title: {
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  facts: {
    marginTop: -spacing.sm,
  },
  progressTrack: {
    flexDirection: 'row',
    height: 6,
    borderRadius: radius.pill,
    overflow: 'hidden',
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
    backgroundColor: withAlpha(colors.ink, 0.16),
  },
  // flexGrow 0: inside the screen's flexGrow column a horizontal
  // ScrollView otherwise grows to fill the height, stretching the chips.
  filterScroll: {
    flexGrow: 0,
    marginBottom: spacing.md,
    marginHorizontal: -layout.screen,
  },
  padded: {
    paddingHorizontal: layout.screen,
  },
  toBottom: {
    paddingBottom: 0,
  },
  filterContent: {
    paddingHorizontal: layout.screen,
    flexDirection: 'row',
    alignItems: 'center',
  },
  completedSection: {
    marginTop: spacing.lg,
  },
  completedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: layout.touch,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    ...softSurface(1),
    // Android draws elevation as a grey box behind a see-through fill.
    ...(isDarkPalette() ? { elevation: 0 } : null),
    borderRadius: radius.card,
    marginBottom: spacing.md,
  },
  completedLabel: {
    flexShrink: 1,
  },
  turnBack: {
    transform: [{ rotate: '-90deg' }],
  },
  turn: {
    transform: [{ rotate: '90deg' }],
  },
  pressed: {
    backgroundColor: glassColors().pressed,
  },
  skeletonChips: {
    marginBottom: spacing.lg + spacing.xs,
  },
  skeletonRow: {
    marginBottom: spacing.md,
  },
}));

export default QuestsScreen;
