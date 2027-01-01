// The end of the interview: what the answers changed. Reads only what the
// person said; religion and prayer are left out on purpose.

import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import CardHeader from '../../components/CardHeader';
import GlassCard from '../../components/GlassCard';
import { PillarGlyph } from '../../components/icons';
import { FadeInUp } from '../../components/Motion';
import Txt from '../../components/Txt';
import { staggerDelay } from '../../lib/motion';
import { colors, layout, PILLAR_LABELS, pillarInk, PILLARS, spacing, themed, withAlpha, type Pillar } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import { shapingAnswers, type Draft } from './interview';
import { useWording } from './useWording';

function PillarMark({ pillar }: { pillar: Pillar }) {
  return (
    <View style={[styles.symbol, { backgroundColor: withAlpha(pillarInk(pillar), 0.16) }]}>
      <PillarGlyph pillar={pillar} size={22} />
    </View>
  );
}

export function DashboardReveal({ draft }: { draft: Draft }) {
  useTheme();
  const { t } = useTranslation();
  const { answer } = useWording(draft);
  const { focus } = draft;
  const answers = shapingAnswers(draft);
  return (
    <View style={styles.cards}>
      <FadeInUp delay={staggerDelay(1)}>
        <GlassCard variant="hero">
          <CardHeader title={t('interview.reveal.focus')} />
          {focus ? (
            <View style={styles.row}>
              <PillarMark pillar={focus} />
              <Txt variant="title" style={styles.words}>
                {PILLAR_LABELS[focus]}
              </Txt>
            </View>
          ) : (
            <View style={styles.row} accessible accessibilityLabel={PILLARS.map((p) => PILLAR_LABELS[p]).join(t('interview.comma'))}>
              {PILLARS.map((pillar) => (
                <PillarMark key={pillar} pillar={pillar} />
              ))}
            </View>
          )}
          <Txt variant="caption" style={styles.note}>
            {t(focus ? 'interview.reveal.focusNote' : 'interview.reveal.noFocusNote')}
          </Txt>
        </GlassCard>
      </FadeInUp>

      {focus ? (
        <FadeInUp delay={staggerDelay(2)}>
          <GlassCard>
            {/* The chip is the title this card has on Today. */}
            <CardHeader title={t('interview.reveal.first')} chip={t('today.upNext')} />
            <View style={styles.row}>
              <PillarGlyph pillar={focus} size={20} />
              <Txt variant="bodySemi" style={styles.words}>
                {t('interview.reveal.firstNote', { pillar: PILLAR_LABELS[focus] })}
              </Txt>
            </View>
          </GlassCard>
        </FadeInUp>
      ) : null}

      {answers.length > 0 ? (
        <FadeInUp delay={staggerDelay(3)}>
          <GlassCard>
            <CardHeader title={t('interview.reveal.answers')} />
            <View style={styles.answers}>
              {answers.map(({ id, step }) => (
                <View key={id} accessible>
                  <Txt variant="caption">{t(`interview.reveal.labels.${id}`)}</Txt>
                  <Txt variant="bodySemi" numberOfLines={2}>
                    {answer(step)}
                  </Txt>
                </View>
              ))}
            </View>
          </GlassCard>
        </FadeInUp>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    cards: { gap: layout.gap, marginTop: spacing.xl },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    symbol: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    words: { flexShrink: 1, color: colors.ink },
    note: { marginTop: spacing.md },
    answers: { gap: spacing.md },
  }),
);

export default DashboardReveal;
