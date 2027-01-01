// Opened by prayerlock://party?code=XXXX (or a typed code): shows the
// party and lets a friend of the host join it.

import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Button from '../components/Button';
import Card from '../components/Card';
import Screen from '../components/Screen';
import Skeleton from '../components/Skeleton';
import StateCard from '../components/StateCard';
import Txt from '../components/Txt';
import { useToast } from '../components/Toast';
import { PillarGlyph } from '../components/icons';
import {
  partyErrorText,
  previewReasonText,
  useJoinParty,
  usePartyPreview,
} from '../features/party/api';
import type { AppStackParamList } from '../navigation/types';
import { colors, PILLAR_LABELS, radius, spacing, themed } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

type Props = NativeStackScreenProps<AppStackParamList, 'PartyInvite'>;

export function PartyInviteScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  useTheme();
  const toast = useToast();
  const code = (route.params?.code ?? '').trim().toUpperCase();
  const preview = usePartyPreview(code);
  const join = useJoinParty();

  const doJoin = async () => {
    try {
      const state = await join.mutateAsync(code);
      navigation.replace('PartyQuest', { id: state.id });
    } catch (e) {
      toast.showToast({ message: partyErrorText(e) });
    }
  };

  if (code.length < 6) {
    return (
      <Screen>
        <View style={styles.gap}>
          <StateCard title={t('party.linkIncomplete')} body={t('party.askNewLink')} />
        </View>
      </Screen>
    );
  }
  if (preview.isLoading) {
    return (
      <Screen>
        <Skeleton height={180} borderRadius={radius.card} style={styles.gap} />
      </Screen>
    );
  }

  const p = preview.data;
  // No answer is not the same as a bad invite.
  if (!p) {
    return (
      <Screen>
        <View style={styles.gap}>
          <StateCard
            title={t('party.couldNotLoadInvite')}
            body={t('friends.checkYourConnectionAnd')}
            action={t('common.retry')}
            onAction={() => void preview.refetch()}
          />
        </View>
      </Screen>
    );
  }
  if (!p.found) {
    return (
      <Screen>
        <View style={styles.gap}>
          <StateCard
            title={t('party.inviteNotValid')}
            body={t('party.friendsOfHost')}
            action={t('party.openFriends')}
            onAction={() => navigation.navigate('Friends')}
          />
        </View>
      </Screen>
    );
  }

  const blocked = previewReasonText(p.reason);
  return (
    <Screen>
      <Card style={styles.gap}>
        <View style={styles.head}>
          <PillarGlyph pillar={p.pillar} size={28} />
          <Txt variant="label">{t('party.pillarParty', { pillar: PILLAR_LABELS[p.pillar] })}</Txt>
        </View>
        <Txt variant="heading" style={styles.gapSm}>
          {p.description}
        </Txt>
        <Txt variant="body" color={colors.inkSoft} style={styles.gapSm}>
          {t('party.inviteFacts', {
            name: p.creator_name ?? t('party.aFriend'),
            members: p.member_count,
            max: p.max_participants,
            xp: p.xp_reward,
          })}
        </Txt>
      </Card>
      {p.reason === 'already_member' ? (
        <Button
          title={t('party.openParty')}
          onPress={() => navigation.replace('PartyQuest', { id: p.party_id })}
          style={styles.gap}
        />
      ) : blocked ? (
        <View style={styles.gap}>
          <StateCard title={blocked} />
        </View>
      ) : (
        <Button title={t('party.joinParty')} onPress={doJoin} loading={join.isPending} style={styles.gap} />
      )}
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    gap: { marginTop: spacing.lg },
    gapSm: { marginTop: spacing.sm },
    head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  }),
);

export default PartyInviteScreen;
