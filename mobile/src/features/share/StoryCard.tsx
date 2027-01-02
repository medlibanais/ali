// StoryCard: a 9:16 picture for Instagram, WhatsApp and Snapchat stories.
// Every size comes from `width`, so the preview and the 1080x1920 image that
// is shared have the same layout, whatever the phone.
//
// It always wears the Dusk sky, whatever theme the app is set to: it is
// GROW's public face. It says what the user is proud of and nothing more: a
// sentence, the avatar in its ring of pillars, and three numbers. A weak
// pillar has no name or number here.

import React from 'react';
import i18n, { appLocale } from '../../i18n';
import { Image, type ImageSourcePropType, StyleSheet, Text, TextProps, View } from 'react-native';
import { arabicFontFor } from '../../theme/fonts';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import ProfileAvatar, { type ProfileAvatarProps } from '../../components/ProfileAvatar';
import { SparklesGlyph } from '../../components/icons';
import { isDemo } from '../../lib/demoMode';
import { parseAccent } from '../../lib/accentText';
import { ARABIC_LINE } from '../../theme/type';
import { fonts, PILLARS, Pillar, withAlpha } from '../../theme/tokens';
import { THEMES } from '../../theme/themes';

export const STORY_ASPECT = 16 / 9;

const C = THEMES.dusk.colors;
const SKY = require('../../../assets/images/horizon-dusk.webp') as ImageSourcePropType;

export interface StoryCardData {
  profile: ProfileAvatarProps['profile'];
  firstName: string | null;
  /** null = not known; drawn as a dash, never as 0. */
  score: number | null;
  pillars: Partial<Record<Pillar, number>>;
  streak: number | null;
  level: number;
  levelTitle: string;
  weekAvg: number | null;
}

/** The sentence on the card, with its key phrase marked. */
export function storyHeadline(streak: number | null): string {
  return streak !== null && streak >= 2 ? i18n.t('story.headlineStreak', { count: streak }) : i18n.t('story.headlineStart');
}

/** SVG arc from angle a0 to a1 (degrees, 0 = 3 o'clock) on a circle. */
function arc(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const rad = (a: number) => (a * Math.PI) / 180;
  const x0 = cx + r * Math.cos(rad(a0));
  const y0 = cy + r * Math.sin(rad(a0));
  const x1 = cx + r * Math.cos(rad(a1));
  const y1 = cy + r * Math.sin(rad(a1));
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
}

function clamp(v: number | undefined): number {
  return Math.max(0, Math.min(100, Math.round(v ?? 0)));
}

export function StoryCard({ data, width }: { data: StoryCardData; width: number }) {
  const u = width / 360; // design unit: layout is drawn on a 360x640 grid
  const height = width * STORY_ASPECT;
  const name = data.firstName?.trim() || i18n.t('story.me');
  const today = new Date().toLocaleDateString(appLocale(), { weekday: 'short', month: 'short', day: 'numeric' });
  const number = (v: number | null) => (v === null ? '–' : v.toLocaleString(appLocale()));

  // Pillar ring around the avatar: five 72° arcs with small gaps.
  const ring = 212 * u;
  const rc = ring / 2;
  const rr = rc - 4 * u;
  const stroke = 4 * u;
  const gap = 9;
  const light = 330 * u;

  return (
    <View collapsable={false} style={[styles.root, { width, height, padding: 24 * u, backgroundColor: C.paper }]}>
      <Image source={SKY} resizeMode="cover" style={{ position: 'absolute', left: 0, top: 0, width, height }} accessible={false} />

      <View style={styles.row}>
        <View style={styles.brand}>
          <SparklesGlyph size={15 * u} color={C.ink} />
          <StoryText style={[styles.strong, { fontSize: 13 * u, letterSpacing: 2.4 * u, marginStart: 7 * u, color: C.ink }]}>
            GROW
          </StoryText>
        </View>
        <StoryText style={[styles.quiet, { fontSize: 11 * u, color: withAlpha(C.ink, 0.8) }]}>{today}</StoryText>
      </View>

      <StoryText style={[styles.quiet, { fontSize: 34 * u, lineHeight: 41 * u, letterSpacing: -0.9 * u, marginTop: 24 * u, color: C.ink }]}>
        {parseAccent(storyHeadline(data.streak)).map((span, i) => (
          <StoryText key={i} style={{ color: span.accent ? C.accentText ?? C.accent : C.ink }}>
            {span.text}
          </StoryText>
        ))}
      </StoryText>

      <View style={styles.center}>
        <View style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={light} height={light} style={{ position: 'absolute', left: (ring - light) / 2, top: (ring - light) / 2 }}>
            <Defs>
              <RadialGradient id="storyLight" cx="50%" cy="50%" r="50%">
                <Stop offset="0.5" stopColor={C.gold} stopOpacity={0.42} />
                <Stop offset="1" stopColor={C.gold} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={light / 2} cy={light / 2} r={light / 2} fill="url(#storyLight)" />
          </Svg>
          <Svg width={ring} height={ring} style={StyleSheet.absoluteFill}>
            {PILLARS.map((p, i) => {
              const a0 = -90 + i * 72 + gap / 2;
              const a1 = a0 + 72 - gap;
              const v = clamp(data.pillars[p]);
              const line = { strokeWidth: stroke, strokeLinecap: 'round' as const, fill: 'none' };
              return (
                <React.Fragment key={p}>
                  <Path d={arc(rc, rc, rr, a0, a1)} stroke={withAlpha(C.ink, 0.22)} {...line} />
                  {v > 0 ? (
                    <Path d={arc(rc, rc, rr, a0, a0 + Math.max(2, ((a1 - a0) * v) / 100))} stroke={C.pillar[p]} {...line} />
                  ) : null}
                </React.Fragment>
              );
            })}
          </Svg>
          <View
            style={[
              styles.avatar,
              { width: 186 * u, height: 186 * u, borderRadius: 93 * u, backgroundColor: withAlpha(C.paper, 0.72), borderColor: withAlpha(C.ink, 0.22) },
            ]}
          >
            <ProfileAvatar profile={data.profile} size={182 * u} animated={false} mood="happy" />
          </View>
        </View>
        <StoryText style={[styles.strong, { fontSize: 19 * u, lineHeight: 25 * u, marginTop: 14 * u, color: C.ink }]} numberOfLines={1}>
          {name}
        </StoryText>
        <StoryText style={[styles.quiet, { fontSize: 12 * u, lineHeight: 17 * u, color: withAlpha(C.ink, 0.8) }]} numberOfLines={1}>
          {i18n.t('story.titleLevel', { title: data.levelTitle, level: data.level })}
        </StoryText>
      </View>

      <View
        style={[
          styles.stats,
          { borderRadius: 22 * u, paddingVertical: 16 * u, backgroundColor: withAlpha(C.paper, 0.62), borderColor: withAlpha(C.ink, 0.16) },
        ]}
      >
        {[
          { value: data.streak, label: i18n.t('story.dayStreak', { count: data.streak ?? 0 }) },
          { value: data.score, label: i18n.t('story.scoreToday') },
          { value: data.weekAvg, label: i18n.t('story.avgWeek') },
        ].map(({ value, label }, i) => (
          <View key={label} style={[styles.stat, i > 0 && { borderStartWidth: u, borderColor: withAlpha(C.ink, 0.14) }]}>
            <StoryText style={[styles.thin, { fontSize: 38 * u, lineHeight: 44 * u, letterSpacing: -1 * u, color: C.ink }]}>
              {number(value)}
            </StoryText>
            <StoryText style={[styles.quiet, { fontSize: 11 * u, lineHeight: 15 * u, color: withAlpha(C.ink, 0.8) }]} numberOfLines={1}>
              {label}
            </StoryText>
          </View>
        ))}
      </View>

      <StoryText style={[styles.quiet, styles.middle, { fontSize: 12 * u, lineHeight: 17 * u, marginTop: 16 * u, color: withAlpha(C.ink, 0.8) }]}>
        {isDemo() ? `${i18n.t('demo.badge')} · ${i18n.t('story.question')}` : i18n.t('story.question')}
      </StoryText>
    </View>
  );
}

/** Text in the Arabic face, without letter spacing, when the app is in Arabic. */
function StoryText({ style, ...rest }: TextProps) {
  const flat = StyleSheet.flatten(style) ?? {};
  if (i18n.language !== 'ar') return <Text allowFontScaling={false} {...rest} style={flat} />;
  const size = flat.fontSize;
  return (
    <Text
      allowFontScaling={false}
      {...rest}
      style={[
        flat,
        flat.fontFamily ? { fontFamily: arabicFontFor(flat.fontFamily), letterSpacing: 0 } : null,
        size && flat.lineHeight ? { lineHeight: Math.max(flat.lineHeight, size * ARABIC_LINE) } : null,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avatar: { borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  stats: { flexDirection: 'row', borderWidth: 1 },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  middle: { textAlign: 'center' },
  quiet: { fontFamily: fonts.caption },
  strong: { fontFamily: fonts.bodySemi },
  thin: { fontFamily: fonts.light },
});

export default StoryCard;
