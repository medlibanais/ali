// PillarOrbit: the heart of the Today screen. The user's avatar sits in a
// white-rimmed circle in the middle and the five pillars float around it
// like guardians on a dashed ring, each orb showing its progress today.
// Angles are degrees, 0° = right, clockwise: spirituality on top, then
// health, family, work and fun around the ellipse (Figma "Today" frame).
//
// Rendering: the orbit itself only re-renders when the avatar, mood, level
// or the tapped pillar changes. Each bubble reads its own score and quest
// counts from the store (LivePillarBubble), so completing a quest
// re-renders that one bubble. The avatar breathes faster when the life
// score is low, through a SharedValue (useLifeScoreValue), so a new score
// does not re-render it either. The float animations run on Animated values
// that survive re-renders and use the native driver on iOS/Android.

import React, { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient, RadialGradient, Stop } from 'react-native-svg';
import AvatarView from '../avatar/AvatarView';
import { useAvatarPortrait } from '../avatar/Avatar3D';
import Avatar from './Avatar';
import type { AvatarConfig, Mood } from '../avatar/types';
import { useAppSelector } from '../store/hooks';
import { useLifeScoreValue } from '../store/useLifeScoreValue';
import {
  selectPillarDone,
  selectPillarScore,
  selectPillarTotal,
} from '../store/selectors/today';
import { useHeroSource } from './HeroSource';
import { useFloat } from './Motion';
import PillarBubble, { type PillarId } from './PillarBubble';
import Txt from './Txt';
import { StarGlyph } from './icons';
import { colors, radius, softShadow, themed, withAlpha } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

export const ORBIT_ANGLES: Readonly<Record<PillarId, number>> = {
  spirituality: -90,
  health: -18,
  family: 54,
  work: 126,
  fun: 198,
};

const ORBIT_ORDER: PillarId[] = ['spirituality', 'health', 'family', 'work', 'fun'];

// Sized from the 390pt Figma frame and scaled to the screen.
const DESIGN_WIDTH = 390;
const MAX_WIDTH = 460;
const RX = 148;
const RY = 150;
const ORB = 72;
const AVATAR = 172;
const RIM = 5;
/** The light behind the avatar reaches this far past it. */
const HALO = 46;
// Room under the lowest orbs for their labels.
const LABEL_ROOM = 26;

export interface PillarOrbitProps {
  avatarConfig: AvatarConfig;
  /** Real or AI photo. When set it replaces the drawn avatar in the center. */
  photoUrl?: string | null;
  portraitOnly?: boolean;
  name?: string | null;
  level?: number;
  /** The avatar's expression (selectDayMood). */
  mood: Mood;
  expandedPillar: PillarId | null;
  /** Keep this stable (useCallback) so the bubbles can skip re-renders. */
  onPillarPress: (pillar: PillarId) => void;
  /** Tapping the avatar (opens Profile; the avatar flies there). Keep stable. */
  onAvatarPress?: () => void;
}

/** A pillar bubble wired to its own slice of the store. */
const LivePillarBubble = memo(function LivePillarBubble({
  pillar,
  size,
  expanded,
  muted,
  onPress,
}: {
  pillar: PillarId;
  size: number;
  expanded: boolean;
  muted: boolean;
  onPress: (pillar: PillarId) => void;
}) {
  const score = useAppSelector((state) => selectPillarScore(state, pillar));
  const done = useAppSelector((state) => selectPillarDone(state, pillar));
  const total = useAppSelector((state) => selectPillarTotal(state, pillar));
  return (
    <PillarBubble
      pillar={pillar}
      score={score}
      size={size}
      done={done}
      total={total}
      expanded={expanded}
      muted={muted}
      onPress={onPress}
    />
  );
});

/** The avatar (or photo) inside the floating rim. */
const OrbitAvatar = memo(function OrbitAvatar({
  avatarConfig,
  photoUrl,
  portraitOnly,
  name,
  mood,
  size,
}: {
  avatarConfig: AvatarConfig;
  photoUrl?: string | null;
  portraitOnly?: boolean;
  name?: string | null;
  mood: Mood;
  size: number;
}) {
  // The breathing pace follows the life score on the UI thread: this
  // SharedValue never changes identity, so the avatar never re-renders
  // for a score change.
  const lifeScore = useLifeScoreValue();
  const userId = useAppSelector((state) => state.auth?.userId ?? null);
  const { t } = useTranslation();
  const portrait = useAvatarPortrait(avatarConfig, mood, Boolean(portraitOnly && !photoUrl));
  return (
    <>
      <View style={[styles.avatarClip, { borderRadius: size / 2 }]}>
        {photoUrl ? (
          <Image
            source={{ uri: photoUrl }}
            style={{ width: size, height: size }}
            resizeMode="cover"
            accessibilityLabel={name ? t('avatar.avatarOf', { name }) : t('avatar.yours')}
          />
        ) : portraitOnly ? (
          <Avatar uri={portrait} size={size} name={name} />
        ) : (
          <AvatarView config={avatarConfig} size={size} mood={mood} score={lifeScore} portrait={userId ? `${userId}:today` : undefined} />
        )}
      </View>
    </>
  );
});

/** One guardian orb, drifting on its own rhythm. */
function FloatingOrb({
  index,
  left,
  top,
  children,
}: {
  index: number;
  left: number;
  top: number;
  children: React.ReactNode;
}) {
  const lift = useFloat(5, 3000 + index * 260, index * 380);
  return (
    <Animated.View
      style={[styles.orb, { left, top, transform: [{ translateY: lift }] }]}
    >
      {children}
    </Animated.View>
  );
}

function PillarOrbitBase({
  avatarConfig,
  photoUrl,
  portraitOnly,
  name,
  level,
  mood,
  expandedPillar,
  onPillarPress,
  onAvatarPress,
}: PillarOrbitProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  // Profile's avatar starts its flight from here (see components/Hero).
  const heroRef = useHeroSource('avatar');
  const { width } = useWindowDimensions();
  const k = Math.min(MAX_WIDTH, width) / DESIGN_WIDTH;
  const rx = RX * k;
  const ry = RY * k;
  const orb = Math.round(ORB * k);
  const avatar = Math.round(AVATAR * k);
  const boxW = Math.round(2 * rx + orb);
  const boxH = Math.round(2 * ry + orb);
  const cx = boxW / 2;
  const cy = boxH / 2;
  const avatarLift = useFloat(3, 3600);
  // The shadow stays on the floor and narrows as the avatar rises.
  const shadowScale = avatarLift.interpolate({ inputRange: [-3, 0], outputRange: [0.9, 1], extrapolate: 'clamp' });
  const halo = avatar + 2 * HALO;

  // Above the rim light, so the ring never crosses it.
  const badge =
    level !== undefined ? (
      <View style={styles.levelBadge}>
        <StarGlyph size={13} />
        <Txt variant="label" color={colors.onAccent} style={styles.levelText}>
          {t('common.levelShort', { level })}
        </Txt>
      </View>
    ) : null;

  return (
    <View style={styles.outer}>
      <View
        style={{ width: boxW, height: boxH + LABEL_ROOM }}
        accessibilityLabel={t('pillarBubble.orbitA11y')}
      >
        <Svg width={boxW} height={boxH} style={StyleSheet.absoluteFill}>
          {/* dashed guard ring */}
          <Ellipse
            cx={cx}
            cy={cy}
            rx={rx}
            ry={ry}
            stroke={withAlpha(colors.ink, 0.14)}
            strokeWidth={1.5}
            strokeDasharray="4 7"
            fill="none"
          />
        </Svg>

        {/* The glow of the sky behind the avatar. */}
        <View pointerEvents="none" style={[styles.orb, { left: cx - halo / 2, top: cy - halo / 2 }]}>
          <Svg width={halo} height={halo}>
            <Defs>
              <RadialGradient id="orbit-halo" cx="50%" cy="50%" r="50%">
                <Stop offset="0.6" stopColor={colors.accent} stopOpacity={0.34} />
                <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={halo / 2} cy={halo / 2} r={halo / 2} fill="url(#orbit-halo)" />
          </Svg>
        </View>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.orb,
            { left: cx - avatar * 0.4, top: cy + avatar / 2 - 2, transform: [{ scaleX: shadowScale }] },
          ]}
        >
          <Svg width={avatar * 0.8} height={22}>
            <Defs>
              <RadialGradient id="orbit-floor" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor={theme.dark ? colors.paper : colors.ink} stopOpacity={theme.dark ? 0.5 : 0.16} />
                <Stop offset="1" stopColor={theme.dark ? colors.paper : colors.ink} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={avatar * 0.4} cy={11} rx={avatar * 0.4} ry={11} fill="url(#orbit-floor)" />
          </Svg>
        </Animated.View>

        <Animated.View
          pointerEvents="none"
          style={[
            styles.avatarRing,
            {
              width: avatar,
              height: avatar,
              borderRadius: avatar / 2,
              left: cx - avatar / 2,
              top: cy - avatar / 2,
              padding: RIM,
              transform: [{ translateY: avatarLift }],
            },
          ]}
        >
          {/* Measured by the Profile hero flight (plain View: measurable everywhere). */}
          <View ref={heroRef} collapsable={false} style={StyleSheet.absoluteFill} />
          <OrbitAvatar
            avatarConfig={avatarConfig}
            photoUrl={photoUrl}
            portraitOnly={portraitOnly}
            name={name}
            mood={mood}
            size={avatar - RIM * 2}
          />
          {/* Rim light: cool from the sky above, warm from the horizon. */}
          <Svg width={avatar} height={avatar} style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="orbit-rim" x1="0.15" y1="0" x2="0.85" y2="1">
                <Stop offset="0" stopColor={colors.accent} stopOpacity={0.95} />
                <Stop offset="0.5" stopColor={colors.ink} stopOpacity={0.14} />
                <Stop offset="1" stopColor={colors.gold} stopOpacity={0.9} />
              </LinearGradient>
            </Defs>
            <Circle cx={avatar / 2} cy={avatar / 2} r={avatar / 2 - 1} stroke="url(#orbit-rim)" strokeWidth={2} fill="none" />
          </Svg>
          {badge}
        </Animated.View>

        {onAvatarPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('today.openYourProfile')}
            onPress={onAvatarPress}
            style={{
              position: 'absolute',
              width: avatar,
              height: avatar,
              borderRadius: avatar / 2,
              left: cx - avatar / 2,
              top: cy - avatar / 2,
            }}
          />
        ) : null}

        {ORBIT_ORDER.map((pillar, index) => {
          const angle = (ORBIT_ANGLES[pillar] * Math.PI) / 180;
          return (
            <FloatingOrb
              key={pillar}
              index={index}
              left={cx + Math.cos(angle) * rx - orb / 2}
              top={cy + Math.sin(angle) * ry - orb / 2}
            >
              <LivePillarBubble
                pillar={pillar}
                size={orb}
                expanded={expandedPillar === pillar}
                muted={expandedPillar !== null && expandedPillar !== pillar}
                onPress={onPillarPress}
              />
            </FloatingOrb>
          );
        })}
      </View>
    </View>
  );
}

export const PillarOrbit = memo(PillarOrbitBase);

const styles = themed(() =>
  StyleSheet.create({
    outer: {
      width: '100%',
      alignItems: 'center',
    },
    avatarRing: {
      position: 'absolute',
      backgroundColor: colors.glass ? withAlpha(colors.card, 0.5) : colors.card,
      ...(colors.glass ? null : softShadow(3)),
    },
    avatarClip: {
      flex: 1,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    levelBadge: {
      position: 'absolute',
      right: -2,
      bottom: 10,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.accent,
      borderWidth: 2,
      borderColor: colors.card,
    },
    levelText: {
      marginStart: 4,
    },
    orb: {
      position: 'absolute',
    },
  }),
);

export default PillarOrbit;
