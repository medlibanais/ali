import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n, { appLocale } from '../i18n';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { CompositeScreenProps, useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFold } from '../components/Accordion';
import Backdrop from '../components/Backdrop';
import BecomingCard from '../components/BecomingCard';
import BigNumber from '../components/BigNumber';
import CardHeader from '../components/CardHeader';
import { CardError, CardHeaderSkeleton, ListCardSkeleton } from '../components/CardStates';
import GlassCard from '../components/GlassCard';
import Hairline from '../components/Hairline';
import { FadeInUp, PressableScale } from '../components/Motion';
import { HeroTarget } from '../components/Hero';
import ProfileAvatar from '../components/ProfileAvatar';
import Screen from '../components/Screen';
import Skeleton, { SkeletonCircle, SkeletonGroup } from '../components/Skeleton';
import Txt from '../components/Txt';
import LanguagePicker from '../components/LanguagePicker';
import { LANGUAGE_OPTIONS } from '../i18n/languages';
import { useToast } from '../components/Toast';
import {
  BackdropGlyph,
  BellGlyph,
  CameraGlyph,
  ChevronGlyph,
  FaceGlyph,
  IconProps,
  ClockGlyph,
  EyeGlyph,
  LockGlyph,
  StarGlyph,
  HelpGlyph,
  PencilGlyph,
  SettingsGlyph,
  GlobeGlyph,
  ShareGlyph,
  ShieldCheckGlyph,
  SparklesGlyph,
  UserGlyph,
} from '../components/icons';
import { useDemo } from '../features/demo/useDemo';
import EditAnswers from '../features/interview/EditAnswers';
import ShareProfileSheet from '../features/share/ShareProfileSheet';
import { levelProgress, xpToNextLevel } from '../lib/levels';
import { buildAccountExport, ExportError } from '../features/account/exportData';
import { supabase } from '../lib/supabase';
import type { AppStackParamList, MainTabParamList } from '../navigation/types';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { logout } from '../store/slices/authSlice';
import { fetchProfile } from '../store/slices/userSlice';
import {
  fetchGamification,
  titleForLevel,
} from '../store/slices/gamificationSlice';
import { setTheme } from '../store/slices/themeSlice';
import {
  accentInk,
  borderWidth,
  colors,
  glassColors,
  layout,
  PILLAR_LABELS,
  radius,
  softSurface,
  spacing,
  themed,
  withAlpha,
} from '../theme/tokens';
import { THEME_LIST } from '../theme/themes';
import { useTheme } from '../theme/useTheme';
import { showAlert } from '../lib/alert';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Profile'>,
  NativeStackScreenProps<AppStackParamList>
>;

const AVATAR = 112;

type SectionKey = 'avatar' | 'theme' | 'language' | 'privacy' | 'help';

/** A row inside an opened settings row. */
function SubRow({
  label,
  value,
  onPress,
  danger = false,
  icon: Icon,
}: {
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  icon?: (props: IconProps) => React.ReactElement;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.subRow, pressed && onPress && styles.pressed]}
    >
      <View style={styles.subLeft}>
        {Icon ? <Icon size={18} color={danger ? colors.danger : colors.inkSoft} /> : null}
        <Txt
          variant="body"
          color={danger ? colors.danger : colors.ink}
          style={Icon ? styles.subLabel : undefined}
        >
          {label}
        </Txt>
      </View>
      <View style={styles.subRight}>
        {value ? (
          <Txt variant="caption" color={colors.inkSoft} style={styles.subValue} numberOfLines={1}>
            {value}
          </Txt>
        ) : null}
        {onPress ? <ChevronGlyph /> : null}
      </View>
    </Pressable>
  );
}

/** One settings row: icon, label, the current choice if there is one, and a chevron. */
function SettingsRow({
  icon,
  label,
  detail,
  open,
  onPress,
  testID,
}: {
  icon: React.ReactNode;
  label: string;
  detail?: string;
  /** Undefined for rows that navigate instead of opening in place. */
  open?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={open === undefined ? undefined : { expanded: open }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.iconWell}>{icon}</View>
      <View style={styles.rowText}>
        <Txt variant="bodySemi">{label}</Txt>
        {detail ? (
          <Txt variant="caption" numberOfLines={2}>
            {detail}
          </Txt>
        ) : null}
      </View>
      <View style={open ? (i18n.dir(i18n.language) === 'rtl' ? styles.chevronOpenRtl : styles.chevronOpen) : undefined}>
        <ChevronGlyph color={colors.inkSoft} />
      </View>
    </Pressable>
  );
}

function SettingsGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <GlassCard variant="list">
      <CardHeader title={title} />
      {children}
    </GlassCard>
  );
}

function ProfileSkeleton() {
  return (
    <SkeletonGroup style={styles.skeleton}>
      <Skeleton width={180} height={34} />
      <View style={styles.identity}>
        <SkeletonCircle size={AVATAR} />
        <Skeleton width={120} height={25} />
      </View>
      <GlassCard>
        <CardHeaderSkeleton />
        <Skeleton height={8} />
      </GlassCard>
      <GlassCard>
        <ListCardSkeleton rows={4} />
      </GlassCard>
    </SkeletonGroup>
  );
}

export function ProfileScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const demo = useDemo();
  const theme = useTheme();
  const dispatch = useAppDispatch();
  const toast = useToast();
  const fold = useFold();
  const { profile, goals, error } = useAppSelector((state) => state.user);
  const gamification = useAppSelector((state) => state.gamification);
  const [exporting, setExporting] = useState(false);
  const [openSection, setOpenSection] = useState<SectionKey | null>(null);
  const [sharing, setSharing] = useState(false);
  const [editingAnswers, setEditingAnswers] = useState(false);

  useEffect(() => {
    dispatch(fetchProfile());
  }, [dispatch]);

  useFocusEffect(
    useCallback(() => {
      dispatch(fetchGamification());
    }, [dispatch]),
  );

  const toggle = (key: SectionKey) => {
    fold();
    setOpenSection((cur) => (cur === key ? null : key));
  };

  const exportData = async () => {
    setExporting(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error(i18n.t('errors.notSignedIn'));

      const exported = await buildAccountExport({ id: user.id, email: user.email });
      const payload = JSON.stringify(exported, null, 2);
      try {
        await Share.share({ message: payload });
      } catch {
        toast.showToast({
          message: t('profile.yourExportIsReady'),
        });
      }
    } catch (error) {
      // Say which part failed; never hand over a partial export.
      toast.showToast({
        message:
          error instanceof ExportError
            ? t('profile.exportFailedPart', { part: error.section })
            : error instanceof Error
              ? error.message
              : t('profile.exportIsNotAvailable'),
      });
    } finally {
      setExporting(false);
    }
  };

  const deleteAccount = () => {
    showAlert(
      t('profile.deleteAccount'),
      t('profile.thisPermanentlyRemovesYour'),
      [
        { text: t('profile.keepMyAccount'), style: 'cancel' },
        {
          text: t('profile.continue'),
          style: 'destructive',
          onPress: () => {
            showAlert(
              t('profile.areYouCertain'),
              t('profile.everythingTiedToThis'),
              [
                { text: t('profile.cancel'), style: 'cancel' },
                {
                  text: t('profile.deletePermanently'),
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      const { error } = await supabase.functions.invoke(
                        'delete-account',
                      );
                      if (error) throw error;
                      toast.showToast({
                        message: t('profile.yourAccountHasBeen'),
                      });
                      dispatch(logout());
                    } catch (error) {
                      toast.showToast({
                        message:
                          error instanceof Error
                            ? error.message
                            : t('profile.couldNotDeleteThe'),
                      });
                    }
                  },
                },
              ],
            );
          },
        },
      ],
    );
  };

  const confirmLogout = () => {
    showAlert(t('profile.signOut'), t('profile.youCanSignBack'), [
      { text: t('profile.stay'), style: 'cancel' },
      {
        text: t('profile.signOut'),
        style: 'destructive',
        onPress: () => dispatch(logout()),
      },
    ]);
  };

  const title = gamification.currentTitle ?? titleForLevel(gamification.level);
  const totalXp = gamification.totalXp;
  const toNext = xpToNextLevel(totalXp);
  const progress = levelProgress(totalXp);
  const streak = gamification.currentStreak;

  return (
    <Screen scroll contentStyle={styles.page}>
      <Backdrop
        height={620}
        blobs={[
          { x: 0.1, y: 120, r: 240, color: colors.accent, strength: 0.14 },
          { x: 0.95, y: 380, r: 230, color: colors.pillar.spirituality, strength: 0.12 },
        ]}
      />
      {!profile && !error ? (
        <ProfileSkeleton />
      ) : (
        <>
          <Txt variant="title" accessibilityRole="header">
            {t('profile.yourProfile')}
          </Txt>

          {profile ? (
            <FadeInUp style={styles.identity}>
              <HeroTarget heroKey="avatar">
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={t('profile.editYourAvatar')}
                  onPress={() => navigation.navigate('AvatarCreator')}
                  pressedScale={0.95}
                  style={styles.avatarRim}
                >
                  <ProfileAvatar profile={profile} size={AVATAR - 12} mood="happy" />
                  <View style={styles.avatarEdit} pointerEvents="none">
                    <PencilGlyph color={accentInk()} />
                  </View>
                </PressableScale>
              </HeroTarget>
              <View style={styles.identityText}>
                <Txt variant="heading" numberOfLines={2}>
                  {profile.first_name || t('profile.you')}
                </Txt>
                {profile.username ? (
                  // On the bare sky, where the softer ink is too weak.
                  <Txt variant="caption" color={colors.ink} numberOfLines={1}>
                    {`@${profile.username}`}
                  </Txt>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('profile.shareProfile')}
                  onPress={() => setSharing(true)}
                  style={({ pressed }) => [styles.actionPill, pressed && styles.pressed]}
                >
                  <ShareGlyph size={16} color={accentInk()} />
                  <Txt variant="bodySemi" color={accentInk()} style={styles.actionText}>
                    {t('profile.share')}
                  </Txt>
                </Pressable>
              </View>
            </FadeInUp>
          ) : (
            // The settings below still work, sign-out included.
            <GlassCard>
              <CardError onRetry={() => void dispatch(fetchProfile())} />
            </GlassCard>
          )}

          <FadeInUp delay={60}>
            <GlassCard>
              {gamification.loaded ? (
                <>
                  <CardHeader
                    title={t('profile.level', { level: gamification.level, title })}
                    chip={streak > 0 ? t('dashboard.streakMeta', { count: streak }) : undefined}
                    value={<BigNumber value={totalXp} revealKey="profile.xp" />}
                    unit={t('dashboard.unitXp')}
                  />
                  <View style={styles.xpTrack}>
                    <View style={[styles.xpFill, { width: `${Math.round(progress * 100)}%` }]} />
                  </View>
                  {toNext > 0 ? (
                    <Txt variant="caption" style={styles.toNext}>
                      {t('profile.xpToLevel', {
                        xp: toNext.toLocaleString(appLocale()),
                        level: gamification.level + 1,
                      })}
                    </Txt>
                  ) : null}
                </>
              ) : gamification.error && !gamification.loading ? (
                <CardError onRetry={() => void dispatch(fetchGamification())} />
              ) : (
                <SkeletonGroup>
                  <CardHeaderSkeleton />
                  <Skeleton height={8} />
                </SkeletonGroup>
              )}
            </GlassCard>
          </FadeInUp>

          {profile && profile.avatar_mode !== 'photo' ? (
            <FadeInUp delay={120}>
              <BecomingCard
                avatarConfig={profile.avatar_config}
                onEdit={(who) => navigation.navigate('AvatarCreator', { who })}
              />
            </FadeInUp>
          ) : null}

          {/* Settings, grouped by what they are about. */}
          <FadeInUp delay={180} style={styles.groups}>
            <SettingsGroup title={t('profile.you')}>
              <SettingsRow
                icon={<FaceGlyph size={20} color={colors.ink} />}
                label={t('profile.avatarPhoto')}
                open={openSection === 'avatar'}
                onPress={() => toggle('avatar')}
              />
              {openSection === 'avatar' ? (
                <View style={styles.subList}>
                  <SubRow
                    icon={PencilGlyph}
                    label={t('profile.editAvatar')}
                    onPress={() => navigation.navigate('AvatarCreator')}
                  />
                  <SubRow
                    icon={SparklesGlyph}
                    label={t('profile.aiAvatarFromA')}
                    onPress={() => navigation.navigate('AiAvatar')}
                  />
                  <SubRow
                    icon={CameraGlyph}
                    label={t('profile.profilePicture')}
                    value={
                      !profile
                        ? undefined
                        : profile.avatar_mode === 'ai'
                          ? t('profile.aiAvatar')
                          : profile.avatar_mode === 'photo'
                            ? t('profile.photo')
                            : t('profile.avatar')
                    }
                    onPress={() => navigation.navigate('EditPhoto')}
                  />
                </View>
              ) : null}
              <Hairline style={styles.divider} />
              <SettingsRow
                icon={<BackdropGlyph size={20} color={colors.ink} />}
                label={t('profile.appearance')}
                detail={t('profile.theme', { name: t(`themes.${theme.id}`) })}
                open={openSection === 'theme'}
                onPress={() => toggle('theme')}
              />
              {openSection === 'theme' ? (
                <View style={[styles.subList, styles.themeBlock]}>
                  <View style={styles.themeGrid}>
                    {THEME_LIST.map((option) => {
                      const selected = option.id === theme.id;
                      return (
                        <Pressable
                          key={option.id}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          accessibilityLabel={t('profile.theme', { name: t(`themes.${option.id}`) })}
                          onPress={() => dispatch(setTheme(option.id))}
                          style={({ pressed }) => [styles.themeOption, pressed && styles.pressed]}
                        >
                          <View
                            style={[
                              styles.swatch,
                              {
                                backgroundColor: option.colors.paper,
                                borderColor: selected ? option.colors.accent : option.colors.line,
                              },
                              selected && styles.swatchSelected,
                            ]}
                          >
                            <View style={[styles.swatchAccent, { backgroundColor: option.colors.accent }]} />
                          </View>
                          <Txt
                            variant="caption"
                            color={selected ? accentInk() : colors.inkSoft}
                            align="center"
                            style={styles.themeName}
                          >
                            {t(`themes.${option.id}`)}
                          </Txt>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </SettingsGroup>

            <SettingsGroup title={t('profile.growth')}>
              <SettingsRow
                testID="profile-answers"
                icon={<SettingsGlyph />}
                label={t('answers.title')}
                detail={
                  goals?.focus_pillar
                    ? t('answers.focusValue', { pillar: PILLAR_LABELS[goals.focus_pillar] })
                    : undefined
                }
                onPress={() => setEditingAnswers(true)}
              />
              <Hairline style={styles.divider} />
              <SettingsRow
                icon={<StarGlyph size={20} color={colors.ink} />}
                label={t('profile.achievements')}
                onPress={() => navigation.navigate('Achievements')}
              />
              <Hairline style={styles.divider} />
              <SettingsRow
                icon={<UserGlyph />}
                label={t('profile.friends')}
                onPress={() => navigation.navigate('Friends')}
              />
            </SettingsGroup>

            <SettingsGroup title={t('profile.preferences')}>
              <SettingsRow
                icon={<GlobeGlyph size={20} color={colors.ink} />}
                label={t('language.title')}
                detail={
                  LANGUAGE_OPTIONS.find((option) => option.code === i18n.language)?.nativeName ??
                  'English'
                }
                open={openSection === 'language'}
                onPress={() => toggle('language')}
              />
              {openSection === 'language' ? (
                <View style={styles.subList}>
                  <LanguagePicker />
                </View>
              ) : null}
              <Hairline style={styles.divider} />
              <SettingsRow
                icon={<BellGlyph size={20} color={colors.ink} />}
                label={t('profile.reminders')}
                onPress={() => navigation.navigate('NotificationSettings')}
              />
              <Hairline style={styles.divider} />
              <SettingsRow
                icon={<ClockGlyph size={20} color={colors.ink} />}
                label={t('profile.timezone')}
                detail={profile?.timezone}
                onPress={() => navigation.navigate('TimezonePicker')}
              />
              <Hairline style={styles.divider} />
              <SettingsRow
                icon={<EyeGlyph size={20} color={colors.ink} />}
                label={t('demo.title')}
                detail={t(demo.active ? 'demo.leave' : 'demo.detail')}
                onPress={demo.active ? demo.stop : demo.start}
              />
            </SettingsGroup>

            <SettingsGroup title={t('profile.accountHelp')}>
              <SettingsRow
                icon={<HelpGlyph />}
                label={t('profile.helpSupport')}
                open={openSection === 'help'}
                onPress={() => toggle('help')}
              />
              {openSection === 'help' ? (
                <View style={styles.subList}>
                  <SubRow
                    label={t('profile.askYourCoach')}
                    onPress={() => navigation.navigate('MainTabs', { screen: 'Coach' })}
                  />
                  <SubRow label={t('profile.termsOfService')} onPress={() => navigation.navigate('TermsOfService')} />
                </View>
              ) : null}
              <Hairline style={styles.divider} />
              <SettingsRow
                icon={<ShieldCheckGlyph />}
                label={t('profile.privacyData')}
                open={openSection === 'privacy'}
                onPress={() => toggle('privacy')}
              />
              {openSection === 'privacy' ? (
                <View style={styles.subList}>
                  <SubRow label={t('profile.privacyPolicy')} onPress={() => navigation.navigate('PrivacyPolicy')} />
                  <SubRow
                    label={exporting ? t('profile.preparingExport') : t('profile.exportMyData')}
                    onPress={exporting ? undefined : exportData}
                  />
                  <SubRow label={t('profile.deleteAccount')} danger onPress={deleteAccount} />
                </View>
              ) : null}
              <Hairline style={styles.divider} />
              <SettingsRow
                icon={<LockGlyph size={20} color={colors.ink} />}
                label={t('profile.signOut')}
                onPress={confirmLogout}
              />
            </SettingsGroup>
          </FadeInUp>
        </>
      )}
      <ShareProfileSheet visible={sharing} onClose={() => setSharing(false)} />
      {editingAnswers ? <EditAnswers onClose={() => setEditingAnswers(false)} /> : null}
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    pressed: {
      opacity: 0.7,
    },
    // Leaves room for the demo badge, which hangs in the middle of the top edge.
    page: {
      paddingTop: spacing.xxl + spacing.xs,
      gap: layout.gap,
    },
    skeleton: {
      gap: layout.gap,
    },
    groups: {
      gap: layout.gap,
    },
    identity: {
      flexDirection: 'row',
      alignItems: 'center',
      marginVertical: spacing.sm,
      // Above the cards below, so the avatar flying in from Today
      // (HeroTarget) passes over them. No background, so no shadow.
      zIndex: 2,
      elevation: 12,
    },
    avatarRim: {
      width: AVATAR,
      height: AVATAR,
      borderRadius: AVATAR / 2,
      alignItems: 'center',
      justifyContent: 'center',
      ...softSurface(2),
    },
    avatarEdit: {
      position: 'absolute',
      end: 0,
      bottom: 0,
      width: 32,
      height: 32,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: borderWidth.hairline,
      borderColor: withAlpha(colors.ink, 0.24),
      backgroundColor: colors.card,
    },
    identityText: {
      flex: 1,
      alignItems: 'flex-start',
      marginStart: spacing.lg,
      gap: spacing.xs,
    },
    actionPill: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: layout.touch,
      marginTop: spacing.xs,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.pill,
      borderWidth: borderWidth.hairline,
      borderColor: withAlpha(colors.accent, 0.35),
      backgroundColor: glassColors().fill,
    },
    actionText: {
      marginStart: spacing.sm,
    },
    xpTrack: {
      height: 8,
      borderRadius: 4,
      backgroundColor: withAlpha(colors.ink, 0.12),
      overflow: 'hidden',
    },
    xpFill: {
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.gold,
    },
    toNext: {
      marginTop: spacing.sm,
    },
    subLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 1,
    },
    subLabel: {
      marginStart: spacing.md,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 60,
      paddingVertical: spacing.sm,
    },
    iconWell: {
      width: 36,
      height: 36,
      borderRadius: radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: withAlpha(colors.ink, 0.08),
    },
    rowText: {
      flex: 1,
      marginStart: spacing.md,
    },
    chevronOpen: {
      transform: [{ rotate: '90deg' }],
    },
    // The chevron is mirrored in right-to-left, so it turns the other way.
    chevronOpenRtl: {
      transform: [{ rotate: '-90deg' }],
    },
    divider: {
      backgroundColor: withAlpha(colors.ink, 0.1),
    },
    subList: {
      marginStart: 48,
      paddingBottom: spacing.sm,
    },
    subRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: layout.touch,
      paddingVertical: spacing.xs,
    },
    subRight: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 1,
      marginStart: spacing.md,
    },
    subValue: {
      marginEnd: spacing.xs,
      flexShrink: 1,
    },
    // The full width of the card, so "Parchment" fits at a large font size.
    themeBlock: {
      marginStart: 0,
    },
    themeGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    themeOption: {
      width: '33.33%',
      alignItems: 'center',
      paddingVertical: spacing.sm,
    },
    swatch: {
      width: 40,
      height: 40,
      borderRadius: 20,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    swatchSelected: {
      borderWidth: 2.5,
    },
    swatchAccent: {
      width: 16,
      height: 16,
      borderRadius: 8,
    },
    themeName: {
      marginTop: spacing.xs,
    },
  }),
);

export default ProfileScreen;
