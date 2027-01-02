// Full-screen level-up takeover.
//   1. A dark overlay fades in and the avatar scales up in the center.
//   2. A gold progress ring draws around it, then explodes into particles
//      (a radial confetti burst) as the ring flies apart.
//   3. "LEVEL 12: DISCIPLINED HUMAN" rises in, and a card flips in 3D from
//      the old title (or level) to the new one.
//   4. "Share to Instagram" shares a picture of the moment (phone app only).
// Motion principles: just before the burst the avatar winds up, shrinking a
// touch while the ring finishes (anticipation); the burst kicks it out
// bigger than life with the heavy haptic on the same frame (exaggeration);
// the title card keeps settling after the flip (follow-through). This is
// the app's peak moment, so it is allowed to run longer than 300 ms.
// It always uses the Dusk sky and colors: it is the moment people share, so
// it looks like GROW whatever theme is set. Over in under three seconds, and
// the buttons work from the first frame.

import * as Sharing from 'expo-sharing';
import { useTranslation } from 'react-i18next';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, type ImageSourcePropType, Modal, Platform, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';
import Button from '../../components/Button';
import ProfileAvatar from '../../components/ProfileAvatar';
import { ShareGlyph } from '../../components/icons';
import Txt from '../../components/Txt';
import { useAppSelector } from '../../store/hooks';
import { THEMES } from '../../theme/themes';
import { fonts, radius, spacing, withAlpha } from '../../theme/tokens';
import { playHaptic } from '../../lib/haptics';
import ConfettiBurst from './ConfettiBurst';
import type { LevelUpInfo } from './logic';

const SKY = require('../../../assets/images/horizon-dusk.webp') as ImageSourcePropType;
const N = THEMES.dusk.colors;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const STAGE = 230;
const RING_R = 100;
const RING_LEN = 2 * Math.PI * RING_R;
const AVATAR = 150;
const LIGHT = 340;

const ACTIONS = 176;

// Timeline (ms from open).
const RING_START = 200;
const RING_MS = 700;
const BURST_AT = RING_START + RING_MS;
const TEXT_AT = BURST_AT + 60;
const FLIP_AT = BURST_AT + 450;
const FLIP_MS = 600;
/** The wind-up before the burst. */
const CHARGE_MS = 220;

function Face({ top, bottom, label, highlight }: { top: string; bottom: string; label: string; highlight: boolean }) {
  return (
    <>
      <Txt variant="label" color={highlight ? N.accent : N.inkSoft} align="center">
        {label}
      </Txt>
      <Txt variant="heading" color={highlight ? N.gold : N.ink} align="center" style={styles.faceTop}>
        {top}
      </Txt>
      <Txt variant="caption" color={N.inkSoft} align="center">
        {bottom}
      </Txt>
    </>
  );
}

export const LevelUpModal = memo(function LevelUpModal({
  info,
  onDismiss,
}: {
  info: LevelUpInfo;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const profile = useAppSelector((state) => state.user.profile);
  const shotRef = useRef<View>(null);
  const [sharing, setSharing] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const done = reduceMotion ? 1 : 0;
  const fade = useSharedValue(done);
  const grow = useSharedValue(done);
  const ring = useSharedValue(done);
  const burst = useSharedValue(done);
  const text = useSharedValue(done);
  const flip = useSharedValue(reduceMotion ? 180 : 0);
  const charge = useSharedValue(0);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(
      t('celebrations.levelUpLevel', { toLevel: info.toLevel, toTitle: info.toTitle }),
    );
    if (reduceMotion) {
      playHaptic('levelUp');
      return undefined;
    }
    fade.value = withTiming(1, { duration: 320 });
    grow.value = withDelay(80, withSpring(1, { mass: 1, stiffness: 140, damping: 13 }));
    ring.value = withDelay(RING_START, withTiming(1, { duration: RING_MS, easing: Easing.inOut(Easing.cubic) }));
    // Anticipation: charge up as the ring closes, release on the burst.
    charge.value = withDelay(
      BURST_AT - CHARGE_MS,
      withSequence(
        withTiming(1, { duration: CHARGE_MS, easing: Easing.in(Easing.quad) }),
        withTiming(0, { duration: 90 }),
      ),
    );
    const thump = setTimeout(() => playHaptic('levelUp'), BURST_AT);
    burst.value = withDelay(BURST_AT, withTiming(1, { duration: 420, easing: Easing.out(Easing.quad) }));
    text.value = withDelay(TEXT_AT, withSpring(1, { mass: 1, stiffness: 120, damping: 15 }));
    flip.value = withDelay(
      FLIP_AT,
      withSequence(
        withTiming(186, { duration: FLIP_MS, easing: Easing.inOut(Easing.cubic) }),
        // Follow-through: overshoots a few degrees, then settles.
        withSpring(180, { mass: 0.8, stiffness: 180, damping: 9 }),
      ),
    );
    return () => clearTimeout(thump);
  }, [fade, grow, ring, burst, text, flip, charge, info.toLevel, info.toTitle, reduceMotion]);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const avatarStyle = useAnimatedStyle(() => ({
    transform: [
      // Scales up from small, then a little kick when the ring bursts.
      {
        scale:
          interpolate(grow.value, [0, 1], [0.3, 1]) *
          (1 - 0.07 * charge.value) *
          (1 + 0.14 * Math.sin(Math.PI * burst.value)),
      },
    ],
  }));
  // Brightest on the burst, then it stays as a quiet glow.
  const lightStyle = useAnimatedStyle(() => ({
    opacity: 0.25 * ring.value + 0.35 * burst.value + 0.4 * Math.sin(Math.PI * burst.value),
    transform: [{ scale: 0.8 + 0.2 * burst.value }],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: 1 - burst.value,
    transform: [{ scale: 1 + 0.35 * burst.value }],
  }));
  const ringProps = useAnimatedProps(() => ({
    strokeDashoffset: RING_LEN * (1 - ring.value),
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, text.value),
    transform: [{ translateY: 18 * (1 - text.value) }, { scale: 0.9 + 0.1 * text.value }],
  }));
  // Both faces turn together; each hides once past edge-on, which also
  // covers Android versions that ignore backfaceVisibility.
  const frontStyle = useAnimatedStyle(() => ({
    opacity: flip.value < 90 ? Math.min(1, text.value) : 0,
    transform: [{ perspective: 900 }, { rotateY: `${flip.value}deg` }],
  }));
  const backStyle = useAnimatedStyle(() => ({
    opacity: flip.value >= 90 ? 1 : 0,
    transform: [{ perspective: 900 }, { rotateY: `${flip.value - 180}deg` }],
  }));

  const headline = t('celebrations.level', { toLevel: info.toLevel, toTitle: info.toTitle });
  const front = info.titleChanged
    ? { top: info.fromTitle, bottom: t('celebrations.levelN', { level: info.fromLevel }) }
    : { top: t('celebrations.levelN', { level: info.fromLevel }), bottom: info.fromTitle };
  const back = info.titleChanged
    ? { top: info.toTitle, bottom: t('celebrations.levelNewTitle', { toLevel: info.toLevel }) }
    : { top: t('celebrations.levelN', { level: info.toLevel }), bottom: info.toTitle };

  const canShare = Platform.OS !== 'web';
  const share = useCallback(async () => {
    if (!shotRef.current) return;
    setSharing(true);
    setShareNote(null);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        setShareNote(t('celebrations.sharingIsNotAvailable'));
        return;
      }
      const uri = await captureRef(shotRef, { format: 'png', quality: 1, result: 'tmpfile' });
      // The system sheet lists Instagram (feed and stories) when installed.
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: t('celebrations.shareToInstagram'),
      });
    } catch {
      setShareNote(t('celebrations.couldNotCreateThe'));
    } finally {
      setSharing(false);
    }
  }, []);

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={onDismiss}>
      <Animated.View style={[styles.overlay, overlayStyle]} accessibilityViewIsModal>
        {/* Everything inside shotRef ends up in the shared picture. */}
        <View ref={shotRef} collapsable={false} style={styles.shot}>
          <Image source={SKY} resizeMode="cover" style={styles.sky} accessible={false} />
          <View style={styles.dim} />
          <Txt variant="label" color={N.ink} align="center">
            {t('celebrations.levelUp')}
          </Txt>
          <View style={styles.stage}>
            <Animated.View style={[styles.light, lightStyle]}>
              <Svg width={LIGHT} height={LIGHT}>
                <Defs>
                  <RadialGradient id="level-light" cx="50%" cy="50%" r="50%">
                    <Stop offset="0.3" stopColor={N.gold} stopOpacity={0.5} />
                    <Stop offset="1" stopColor={N.gold} stopOpacity={0} />
                  </RadialGradient>
                </Defs>
                <Circle cx={LIGHT / 2} cy={LIGHT / 2} r={LIGHT / 2} fill="url(#level-light)" />
              </Svg>
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, ringStyle]}>
              <Svg width={STAGE} height={STAGE} viewBox={`0 0 ${STAGE} ${STAGE}`}>
                <Circle cx={STAGE / 2} cy={STAGE / 2} r={RING_R} stroke={withAlpha(N.ink, 0.14)} strokeWidth={5} fill="none" />
                <AnimatedCircle
                  cx={STAGE / 2}
                  cy={STAGE / 2}
                  r={RING_R}
                  stroke={N.gold}
                  strokeWidth={5}
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={`${RING_LEN} ${RING_LEN}`}
                  animatedProps={ringProps}
                  // Start the stroke at 12 o'clock.
                  transform={`rotate(-90 ${STAGE / 2} ${STAGE / 2})`}
                />
              </Svg>
            </Animated.View>
            <Animated.View style={[styles.avatar, avatarStyle]}>
              <ProfileAvatar profile={profile} size={AVATAR} mood="glowing" />
            </Animated.View>
            {reduceMotion ? null : (
              <ConfettiBurst
                count={44}
                shape="radial"
                speed={620}
                durationMs={1500}
                delayMs={BURST_AT}
                at={{ x: STAGE / 2, y: STAGE / 2 }}
                color={N.gold}
              />
            )}
          </View>
          <Animated.View style={textStyle}>
            <Txt variant="display" color={N.ink} align="center" style={styles.headline}>
              {headline}
            </Txt>
          </Animated.View>
          <View style={styles.card}>
            <Animated.View style={[styles.face, frontStyle]}>
              <Face {...front} label={t('celebrations.youWere')} highlight={false} />
            </Animated.View>
            <Animated.View style={[styles.face, styles.faceBack, backStyle]}>
              <Face {...back} label={t('celebrations.youAreNow')} highlight />
            </Animated.View>
          </View>
          <Txt variant="caption" color={N.inkSoft} align="center" style={styles.brand}>
            {t('celebrations.growWhoAreYou')}
          </Txt>
        </View>
        <View style={styles.actions}>
          {canShare ? (
            <Button
              title={t('celebrations.shareToInstagram')}
              variant="secondary"
              icon={ShareGlyph}
              onPress={share}
              loading={sharing}
            />
          ) : null}
          {shareNote ? (
            <Txt variant="caption" color={N.inkSoft} align="center" style={styles.note}>
              {shareNote}
            </Txt>
          ) : null}
          <Button title={t('celebrations.keepGrowing')} onPress={onDismiss} style={styles.keep} />
        </View>
      </Animated.View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: N.paper,
  },
  shot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: spacing.xl,
    // Room for the buttons, which lie over the picture's empty ground.
    paddingBottom: ACTIONS,
    backgroundColor: N.paper,
  },
  sky: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  dim: { ...StyleSheet.absoluteFillObject, backgroundColor: withAlpha(N.paper, 0.45) },
  light: { position: 'absolute', left: (STAGE - LIGHT) / 2, top: (STAGE - LIGHT) / 2 },
  stage: {
    width: STAGE,
    height: STAGE,
    marginTop: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headline: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  card: {
    width: 260,
    height: 92,
    marginTop: spacing.md,
  },
  face: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: withAlpha(N.ink, 0.16),
    backgroundColor: withAlpha(N.paper, 0.72),
    backfaceVisibility: 'hidden',
  },
  faceBack: {
    borderColor: withAlpha(N.gold, 0.7),
  },
  faceTop: {
    marginTop: 2,
    fontFamily: fonts.bold,
  },
  brand: {
    marginTop: spacing.md,
  },
  actions: {
    position: 'absolute',
    bottom: spacing.xxl,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 360,
    paddingHorizontal: spacing.xl,
  },
  note: {
    marginTop: spacing.sm,
  },
  keep: {
    marginTop: spacing.md,
  },
});

export default LevelUpModal;
