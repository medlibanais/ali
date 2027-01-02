// Today screen. Split into memoized sections that each select only the
// state they draw, so completing a quest re-renders:
//   - that quest's row (TodayQuestItem picks its own quest by id),
//   - that pillar's bubble (LivePillarBubble in PillarOrbit),
//   - the list container only if the order changes (rows inside are skipped),
//   - the headline and the dashboard cards, whose numbers changed.
// The header, the orbit and its avatar are left alone, so the avatar keeps
// floating without a hitch. All callbacks passed down are stable.

import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { appLocale } from '../i18n';
import { useTranslation } from 'react-i18next';
import { AppState, RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useFocusEffect, type CompositeScreenProps } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { readAvatarDoc } from '../avatar/types';
import Button from '../components/Button';
import { CoachLine } from '../features/dashboard/CoachLine';
import { TodayBoard, TodayHeadline } from '../features/dashboard/TodayBoard';
import { useProgressStatus, useQuestsStatus } from '../features/dashboard/useDashboard';
import { TodayPlan } from '../features/planning/TodayPlan';
import { selectDailyPlan } from '../features/planning/selectors';
import { VALID_OPTION_IDS } from '../avatar/options';
import CardHeader from '../components/CardHeader';
import { CardError } from '../components/CardStates';
import EmptyState from '../components/EmptyState';
import GlassCard from '../components/GlassCard';
import { FadeInUp, PressableScale } from '../components/Motion';
import { originVector, staggerDelay } from '../lib/motion';
import PillarOrbit, { ORBIT_ANGLES } from '../components/PillarOrbit';
import type { PillarId } from '../components/PillarBubble';
import QuestRow from '../components/QuestRow';
import Screen, { type ScreenScroller } from '../components/Screen';
import { TodaySkeleton } from '../components/ScreenSkeletons';
import Txt from '../components/Txt';
import { useToast } from '../components/Toast';
import { BellGlyph, CheckGlyph, ChevronGlyph } from '../components/icons';
import type { Quest } from '../api/types';
import XpBar from '../features/celebrations/XpBar';
import { useUnreadCount } from '../features/notifications/api';
import { markFirstScreenPainted } from '../lib/bootSplash';
import { playHaptic } from '../lib/haptics';
import { localDateOf } from '../lib/offlineQueue';
import { launchHero } from '../lib/hero';
import { supabase } from '../lib/supabase';
import type { AppStackParamList, MainTabParamList } from '../navigation/types';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  sameTodayList,
  selectDayMood,
  selectInitialLoading,
  selectQuestById,
  selectTodayList,
  type TodayList,
} from '../store/selectors/today';
import { fetchProfile } from '../store/slices/userSlice';
import {
  completeQuest,
  fetchDailyQuests,
  undoQuest,
} from '../store/slices/questsSlice';
import { fetchGamification } from '../store/slices/gamificationSlice';
import {
  accentInk,
  colors,
  PILLAR_LABELS,
  radius,
  layout,
  softSurface,
  spacing,
  themed,
  withAlpha,
} from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { showAlert } from '../lib/alert';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Today'>,
  NativeStackScreenProps<AppStackParamList>
>;

function dateLine(): string {
  return new Date().toLocaleDateString(appLocale(), {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

/** Reloads everything Today shows. Retries use it too, so no part stays behind. */
function useLoadToday(): (silent: boolean) => void {
  const dispatch = useAppDispatch();
  return useCallback(
    (silent: boolean) => {
      dispatch(fetchProfile());
      dispatch(fetchDailyQuests({ silent }));
      dispatch(fetchGamification());
    },
    [dispatch],
  );
}

// ------------------------------------------------------------ sections

const TodayHeader = memo(function TodayHeader({
  onBellPress,
  onCoach,
}: {
  onBellPress: () => void;
  onCoach: (prompt?: string) => void;
}) {
  const { t } = useTranslation();
  useTheme();
  const streak = useAppSelector((state) => state.gamification.currentStreak);
  const progress = useProgressStatus();
  const streakText = streak > 0 ? t('dashboard.streakMeta', { count: streak }) : t('dashboard.noStreak');
  const unread = useUnreadCount();
  return (
    <View style={styles.header}>
      <FadeInUp style={styles.headerTop}>
        <View style={styles.headerTitle}>
          <Txt variant="meta" numberOfLines={2}>
            {progress === 'ready' ? `${dateLine()} · ${streakText}` : dateLine()}
          </Txt>
        </View>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={
            unread > 0 ? t('today.notificationsUnread', { unread }) : t('today.notifications')
          }
          onPress={onBellPress}
          pressedScale={0.9}
          style={styles.bell}
        >
          <BellGlyph color={colors.ink} />
          {unread > 0 ? <View style={styles.bellDot} /> : null}
        </PressableScale>
      </FadeInUp>
      <TodayHeadline />
      <FadeInUp delay={20}>
        <CoachLine onOpen={onCoach} />
      </FadeInUp>
      {/* XP particles fly into this bar when a quest is completed. */}
      <FadeInUp delay={40}>
        <XpBar />
      </FadeInUp>
    </View>
  );
});

const TodayOrbit = memo(function TodayOrbit({
  expandedPillar,
  onPillarPress,
  onAvatarPress,
  onCreateFuture,
}: {
  expandedPillar: PillarId | null;
  onPillarPress: (pillar: PillarId) => void;
  onAvatarPress: () => void;
  onCreateFuture: () => void;
}) {
  // Primitive picks: a refetched profile with the same values is a no-op.
  const rawConfig = useAppSelector((state) => state.user.profile?.avatar_config);
  const firstName = useAppSelector((state) => state.user.profile?.first_name);
  const photoUrl = useAppSelector((state) => {
    const p = state.user.profile;
    if (p?.avatar_mode === 'ai') return p.ai_avatar_url ?? null;
    if (p?.avatar_mode === 'photo') return p.photo_url ?? p.avatar_url ?? null;
    return null;
  });
  // No badge until the real level is known.
  const level = useAppSelector((state) => (state.gamification.loaded ? state.gamification.level : undefined));
  const mood = useAppSelector(selectDayMood);
  const { t } = useTranslation();
  const [showFuture, setShowFuture] = useState(false);
  const doc = useMemo(() => readAvatarDoc(rawConfig, VALID_OPTION_IDS), [rawConfig]);
  return (
    <FadeInUp delay={80} style={styles.orbitWrap}>
      <PillarOrbit
        avatarConfig={showFuture && doc.future ? doc.future : doc.current}
        photoUrl={showFuture && doc.future ? null : photoUrl}
        portraitOnly
        name={firstName}
        level={level}
        mood={mood}
        expandedPillar={expandedPillar}
        onPillarPress={onPillarPress}
        onAvatarPress={onAvatarPress}
      />
      <View style={styles.journeyChoices}>
        <Button variant={showFuture ? 'ghost' : 'secondary'} title={t('planning.currentYou')}
          onPress={() => setShowFuture(false)} />
        <Button variant={showFuture ? 'secondary' : 'ghost'} title={t('planning.futureYou')}
          onPress={() => doc.future ? setShowFuture(true) : onCreateFuture()} />
      </View>
      <AvatarMilestone />
    </FadeInUp>
  );
});

const AvatarMilestone = memo(function AvatarMilestone() {
  const { t } = useTranslation();
  const completed = useAppSelector((s) => s.quests.lastCompleted);
  const quest = useAppSelector((s) => {
    const id = s.quests.lastCompleted?.questId;
    return id ? selectQuestById(s, id) : undefined;
  });
  const goal = useAppSelector((s) => {
    if (quest?.pillar === 'work') return s.user.profile?.career_goal;
    if (quest?.pillar === 'health') return s.user.profile?.dream_body;
    if (quest?.pillar === 'spirituality') return s.user.goals?.spiritual_practice;
  });
  if (!completed || !quest?.completed) return null;
  return (
    <FadeInUp key={completed.at} distance={8}>
      <Txt variant="body" align="center" accessibilityLiveRegion="polite" style={styles.milestone}>
        {goal?.trim() ? t('planning.goalProgress', { goal }) : t('planning.pillarProgress', {
          pillar: PILLAR_LABELS[quest.pillar],
        })}
      </Txt>
    </FadeInUp>
  );
});

/** One row of the list, subscribed to its own quest only. */
export const TodayQuestItem = memo(function TodayQuestItem({
  questId,
  index,
  showPillarLabel,
  onOpen,
  onComplete,
  baseDelay = 220,
  from,
}: {
  questId: string;
  index: number;
  showPillarLabel: boolean;
  onOpen: (quest: Quest) => void;
  onComplete: (quest: Quest) => void;
  /** Wait before the first row moves (0 once the user is tapping around). */
  baseDelay?: number;
  /** Where the row enters from: the side of the tapped pillar. */
  from?: { x: number; y: number };
}) {
  const quest = useAppSelector((state) => selectQuestById(state, questId));
  // The entrance is fixed at mount; reordering must not replay it.
  const entrance = useRef({
    delay: staggerDelay(index, 40, 6, baseDelay),
    x: from?.x ?? 0,
    y: from?.y ?? 12,
  }).current;
  if (!quest) return null;
  return (
    <FadeInUp delay={entrance.delay} fromX={entrance.x} distance={entrance.y}>
      <QuestRow
        quest={quest}
        onPress={onOpen}
        onComplete={onComplete}
        showPillarLabel={showPillarLabel}
        slim
      />
    </FadeInUp>
  );
},
// index only sets the entrance delay at mount, so a reorder that shifts it
// is not a reason to re-render.
(prev, next) =>
  prev.questId === next.questId &&
  prev.showPillarLabel === next.showPillarLabel &&
  prev.onOpen === next.onOpen &&
  prev.onComplete === next.onComplete);

export const QuestSection = memo(function QuestSection({
  expandedPillar,
  onClearPillar,
  onSeeAll,
  onOpen,
  onComplete,
  ordering,
  loadFailed = false,
}: {
  expandedPillar: PillarId | null;
  onClearPillar: () => void;
  onSeeAll: () => void;
  onOpen: (quest: Quest) => void;
  onComplete: (quest: Quest) => void;
  ordering?: { ids: string[]; focused: boolean };
  /** Today's list could not be loaded; the rows, if any, are from another day. */
  loadFailed?: boolean;
}) {
  const { t } = useTranslation();
  useTheme();
  // Re-renders only when the listed ids, their order or the counts change.
  const list = useAppSelector<TodayList>(
    (state) => selectTodayList(state, expandedPillar, ordering),
    sameTodayList,
  );
  const hiddenCount = list.inScopeCount - list.ids.length;
  const load = useLoadToday();
  const failed = useAppSelector((state) => state.quests.error !== null && state.quests.quests.length === 0);
  // Origin awareness: a pillar's quests slide in from that pillar's side of
  // the orbit, one after another. Once the user has tapped a pillar the
  // rows start at once (Doherty threshold: under 400 ms to respond).
  const tapped = useRef(false);
  if (expandedPillar !== null) tapped.current = true;
  const from = expandedPillar ? originVector(ORBIT_ANGLES[expandedPillar], 28) : undefined;
  const baseDelay = tapped.current ? 0 : 220;
  const scopeLabel =
    expandedPillar === null ? t(ordering?.focused ? 'planning.focusedQuests' : 'today.upNext') : t('today.today', { pillar: PILLAR_LABELS[expandedPillar] });

  return (
    <>
      <View style={styles.questHeader}>
        <CardHeader
          title={scopeLabel}
          chip={
            list.inScopeCount > 0
              ? t('today.countChip', { done: list.inScopeCount - list.openCount, total: list.inScopeCount })
              : undefined
          }
        />
      </View>

      {loadFailed ? <CardError onRetry={() => load(true)} /> : null}
      {list.inScopeCount === 0 && (loadFailed || (ordering?.focused && expandedPillar === null)) ? null : list.inScopeCount === 0 ? failed ? (
        <CardError onRetry={() => load(true)} />
      ) : (
        <EmptyState
          title={
            expandedPillar === null
              ? t('today.noQuestsYetToday')
              : t('today.noQuestsToday', { pillar: PILLAR_LABELS[expandedPillar].toLowerCase() })
          }
          body={
            expandedPillar === null
              ? t('today.pullDownToRefresh')
              : t('today.thisPillarHasNo')
          }
        />
      ) : (
        <>
          {list.openCount === 0 ? (
            // Peak-end: the list's last word rises in, not just appears.
            <FadeInUp distance={8}>
              <View style={styles.allDoneMark}>
                <CheckGlyph size={18} color={accentInk()} />
              </View>
              <Txt variant="body" color={colors.inkSoft} align="center" style={styles.allDone}>
                {expandedPillar === null
                  ? t('today.everythingIsDoneFor')
                  : t('today.allQuestsAreDone', { pillar: PILLAR_LABELS[expandedPillar].toLowerCase() })}
              </Txt>
            </FadeInUp>
          ) : null}
          {list.ids.map((id, index) => (
            <TodayQuestItem
              key={id}
              questId={id}
              index={index}
              showPillarLabel={expandedPillar === null}
              onOpen={onOpen}
              onComplete={onComplete}
              baseDelay={baseDelay}
              from={from}
            />
          ))}
        </>
      )}

      <View style={styles.links}>
        {expandedPillar !== null ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('today.showAllPillars')}
            onPress={onClearPillar}
            style={styles.allQuests}
          >
            <Txt variant="bodySemi" color={accentInk()}>
              {t('today.showAll')}
            </Txt>
          </PressableScale>
        ) : null}
        {expandedPillar === null || hiddenCount > 0 ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={
              hiddenCount > 0 ? t('today.seeMoreQuests', { count: hiddenCount }) : t('today.seeAllQuests')
            }
            onPress={onSeeAll}
            style={styles.allQuests}
          >
            <Txt variant="bodySemi" color={accentInk()}>
              {hiddenCount > 0 ? t('today.more', { count: hiddenCount }) : t('today.seeAll')}
            </Txt>
            <ChevronGlyph color={accentInk()} />
          </PressableScale>
        ) : null}
      </View>
    </>
  );
});

const GuidedQuestSection = memo(function GuidedQuestSection(props: React.ComponentProps<typeof QuestSection>) {
  const { plan, ordered, focus, focused, focusPillar } = useAppSelector(selectDailyPlan);
  const ordering = useMemo(() => plan || focus || focusPillar ? {
    ids: (focus ? focused : ordered).map((q) => q.quest_id),
    focused: Boolean(focus),
  } : undefined, [plan, ordered, focus, focused, focusPillar]);
  const loadFailed = useQuestsStatus() === 'error';
  return <QuestSection {...props} ordering={ordering} loadFailed={loadFailed} />;
});

const QuestsError = memo(function QuestsError() {
  useTheme();
  const error = useAppSelector((state) => state.quests.error);
  if (!error) return null;
  return (
    <Txt variant="caption" color={colors.danger} style={styles.error}>
      {error}
    </Txt>
  );
});

// ------------------------------------------------------------ screen

export function TodayScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  useTheme();
  const dispatch = useAppDispatch();
  const { showToast } = useToast();
  const initialLoading = useAppSelector(selectInitialLoading);
  const refreshing = useAppSelector((state) => state.quests.refreshing);
  const [expandedPillar, setExpandedPillar] = useState<PillarId | null>(null);
  const questDate = useAppSelector((state) => state.quests.date);
  const dayFocus = useAppSelector((state) => state.planning.data.focus);

  const load = useLoadToday();
  // A new day remounts the header and the board: they are memoized and would
  // keep showing the old date.
  const day = localDateOf(new Date());

  useEffect(() => {
    // Offline completions sync in the background (OfflineBanner).
    load(false);
  }, [load]);

  useFocusEffect(useCallback(() => {
    const reloadOnNewDay = () => {
      if (questDate && questDate !== localDateOf(new Date())) load(true);
    };
    reloadOnNewDay();
    // Reopening the app after midnight does not focus the screen again.
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active') reloadOnNewDay();
    });
    return () => sub.remove();
  }, [load, questDate]));

  useEffect(() => {
    if (dayFocus?.date === questDate) setExpandedPillar(null);
  }, [dayFocus, questDate]);

  // A tapped streak alert opens Today with its weakest pillar expanded.
  const pillarParam = route.params?.pillar;
  useEffect(() => {
    if (!pillarParam) return;
    setExpandedPillar(pillarParam);
    navigation.setParams({ pillar: undefined });
  }, [pillarParam, navigation]);

  // The native splash stays up until this screen's first frame is laid out.
  const onFirstLayout = useCallback(() => markFirstScreenPainted('today'), []);

  const onRefresh = useCallback(() => {
    load(true);
  }, [load]);

  const confirmFreeze = useCallback(() => {
    showAlert(
      t('today.freezeYourStreak'),
      t('today.todayCountsAsProtected'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('today.freeze'),
          onPress: async () => {
            const { error } = await supabase.rpc('use_streak_freeze');
            if (error) {
              const msg = error.message.includes('freeze_already_used')
                ? t('today.youAlreadyUsedThis')
                : error.message.includes('already_active_today')
                  ? t('today.youAreAlreadyActive')
                  : t('today.couldNotFreezeThe');
              showToast({ message: msg });
            } else {
              showToast({
                message: t('today.streakFrozenForToday'),
              });
            }
          },
        },
      ],
    );
  }, [showToast]);

  const handleComplete = useCallback(
    async (quest: Quest) => {
      const result = await dispatch(completeQuest(quest));
      if (completeQuest.fulfilled.match(result)) {
        const xp = result.payload.xp_awarded;
        const questId = result.payload.quest_id;
        // XP particles, level-up and Perfect Day are queued by the
        // celebration middleware (store/celebrationMiddleware.ts).
        // Level-ups and badges ride on the undo toast (their notification
        // center entries skip the banner so they don't replace it).
        const extras = [
          result.payload.level_up ? t('today.level', { level: result.payload.level }) : null,
          result.payload.new_badges?.length
            ? t('today.newBadges_one', { count: result.payload.new_badges.length })
            : null,
        ].filter(Boolean);
        showToast({
          message: result.payload.offline
            ? t('today.savedOffline', { xp, title: quest.title })
            : [t('today.xpIsDone', { xp, title: quest.title }), ...extras].join(' '),
          actionLabel: t('today.undo'),
          countdownSeconds: 10,
          durationMs: 10000,
          onAction: () => {
            playHaptic('questUndo');
            dispatch(undoQuest(questId));
          },
        });
        if (result.payload.level_up) {
          dispatch(fetchGamification());
        }
      } else {
        playHaptic('error');
        showToast({
          message: result.payload?.message ?? t('today.couldNotCompleteThis'),
        });
      }
    },
    [dispatch, showToast],
  );

  const openQuest = useCallback(
    (quest: Quest) => navigation.navigate('QuestDetail', { quest }),
    [navigation],
  );
  const openFutureEditor = useCallback(() => navigation.navigate('AvatarCreator', { who: 'future' }), [navigation]);
  const openCoach = useCallback((prompt?: string) => navigation.navigate('Coach', prompt ? { prompt } : undefined), [navigation]);
  const openAllQuests = useCallback(() => navigation.navigate('Quests'), [navigation]);
  const openNotifications = useCallback(
    () => navigation.navigate('Notifications'),
    [navigation],
  );
  const scroller = useRef<ScreenScroller>(null);
  const questCard = useRef<View>(null);
  const { height: windowHeight } = useWindowDimensions();
  const togglePillar = useCallback(
    (id: PillarId) => {
      setExpandedPillar((cur) => (cur === id ? null : id));
      if (expandedPillar === id) return;
      // Its quests are in the card further down: bring that card into view,
      // with the pillar still on screen above it.
      questCard.current?.measureInWindow((_x, y) => {
        const over = y - windowHeight * 0.55;
        if (over > 0) scroller.current?.scrollBy(over);
      });
    },
    [expandedPillar, windowHeight],
  );
  const clearPillar = useCallback(() => setExpandedPillar(null), []);
  // The avatar flies from the orbit into the Profile header (Hero).
  const openProfile = useCallback(() => {
    playHaptic('tap');
    // Measure the avatar while it is still on screen, then switch tabs.
    launchHero('avatar').then(() => navigation.navigate('Profile'));
  }, [navigation]);

  return (
    <Screen
      testID="today-scroll"
      scroll
      scroller={scroller}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.accent}
          colors={[colors.accent]}
        />
      }
    >
      <View onLayout={onFirstLayout} style={styles.paintMarker} pointerEvents="none" />
      {initialLoading ? (
        <TodaySkeleton />
      ) : (
        <>
          <TodayHeader key={`header-${day}`} onBellPress={openNotifications} onCoach={openCoach} />
          <TodayOrbit
            expandedPillar={expandedPillar}
            onPillarPress={togglePillar}
            onAvatarPress={openProfile}
            onCreateFuture={openFutureEditor}
          />
          <TodayBoard key={`board-${day}`} onFreeze={confirmFreeze} onRetry={onRefresh}>
            <View ref={questCard} collapsable={false}>
              <GlassCard style={styles.questCard}>
                <GuidedQuestSection
                  expandedPillar={expandedPillar}
                  onClearPillar={clearPillar}
                  onSeeAll={openAllQuests}
                  onOpen={openQuest}
                  onComplete={handleComplete}
                />
              </GlassCard>
            </View>
            <TodayPlan onOpen={openQuest} />
          </TodayBoard>
          <QuestsError />
          <Txt
            variant="caption"
            color={colors.inkFaint}
            align="center"
            style={styles.footerNote}
          >
            {t('today.pullDownToRefresh2')}
          </Txt>
        </>
      )}
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  journeyChoices: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: spacing.sm },
  paintMarker: {
    height: 0,
  },
  header: {
    marginTop: spacing.lg,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  headerTitle: {
    flex: 1,
  },
  bell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    ...softSurface(1),
  },
  bellDot: {
    position: 'absolute',
    top: 10,
    right: 11,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.pillar.health,
    borderWidth: 1.5,
    borderColor: colors.card,
  },
  // The orbit is wider than the padded column; let it use the full width.
  orbitWrap: {
    marginTop: spacing.lg,
    marginHorizontal: -layout.screen,
    alignItems: 'center',
  },
  questCard: {
    paddingBottom: spacing.xs,
  },
  questHeader: {
    marginBottom: -spacing.sm,
  },
  allDoneMark: {
    alignSelf: 'center',
    width: 40,
    height: 40,
    marginBottom: spacing.sm,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(colors.accent, 0.16),
  },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  // Straight on the sky, where only the full ink color is readable.
  milestone: {
    marginTop: spacing.sm,
    paddingHorizontal: layout.screen,
  },
  allDone: {
    marginBottom: spacing.md,
  },
  allQuests: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: spacing.lg,
  },
  error: {
    marginTop: spacing.md,
  },
  footerNote: {
    marginTop: spacing.xl,
    marginBottom: spacing.lg,
  },
  }),
);

export default TodayScreen;
