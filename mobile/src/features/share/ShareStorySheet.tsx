// ShareStorySheet: previews the StoryCard and hands a 1080x1920 PNG to the
// system share sheet (Instagram / WhatsApp / Snapchat stories, Messages...).
// Pulls its numbers from the store so any screen can open it.

import * as Sharing from 'expo-sharing';
import { useTranslation } from 'react-i18next';
import React, { useRef, useState } from 'react';
import {
  Modal,
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';
import Button from '../../components/Button';
import { ShareGlyph } from '../../components/icons';
import { useToast } from '../../components/Toast';
import Txt from '../../components/Txt';
import { titleForLevel } from '../../lib/levels';
import { useAppSelector } from '../../store/hooks';
import { accentInk, colors, radius, spacing } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';
import { useProgressStatus, useQuestsStatus } from '../dashboard/useDashboard';
import { STORY_ASPECT, StoryCard, type StoryCardData } from './StoryCard';

export function useStoryCardData(weekAvg: number | null): StoryCardData {
  const { profile } = useAppSelector((state) => state.user);
  const quests = useAppSelector((state) => state.quests);
  const gamification = useAppSelector((state) => state.gamification);
  const listReady = useQuestsStatus() === 'ready';
  const progress = useProgressStatus();
  return {
    profile,
    firstName: profile?.first_name ?? null,
    // Yesterday's numbers, or none yet, are not today's: the card shows a dash.
    score: listReady ? Math.round(quests.dailyLifeScore ?? 0) : null,
    pillars: listReady ? quests.pillarScores : {},
    streak: progress === 'ready' ? gamification.currentStreak : null,
    level: gamification.level,
    levelTitle: titleForLevel(gamification.level),
    weekAvg,
  };
}

export function ShareStorySheet({
  visible,
  onClose,
  weekAvg = null,
}: {
  visible: boolean;
  onClose: () => void;
  weekAvg?: number | null;
}) {
  useTheme();
  const { t } = useTranslation();
  const toast = useToast();
  const data = useStoryCardData(weekAvg);
  const cardRef = useRef<View>(null);
  const [busy, setBusy] = useState(false);
  const { width: winW, height: winH } = useWindowDimensions();
  // Fit the 9:16 preview between the header and the buttons.
  const previewWidth = Math.min(winW - spacing.xl * 2, (winH - 220) / STORY_ASPECT, 360);

  // Laid out at the size that is exactly 1080 pixels on this screen and only
  // shown smaller: the picture is drawn sharp, not enlarged from the preview.
  const shotWidth = PixelRatio.roundToNearestPixel(1080 / PixelRatio.get());
  const scale = previewWidth / shotWidth;

  const share = async () => {
    if (!cardRef.current) return;
    setBusy(true);
    try {
      if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) {
        toast.showToast({ message: t('shareStory.webOnly') });
        return;
      }
      const uri = await captureRef(cardRef, {
        format: 'png',
        quality: 1,
        width: 1080,
        height: 1920,
        result: 'tmpfile',
      });
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: t('shareStory.dialog'),
      });
    } catch {
      toast.showToast({ message: t('shareStory.failed') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.root, { backgroundColor: colors.paper }]}>
        <View style={styles.header}>
          <Txt variant="heading">{t('shareStory.title')}</Txt>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} hitSlop={12}>
            <Txt variant="bodySemi" color={accentInk()}>
              {t('common.close')}
            </Txt>
          </Pressable>
        </View>
        <View style={styles.preview}>
          <View style={[styles.frame, { width: previewWidth, height: previewWidth * STORY_ASPECT }]}>
            <View
              style={{
                position: 'absolute',
                width: shotWidth,
                height: shotWidth * STORY_ASPECT,
                left: (previewWidth - shotWidth) / 2,
                top: ((previewWidth - shotWidth) * STORY_ASPECT) / 2,
                transform: [{ scale }],
              }}
            >
              <View ref={cardRef} collapsable={false}>
                <StoryCard data={data} width={shotWidth} />
              </View>
            </View>
          </View>
        </View>
        <View style={styles.actions}>
          <Button
            title={t('common.share')}
            winTitle={t('shareStory.postIt')}
            icon={ShareGlyph}
            onPress={share}
            loading={busy}
          />
          <Txt variant="caption" color={colors.inkFaint} align="center" style={styles.hint}>
            {t('shareStory.hint')}
          </Txt>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  preview: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: { borderRadius: radius.card, overflow: 'hidden' },
  actions: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
  },
  hint: {
    marginTop: spacing.sm,
  },
});

export default ShareStorySheet;
