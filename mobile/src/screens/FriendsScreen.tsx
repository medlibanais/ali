import React, { useCallback, useEffect, useMemo, useState } from 'react';
import i18n from '../i18n';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  Share,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AppStackParamList } from '../navigation/types';
import Button from '../components/Button';
import CardHeader from '../components/CardHeader';
import Chip from '../components/Chip';
import GlassCard from '../components/GlassCard';
import ProfileAvatar from '../components/ProfileAvatar';
import Screen from '../components/Screen';
import Skeleton, { SkeletonCircle, SkeletonGroup } from '../components/Skeleton';
import StateCard from '../components/StateCard';
import { useInputText } from '../components/useInputText';
import Txt from '../components/Txt';
import { useToast } from '../components/Toast';
import { ChevronGlyph, MoreGlyph } from '../components/icons';
import {
  cheerErrorText,
  friendErrorText as errorText,
  inviteResultText,
  useBlockedUsers,
  useBlockUser,
  useCheer,
  useCircle,
  useFriendRequests,
  useRedeemInvite,
  useRespondRequest,
  useSendRequest,
  useUnblockUser,
  useUnfriend,
  useUserSearch,
  type FriendRequest,
  type FriendRow,
  type SearchHit,
  type UserSearchResult,
} from '../features/friends/api';
import FriendsLeaderboard from '../features/friends/FriendsLeaderboard';
import {
  displayName,
  friendsOnly,
  inviteMessage,
  rankLeaderboard,
  type RankedRow,
} from '../features/friends/logic';
import { useFriendsXpRealtime } from '../features/friends/useFriendsXpRealtime';
import { useFriendshipRealtime } from '../features/friends/useFriendshipRealtime';
import { bestStreakLabel } from '../lib/format';
import { useAppSelector } from '../store/hooks';
import {
  borderWidth,
  colors,
  fonts,
  glassColors,
  isDarkPalette,
  layout,
  radius,
  spacing,
  themed,
  TYPE,
  withAlpha,
} from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { showAlert } from '../lib/alert';

type Section = 'friends' | 'requests' | 'find';

const SECTIONS: { key: Section; label: string }[] = [
  { key: 'friends', get label() { return i18n.t('friends.friends'); } },
  { key: 'requests', get label() { return i18n.t('friends.requests'); } },
  { key: 'find', get label() { return i18n.t('friends.find'); } },
];

function userToProfile(u: UserSearchResult) {
  return {
    photo_url: u.photo_url,
    avatar_mode: u.avatar_mode,
    avatar_config: u.avatar_config,
    first_name: u.first_name,
  };
}

const SEARCH_ACTION: Record<SearchHit['relation'], string> = {
  get none() {
    return i18n.t('friends.add');
  },
  get incoming() {
    return i18n.t('friends.accept');
  },
  get outgoing() {
    return i18n.t('friends.requested');
  },
  get friends() {
    return i18n.t('friends.friends');
  },
};

/** Only what is known: a missing level or streak is left out. */
function friendFacts(friend: FriendRow): string {
  if (!friend.stats_shared) return i18n.t('friends.statsPrivate', { username: friend.username });
  const facts: string[] = [];
  if (friend.level !== null) facts.push(i18n.t('common.level', { level: friend.level }));
  if (friend.best_streak !== null) facts.push(bestStreakLabel(friend.best_streak));
  return facts.join(' · ') || `@${friend.username}`;
}

/** An avatar, a name and one quiet line, with room for an action at the end. */
function PersonRow({
  user,
  detail,
  divider = false,
  children,
}: {
  user: UserSearchResult;
  detail: string;
  divider?: boolean;
  children?: React.ReactNode;
}) {
  useTheme();
  return (
    <View style={[styles.row, divider && styles.rowDivider]}>
      <ProfileAvatar profile={userToProfile(user)} size={44} animated={false} />
      <View style={styles.rowBody}>
        <Txt variant="bodySemi" numberOfLines={2}>
          {displayName(user)}
        </Txt>
        <Txt variant="caption">{detail}</Txt>
      </View>
      {children}
    </View>
  );
}

function PeopleSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <SkeletonGroup>
      <GlassCard variant="list">
        {Array.from({ length: rows }, (_, i) => (
          <View key={i} style={styles.row}>
            <SkeletonCircle size={44} />
            <View style={styles.rowBody}>
              <Skeleton height={14} width="55%" borderRadius={radius.xs} />
              <Skeleton height={10} width="35%" borderRadius={radius.xs} style={styles.skeletonLine} />
            </View>
          </View>
        ))}
      </GlassCard>
    </SkeletonGroup>
  );
}

export function FriendsScreen({ route }: { route?: { params?: { code?: string } } }) {
  const { t } = useTranslation();
  const inputText = useInputText();
  useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const myProfile = useAppSelector((state) => state.user.profile);
  const [section, setSection] = useState<Section>('friends');
  const [query, setQuery] = useState('');
  const myUserId = useAppSelector((state) => state.auth.userId);
  const [inviteCode, setInviteCode] = useState('');
  const isFocused = useIsFocused();

  const circle = useCircle();
  const requests = useFriendRequests();
  const search = useUserSearch(isFocused && section === 'find' ? query : '');
  const blocked = useBlockedUsers(section === 'find');
  const sendRequest = useSendRequest();
  const respond = useRespondRequest();
  const unfriend = useUnfriend();
  const block = useBlockUser();
  const unblock = useUnblockUser();
  const redeem = useRedeemInvite();
  const cheer = useCheer();
  const [pulse, setPulse] = useState<{ id: string | null; tick: number }>({ id: null, tick: 0 });
  const [now, setNow] = useState(() => Date.now());

  // Live XP from friends while this screen is on top and the Friends tab
  // is showing; channels close as soon as you leave.
  const onXpChange = useCallback((userId: string, delta: number) => {
    if (delta > 0) setPulse((p) => ({ id: userId, tick: p.tick + 1 }));
  }, []);
  useFriendsXpRealtime({
    rows: circle.data,
    enabled: isFocused && section === 'friends',
    onXpChange,
  });

  // Re-check cheer cooldowns once a minute while visible.
  useEffect(() => {
    if (!isFocused) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [isFocused]);

  const friends = useMemo(() => friendsOnly(circle.data ?? []), [circle.data]);
  const leaderboard = useMemo(() => rankLeaderboard(circle.data ?? []), [circle.data]);
  const privateCount = friends.filter((f) => !f.stats_shared).length;

  // No data yet: an error, or a request that waits for a connection. Data
  // from before stays on screen when a refresh fails.
  const circleFailed = circle.data === undefined && !circle.isLoading;
  const requestsFailed = requests.data === undefined && !requests.isLoading;
  const searchFailed = search.data === undefined && !search.searching;
  const retrySearch = () =>
    void queryClient.refetchQueries({ queryKey: ['friends', 'search'], type: 'active' });

  const incomingCount = (requests.data ?? []).filter(
    (r) => r.direction === 'incoming',
  ).length;

  // Realtime: requests, answers, unfriends and blocks refresh the lists.
  useFriendshipRealtime(myUserId);

  // An invite link opens this screen; useRedeemPendingInvite (app root)
  // connects you on its own, so show the friends list it lands in.
  useEffect(() => {
    if (route?.params?.code) setSection('friends');
  }, [route?.params?.code]);

  const shareInvite = async () => {
    const code = myProfile?.invite_code ?? '';
    try {
      await Share.share({ message: inviteMessage(code) });
    } catch {
      toast.showToast({ message: t('friends.sharingIsNotAvailable') });
    }
  };

  const redeemCode = async () => {
    const code = inviteCode.trim();
    if (code.length < 4) return;
    try {
      const result = await redeem.mutateAsync(code);
      if (result.redeemed) {
        toast.showToast({ message: t('friends.youAreConnectedWelcome') });
        setInviteCode('');
        setSection('friends');
      } else {
        toast.showToast({ message: inviteResultText(result.reason) });
      }
    } catch (e) {
      toast.showToast({ message: errorText(e) });
    }
  };

  const onError = (e: unknown) => toast.showToast({ message: errorText(e) });

  const cheerOn = (row: RankedRow) =>
    cheer.mutate(row.id, {
      onSuccess: () =>
        toast.showToast({ message: t('friends.youCheeredOn', { name: displayName(row) }) }),
      onError: (e) => toast.showToast({ message: cheerErrorText(e) }),
    });

  const confirmUnfriend = (friend: FriendRow) => {
    showAlert(t('friends.unfriend'), t('friends.removeFromYourFriends', { name: displayName(friend) }), [
      { text: t('friends.cancel'), style: 'cancel' },
      {
        text: t('friends.unfriend'),
        style: 'destructive',
        onPress: () => unfriend.mutate(friend.friendship_id, { onError }),
      },
    ]);
  };

  const confirmBlock = (userId: string, name: string) => {
    showAlert(t('friends.blockUser'), t('friends.blockTheyWillNot', { name }), [
      { text: t('friends.cancel'), style: 'cancel' },
      {
        text: t('friends.block'),
        style: 'destructive',
        onPress: () => block.mutate(userId, { onError }),
      },
    ]);
  };

  const friendOptions = (friend: FriendRow) =>
    showAlert(displayName(friend), `@${friend.username}`, [
      { text: t('friends.close'), style: 'cancel' },
      { text: t('friends.unfriend'), style: 'destructive', onPress: () => confirmUnfriend(friend) },
      {
        text: t('friends.block'),
        style: 'destructive',
        onPress: () => confirmBlock(friend.id, displayName(friend)),
      },
    ]);

  const answer = (request: FriendRequest, accept: boolean) =>
    respond.mutate(
      { friendshipId: request.friendship_id, accept },
      {
        onSuccess: () =>
          toast.showToast({
            message: accept
              ? t('friends.youAndAreNow', { name: displayName(request.user) })
              : t('friends.requestDeclined'),
          }),
        onError,
      },
    );

  const onSearchAction = (user: SearchHit) => {
    if (user.relation !== 'none' && user.relation !== 'incoming') return;
    sendRequest.mutate(user.id, {
      onSuccess: (row) =>
        toast.showToast({
          message:
            row.status === 'accepted'
              ? t('friends.youAndAreNow', { name: displayName(user) })
              : t('friends.requestSent'),
        }),
      onError,
    });
  };

  const isBusy = (id: string) =>
    (respond.isPending && respond.variables?.friendshipId === id) ||
    (unfriend.isPending && unfriend.variables === id);

  const errorCard = (title: string, onRetry: () => void) => (
    <StateCard
      title={title}
      body={t('friends.checkYourConnectionAnd')}
      action={t('friends.tryAgain')}
      onAction={onRetry}
    />
  );

  return (
    <Screen scroll contentStyle={styles.content}>
      {/* The navigation bar already shows the screen title. */}
      <View style={styles.tabs}>
        {SECTIONS.map((s) => (
          <Chip
            key={s.key}
            label={s.key === 'requests' && incomingCount > 0 ? `${s.label} (${incomingCount})` : s.label}
            selected={section === s.key}
            onPress={() => setSection(s.key)}
          />
        ))}
      </View>

      {section === 'friends' ? (
        <>
          {circleFailed ? (
            errorCard(t('friends.couldNotLoadYour'), () => void circle.refetch())
          ) : circle.data === undefined ? (
            <PeopleSkeleton />
          ) : friends.length === 0 ? (
            <StateCard title={t('friends.noFriendsYet')} body={t('friends.invitePeopleYouTrust')} />
          ) : (
            <GlassCard padded={false} style={styles.board}>
              <View style={styles.cardTop}>
                <CardHeader
                  title={t('friends.thisWeekByXp')}
                  note={privateCount > 0 ? t('friends.keepStatsPrivate', { count: privateCount }) : undefined}
                />
              </View>
              <FriendsLeaderboard
                rows={leaderboard}
                pulseId={pulse.id}
                pulseTick={pulse.tick}
                onCheer={cheerOn}
                cheeringId={cheer.isPending ? cheer.variables ?? null : null}
                now={now}
              />
            </GlassCard>
          )}

          <Button title={t('friends.inviteFriends')} onPress={shareInvite} />

          <GlassCard
            onPress={() => navigation.navigate('PartyQuests')}
            accessibilityLabel={t('friends.partyQuests')}
            style={styles.link}
          >
            <Txt variant="bodySemi" style={styles.linkText}>
              {t('friends.partyQuests')}
            </Txt>
            <ChevronGlyph color={colors.inkSoft} />
          </GlassCard>

          {friends.length > 0 ? (
            <GlassCard variant="list">
              <CardHeader title={t('friends.yourFriends', { length: friends.length })} />
              {friends.map((friend, index) => (
                <Pressable
                  key={friend.id}
                  accessibilityRole="button"
                  accessibilityLabel={t('friends.optionsFor', { name: displayName(friend) })}
                  onPress={() => friendOptions(friend)}
                  onLongPress={() => friendOptions(friend)}
                  style={({ pressed }) => pressed && styles.pressed}
                >
                  <PersonRow user={friend} detail={friendFacts(friend)} divider={index > 0}>
                    <MoreGlyph color={colors.inkSoft} />
                  </PersonRow>
                </Pressable>
              ))}
            </GlassCard>
          ) : null}
        </>
      ) : null}

      {section === 'requests' ? (
        requestsFailed ? (
          errorCard(t('friends.couldNotLoadRequests'), () => void requests.refetch())
        ) : requests.data === undefined ? (
          <PeopleSkeleton rows={2} />
        ) : requests.data.length === 0 ? (
          <StateCard title={t('friends.noPendingRequests')} body={t('friends.whenSomeoneAddsYou')} />
        ) : (
          requests.data.map((request) => {
            const busy = isBusy(request.friendship_id);
            return (
              <GlassCard key={request.friendship_id} variant="list">
                <PersonRow
                  user={request.user}
                  detail={
                    request.direction === 'incoming'
                      ? t('friends.wantsToConnect', { username: request.user.username })
                      : t('friends.waitingForThemTo')
                  }
                >
                  {request.direction === 'incoming' ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('friends.blockUser')}
                      accessibilityState={{ disabled: busy || block.isPending }}
                      disabled={busy || block.isPending}
                      onPress={() => confirmBlock(request.user.id, displayName(request.user))}
                      style={({ pressed }) => [styles.more, pressed && styles.pressed]}
                    >
                      <MoreGlyph color={colors.inkSoft} />
                    </Pressable>
                  ) : null}
                </PersonRow>
                {request.direction === 'incoming' ? (
                  <View style={styles.requestActions}>
                    {/* A Button's style is its inside, so the halves are views. */}
                    <View style={styles.half}>
                      <Button
                        title={t('friends.accept')}
                        compact
                        onPress={() => answer(request, true)}
                        disabled={busy}
                        loading={busy && respond.variables?.accept === true}
                      />
                    </View>
                    <View style={styles.half}>
                      <Button
                        title={t('friends.decline')}
                        variant="ghost"
                        compact
                        onPress={() => answer(request, false)}
                        disabled={busy}
                      />
                    </View>
                  </View>
                ) : (
                  <Button
                    title={t('friends.cancelRequest')}
                    variant="ghost"
                    compact
                    onPress={() => unfriend.mutate(request.friendship_id, { onError })}
                    disabled={busy}
                  />
                )}
              </GlassCard>
            );
          })
        )
      ) : null}

      {section === 'find' ? (
        <>
          <TextInput
            style={[styles.input, styles.search, inputText]}
            value={query}
            onChangeText={setQuery}
            placeholder={t('friends.searchByUsername')}
            placeholderTextColor={colors.inkSoft}
            maxFontSizeMultiplier={TYPE.body.maxScale}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel={t('friends.searchByUsername')}
          />
          {query.trim().length >= 2 ? (
            searchFailed ? (
              errorCard(t('friends.searchFailed'), retrySearch)
            ) : search.data === undefined ? (
              <PeopleSkeleton rows={2} />
            ) : search.data.length === 0 ? (
              <StateCard
                title={t('friends.noOneFound')}
                body={t('friends.checkTheSpellingOr')}
                action={t('friends.shareMyInviteLink')}
                onAction={() => void shareInvite()}
              />
            ) : (
              <GlassCard variant="list">
                {search.data.map((user, index) => {
                  const sending = sendRequest.isPending && sendRequest.variables === user.id;
                  const actionable = user.relation === 'none' || user.relation === 'incoming';
                  return (
                    <PersonRow key={user.id} user={user} detail={`@${user.username}`} divider={index > 0}>
                      {actionable ? (
                        <Button
                          title={SEARCH_ACTION[user.relation]}
                          variant="secondary"
                          compact
                          disabled={sending}
                          loading={sending}
                          onPress={() => onSearchAction(user)}
                          style={styles.rowButton}
                        />
                      ) : (
                        <Txt variant="caption">{SEARCH_ACTION[user.relation]}</Txt>
                      )}
                    </PersonRow>
                  );
                })}
              </GlassCard>
            )
          ) : null}

          <GlassCard>
            <CardHeader title={t('friends.haveAnInviteCode')} />
            <View style={styles.codeRow}>
              <TextInput
                style={[styles.input, styles.codeInput]}
                value={inviteCode}
                onChangeText={(text) => setInviteCode(text.toUpperCase())}
                placeholder="ABC12345"
                placeholderTextColor={colors.inkSoft}
                maxFontSizeMultiplier={TYPE.body.maxScale}
                autoCapitalize="characters"
                autoCorrect={false}
                accessibilityLabel={t('friends.inviteCode')}
              />
              <View style={styles.codeButton}>
                <Button
                  title={t('friends.connect')}
                  variant="secondary"
                  onPress={redeemCode}
                  loading={redeem.isPending}
                />
              </View>
            </View>
          </GlassCard>

          {/* No skeleton: most people have nobody blocked, so it would only flash. */}
          {blocked.data === undefined && blocked.isError ? (
            errorCard(t('friends.couldNotLoadBlocked'), () => void blocked.refetch())
          ) : blocked.data !== undefined && blocked.data.length > 0 ? (
            <GlassCard variant="list">
              <CardHeader title={t('friends.blocked', { length: blocked.data.length })} />
              {blocked.data.map((user, index) => (
                <View key={user.id} style={[styles.row, index > 0 && styles.rowDivider]}>
                  <View style={styles.blockedBody}>
                    <Txt variant="bodySemi">{displayName(user)}</Txt>
                    <Txt variant="caption">{`@${user.username}`}</Txt>
                  </View>
                  <Button
                    title={t('friends.unblock')}
                    variant="ghost"
                    compact
                    loading={unblock.isPending && unblock.variables === user.id}
                    onPress={() => unblock.mutate(user.id, { onError })}
                  />
                </View>
              ))}
            </GlassCard>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    content: {
      paddingTop: spacing.md,
      paddingBottom: spacing.xl,
      gap: layout.gap,
    },
    // Wraps instead of cutting a label: "Demandes (12)" in large type. The
    // chips bring their own space below.
    tabs: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      marginBottom: -spacing.sm,
    },
    board: {
      paddingBottom: spacing.sm,
    },
    cardTop: {
      paddingTop: spacing.lg,
      paddingHorizontal: spacing.lg,
    },
    link: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    linkText: {
      flexShrink: 1,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 64,
      paddingVertical: spacing.sm,
    },
    rowDivider: {
      borderTopWidth: borderWidth.hairline,
      borderTopColor: withAlpha(colors.ink, 0.1),
    },
    rowBody: {
      flex: 1,
      minWidth: 0,
      marginHorizontal: spacing.md,
    },
    blockedBody: {
      flex: 1,
      minWidth: 0,
    },
    rowButton: {
      minWidth: 72,
    },
    more: {
      width: layout.touch,
      height: layout.touch,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    requestActions: {
      flexDirection: 'row',
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    half: {
      flex: 1,
    },
    input: {
      minHeight: 48,
      borderWidth: borderWidth.hairline,
      borderRadius: radius.sm,
      paddingHorizontal: spacing.md,
      fontFamily: fonts.body,
      fontSize: TYPE.body.size,
      color: colors.ink,
    },
    // On the bare sky it needs the same glass as a card.
    search: {
      borderColor: isDarkPalette() ? glassColors().border : colors.line,
      backgroundColor: glassColors().fill,
    },
    // Wraps at 320 dp or in large type: the button moves below the field.
    codeRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    codeInput: {
      flexGrow: 1,
      flexBasis: 150,
      letterSpacing: 2,
      borderColor: withAlpha(colors.ink, 0.24),
      backgroundColor: withAlpha(colors.ink, 0.06),
    },
    codeButton: {
      flexGrow: 1,
    },
    skeletonLine: {
      marginTop: spacing.sm,
    },
    pressed: {
      borderRadius: radius.sm,
      backgroundColor: glassColors().pressed,
    },
  }),
);

export default FriendsScreen;
