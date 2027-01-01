import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { MainTabParamList } from '../navigation/types';
import { CoachTimePlanner } from '../features/planning/CoachTimePlanner';
import { minutesFromCoachMessage } from '../features/planning/logic';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import TypingDots from '../components/TypingDots';
import i18n, { appLocale } from '../i18n';
import { isRtlLanguage } from '../i18n/languages';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Button from '../components/Button';
import Chip from '../components/Chip';
import GlassCard from '../components/GlassCard';
import InsightHeadline from '../components/InsightHeadline';
import ProfileAvatar from '../components/ProfileAvatar';
import { FadeInUp, PressableScale } from '../components/Motion';
import Screen from '../components/Screen';
import { ChatSkeleton } from '../components/ScreenSkeletons';
import Txt from '../components/Txt';
import { useToast } from '../components/Toast';
import {
  ArrowUpGlyph,
  ChevronGlyph,
  CloseGlyph,
  ComposeGlyph,
  MicGlyph,
  ThumbDownGlyph,
  ThumbUpGlyph,
} from '../components/icons';
import type { ChatMessage } from '../api/types';
import { isDemo } from '../lib/demoMode';
import {
  mergeTranscript,
  useVoiceInput,
  VOICE_ERROR_MESSAGES,
} from '../lib/voiceInput';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  chatErrorCleared,
  DAILY_MESSAGE_LIMIT,
  fetchChatHistory,
  isLocalMessage,
  isPendingMessage,
  LOW_MESSAGES_WARNING,
  MESSAGE_MAX_LENGTH,
  recoverCoachTurn,
  dismissRecovery,
  refreshCoachQuota,
  remainingMessages,
  sendChatMessage,
  type SendArg,
  setMessageFeedback,
  startNewChat,
} from '../store/slices/chatSlice';
import { arabicFontFor } from '../theme/fonts';
import {
  accentInk,
  borderWidth,
  colors,
  fonts,
  isDarkPalette,
  layout,
  radius,
  softShadow,
  softSurface,
  spacing,
  themed,
  TYPE,
  withAlpha,
} from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

const DAILY_LIMIT_LABEL = DAILY_MESSAGE_LIMIT;

const DEFAULT_QUICK_REPLIES = (): string[] => [
  i18n.t('coach.amIOnTrack'),
  i18n.t('coach.motivateMe'),
  i18n.t('coach.whatShouldIDo'),
];

/** Next local midnight, used only until the server has told us its reset. */
function localMidnight(): number {
  const d = new Date();
  d.setHours(24, 0, 0, 0);
  return d.getTime();
}

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return [h, m, sec].map((n) => `${n}`.padStart(2, '0')).join(':');
}

/** Ticks once a second until the server's daily reset; null when off. */
function useCountdown(active: boolean, resetsAt: string | null, onEnd: () => void) {
  const [left, setLeft] = useState<number | null>(null);
  const endRef = useRef(onEnd);
  endRef.current = onEnd;
  useEffect(() => {
    if (!active) {
      setLeft(null);
      return undefined;
    }
    const target = resetsAt ? Date.parse(resetsAt) : localMidnight();
    let ended = false;
    const tick = () => {
      const ms = target - Date.now();
      setLeft(Math.max(0, ms));
      if (ms <= 0 && !ended) {
        ended = true;
        endRef.current();
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [active, resetsAt]);
  return left;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  const hh = `${d.getHours()}`.padStart(2, '0');
  const mm = `${d.getMinutes()}`.padStart(2, '0');
  return `${hh}:${mm}`;
}

/** A pause this long starts a new stretch of the chat, which gets a time. */
const STAMP_GAP_MS = 60 * 60 * 1000;

/** Ids of the messages that open a new stretch (oldest message first). */
function stampedIds(messages: ChatMessage[]): Set<string> {
  const ids = new Set<string>();
  let last: number | null = null;
  for (const message of messages) {
    const at = Date.parse(message.timestamp);
    if (!Number.isFinite(at)) continue;
    if (
      last === null ||
      at - last > STAMP_GAP_MS ||
      new Date(at).toDateString() !== new Date(last).toDateString()
    ) {
      ids.add(message.id);
    }
    last = at;
  }
  return ids;
}

/** "14:05" today, "Jan 3 · 14:05" on any other day. */
function formatStamp(iso: string): string {
  const d = new Date(iso);
  if (d.toDateString() === new Date().toDateString()) return formatTime(iso);
  const day = d.toLocaleDateString(appLocale(), { month: 'short', day: 'numeric' });
  return `${day} · ${formatTime(iso)}`;
}

/** Messages can be in another language than the app. Android works this out
 *  by itself; the browser has to be told. */
const autoDir = Platform.OS === 'web' ? ({ dir: 'auto' } as object) : null;

/** The reply being written: dots first, then the words as they arrive. */
const StreamingBubble = React.memo(function StreamingBubble({
  text,
  phase,
}: {
  text: string;
  phase: 'waiting' | 'streaming' | 'reconnecting';
}) {
  const { t } = useTranslation();
  return (
    <View style={[styles.bubbleRow, styles.coachRow]}>
      <View style={styles.bubbleColumn}>
        <View
          style={[styles.bubble, styles.coachBubble]}
          accessibilityLabel={text ? undefined : t('coach.coachIsTyping')}
          accessibilityLiveRegion="polite"
        >
          {text ? (
            <Txt variant="body" color={colors.ink} {...autoDir}>
              {text}
            </Txt>
          ) : (
            <TypingDots />
          )}
          {phase === 'reconnecting' ? (
            <Txt variant="caption" color={colors.inkSoft} accessibilityRole="alert" style={styles.reconnecting}>
              {t('coach.reconnecting')}
            </Txt>
          ) : null}
        </View>
      </View>
    </View>
  );
});

function ThumbButton({
  direction,
  active,
  onPress,
}: {
  direction: 'up' | 'down';
  active: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={direction === 'up' ? t('coach.helpfulResponse') : t('coach.notHelpful')}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
    >
      {direction === 'up' ? (
        <ThumbUpGlyph size={18} color={active ? accentInk() : colors.inkSoft} />
      ) : (
        <ThumbDownGlyph size={18} color={active ? colors.danger : colors.inkSoft} />
      )}
    </Pressable>
  );
}

const MessageBubble = memo(function MessageBubble({
  message,
  stamped,
  latest,
  onFeedback,
  onRegenerate,
  canRegenerate,
}: {
  message: ChatMessage;
  /** Shows when this stretch of the chat started. */
  stamped: boolean;
  /** The newest reply: the one that can be rated or asked again. */
  latest: boolean;
  onFeedback: (messageId: string, feedback: -1 | 0 | 1) => void;
  onRegenerate: () => void;
  canRegenerate: boolean;
}) {
  const { t } = useTranslation();
  const isUser = message.role === 'user';
  const rateable = !isUser && !isLocalMessage(message);
  return (
    <View style={styles.message}>
      {stamped ? (
        <View style={styles.stamp}>
          <Txt variant="caption" color={colors.inkSoft}>
            {formatStamp(message.timestamp)}
          </Txt>
        </View>
      ) : null}
      <View style={[styles.bubbleRow, isUser ? styles.userRow : styles.coachRow]}>
        <View style={[styles.bubbleColumn, isUser && styles.userColumn]}>
          <View style={[styles.bubble, isUser ? styles.userBubble : styles.coachBubble]}>
            <Txt variant="body" color={isUser ? colors.onAccent : colors.ink} {...autoDir}>
              {message.content}
            </Txt>
          </View>
          {rateable && (latest || message.feedback !== 0) ? (
            <View style={styles.actions}>
              <ThumbButton
                direction="up"
                active={message.feedback === 1}
                onPress={() => onFeedback(message.id, message.feedback === 1 ? 0 : 1)}
              />
              <ThumbButton
                direction="down"
                active={message.feedback === -1}
                onPress={() => onFeedback(message.id, message.feedback === -1 ? 0 : -1)}
              />
              {canRegenerate ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('coach.regenerateResponse')}
                  onPress={onRegenerate}
                  style={({ pressed }) => [styles.regenerateButton, pressed && styles.pressed]}
                >
                  <Txt variant="caption" color={accentInk()}>
                    {t('coach.regenerate')}
                  </Txt>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
});

/** One short message above the field, with at most one thing to do about it. */
function Notice({
  text,
  danger = false,
  action,
  onDismiss,
  testID,
}: {
  text: string;
  danger?: boolean;
  action?: {
    label: string;
    accessibilityLabel: string;
    onPress: () => void;
    disabled: boolean;
    testID?: string;
  };
  onDismiss?: () => void;
  testID?: string;
}) {
  const { t } = useTranslation();
  return (
    <FadeInUp>
      <View
        style={styles.notice}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        testID={testID}
      >
        <View style={styles.noticeTop}>
          {danger ? <View style={styles.dangerDot} /> : null}
          <Txt variant="body" color={colors.ink} style={styles.noticeText}>
            {text}
          </Txt>
          {onDismiss ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('coach.dismissLabel')}
              onPress={onDismiss}
              style={({ pressed }) => [styles.iconButton, styles.dismiss, pressed && styles.pressed]}
            >
              <CloseGlyph size={18} color={colors.inkSoft} />
            </Pressable>
          ) : null}
        </View>
        {action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action.accessibilityLabel}
            onPress={action.onPress}
            disabled={action.disabled}
            style={({ pressed }) => [styles.noticeAction, pressed && styles.pressed]}
            testID={action.testID}
          >
            <Txt variant="bodySemi" color={accentInk()}>
              {action.label}
            </Txt>
          </Pressable>
        ) : null}
      </View>
    </FadeInUp>
  );
}

/** An empty chat: what the coach is for, and questions to start with. */
function StarterCard({ questions, onAsk }: { questions: string[]; onAsk: (question: string) => void }) {
  const { t } = useTranslation();
  return (
    <FadeInUp revealKey="coach.starters">
      <GlassCard variant="hero">
        <InsightHeadline text={t('coach.emptyHeadline')} revealKey="coach.headline" />
        <View style={styles.starters}>
          {questions.map((question) => (
            <PressableScale
              key={question}
              accessibilityRole="button"
              accessibilityLabel={question}
              onPress={() => onAsk(question)}
              style={styles.starter}
            >
              <Txt variant="body" color={colors.ink} style={styles.starterText}>
                {question}
              </Txt>
              <ChevronGlyph color={colors.inkSoft} />
            </PressableScale>
          ))}
        </View>
      </GlassCard>
    </FadeInUp>
  );
}

const messageKey = (m: ChatMessage): string => m.id;
// User and coach bubbles have different layouts; recycle them separately.
const messageType = (m: ChatMessage): ChatMessage['role'] => m.role;
/** Typical height of a message, for FlashList's first layout. */
const ESTIMATED_BUBBLE = 80;

export function CoachScreen() {
  useTheme();
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList, 'Coach'>>();
  const prompt = useRoute<RouteProp<MainTabParamList, 'Coach'>>().params?.prompt;
  const [planMinutes, setPlanMinutes] = useState<number | null>(null);
  const { t, i18n: { language } } = useTranslation();
  const dispatch = useAppDispatch();
  const toast = useToast();
  const chat = useAppSelector((state) => state.chat);
  const profile = useAppSelector((state) => state.user.profile);
  const online = useAppSelector((state) => state.sync.online);
  const [draft, setDraft] = useState('');
  // The running send; aborting it stops generating.
  const inFlight = useRef<{ abort: () => void } | null>(null);
  const listRef = useRef<FlashList<ChatMessage>>(null);
  // What was typed before the mic was tapped; dictation is added after it.
  const voiceBase = useRef('');
  const voice = useVoiceInput({
    onTranscript: (text) =>
      setDraft(mergeTranscript(voiceBase.current, text, MESSAGE_MAX_LENGTH)),
    onError: (error) => toast.showToast({ message: VOICE_ERROR_MESSAGES[error] }),
  });

  // Opened from another screen with a question: put it in the field, unsent.
  // The param is cleared at once, so coming back to this tab never fills it in
  // again and the same question can be handed over a second time.
  const cancelVoice = useRef(voice.cancel);
  cancelVoice.current = voice.cancel;
  const prefilled = useRef('');
  useEffect(() => {
    if (!prompt) return;
    const before = prefilled.current;
    const question = prompt.slice(0, MESSAGE_MAX_LENGTH);
    prefilled.current = question;
    cancelVoice.current();
    // Keeps what the person typed, but not an untouched earlier question.
    setDraft((typed) =>
      typed.trim() && typed !== before
        ? mergeTranscript(typed, question, MESSAGE_MAX_LENGTH)
        : question,
    );
    navigation.setParams({ prompt: undefined });
  }, [prompt, navigation]);

  // Load the chat, then pick up a message that was still waiting for its
  // reply when the app lost signal or was closed (asks the server, never
  // the AI). A message the AI never started on is sent again for free.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await dispatch(fetchChatHistory());
      if (cancelled) return;
      const recovered = await dispatch(recoverCoachTurn());
      if (cancelled || !recoverCoachTurn.fulfilled.match(recovered)) return;
      const r = recovered.payload;
      if (r.kind === 'resume') {
        dispatch(sendChatMessage({ text: r.recovery.text, turnId: r.recovery.turnId }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  const remaining = remainingMessages(chat);
  const canSend = draft.trim().length > 0 && !chat.sending && remaining > 0;
  const canUseMic = remaining > 0 && !chat.sending;
  const hasMessages = chat.messages.length > 0;
  const canStartNewChat =
    hasMessages && !chat.sending && !chat.startingNewChat && !chat.loadingHistory;

  const send = async (text?: string, turn?: { turnId: string; retry?: boolean }) => {
    const toSend = (text ?? draft).trim();
    if (!toSend || chat.sending || planMinutes !== null) return;
    const availableMinutes = turn ? null : minutesFromCoachMessage(toSend);
    if (availableMinutes !== null) {
      voice.cancel();
      setPlanMinutes(availableMinutes);
      return;
    }
    // A resent turn is already counted, so it may go out at the limit.
    if (remaining <= 0 && !turn) return;
    // Drop any late dictation so it can't refill the cleared input.
    voice.cancel();
    if (!turn) setDraft('');
    // On failure the slice keeps the text and the banner offers a retry.
    const arg: SendArg = turn ? { text: toSend, ...turn } : toSend;
    const running = dispatch(sendChatMessage(arg));
    inFlight.current = running;
    await running;
    if (inFlight.current === running) inFlight.current = null;
  };

  const stop = () => {
    inFlight.current?.abort();
    inFlight.current = null;
  };

  const limitReached = remaining <= 0;
  const countdown = useCountdown(limitReached, chat.resetsAt, () => {
    dispatch(refreshCoachQuota());
  });
  // A 429 from an older count: learn the real reset time from the server.
  useEffect(() => {
    if (limitReached && !chat.resetsAt) dispatch(refreshCoachQuota());
  }, [dispatch, limitReached, chat.resetsAt]);

  const toggleMic = () => {
    if (!voice.listening) voiceBase.current = draft;
    voice.toggle();
  };

  const onChangeDraft = (text: string) => {
    // Typing takes over from dictation.
    if (voice.listening) voice.cancel();
    setDraft(text);
  };

  const retry = () => {
    const text = chat.failedText;
    const turnId = chat.failedTurnId;
    if (!text) return;
    dispatch(chatErrorCleared());
    // Same turn id: if the first try did reach the server, nothing doubles.
    send(text, turnId ? { turnId } : undefined);
  };

  const recovery = chat.recovery;
  const recoverAction = () => {
    if (!recovery || chat.sending) return;
    if (recovery.status === 'uncertain') {
      send(recovery.text, { turnId: recovery.turnId, retry: true });
    } else {
      dispatch(recoverCoachTurn());
    }
  };

  const newChat = async () => {
    if (!canStartNewChat) return;
    const result = await dispatch(startNewChat());
    if (startNewChat.fulfilled.match(result)) {
      setDraft('');
      toast.showToast({ message: t('coach.newChatStartedYour') });
    }
  };

  const quickReplies = chat.suggestions.length
    ? chat.suggestions
    : DEFAULT_QUICK_REPLIES();

  const lastUserMessage = [...chat.messages]
    .reverse()
    .find((m) => m.role === 'user' && !isPendingMessage(m));

  const regenerate = () => {
    if (lastUserMessage && !chat.sending && remaining > 0) {
      send(lastUserMessage.content);
    }
  };

  const lastAssistantId = [...chat.messages]
    .reverse()
    .find((m) => m.role === 'assistant')?.id;

  const orderedMessages = [...chat.messages].reverse();

  // Stable callbacks, so a new message only renders its own bubble and
  // FlashList's recycled rows are not all redrawn.
  const regenerateRef = useRef(regenerate);
  regenerateRef.current = regenerate;
  const onRegenerate = useCallback(() => regenerateRef.current(), []);
  const onFeedback = useCallback(
    (id: string, feedback: -1 | 0 | 1) =>
      dispatch(setMessageFeedback({ messageId: id, feedback })),
    [dispatch],
  );
  const canRegenerateLast = Boolean(lastUserMessage);
  const stamps = useMemo(() => stampedIds(chat.messages), [chat.messages]);
  const renderMessage = useCallback(
    ({ item }: ListRenderItemInfo<ChatMessage>) => (
      <MessageBubble
        message={item}
        stamped={stamps.has(item.id)}
        latest={item.id === lastAssistantId}
        onFeedback={onFeedback}
        onRegenerate={onRegenerate}
        canRegenerate={item.id === lastAssistantId && canRegenerateLast}
      />
    ),
    [onFeedback, onRegenerate, lastAssistantId, canRegenerateLast, stamps],
  );

  // No chat could be opened at all: not the same as a chat without messages.
  const noChat =
    Boolean(chat.error) &&
    !chat.failedText &&
    !chat.conversationId &&
    !hasMessages &&
    !chat.streaming;
  // Demo mode never has a chat on the server, so trying again cannot help.
  const historyFailed = noChat && !isDemo();
  const rtl = isRtlLanguage(language);

  return (
    <Screen padded={false} keyboardAvoiding>
      <View style={styles.header}>
        <View style={styles.headerAvatar}>
          <ProfileAvatar profile={profile} size={52} animated={false} />
        </View>
        <View style={styles.headerText}>
          <Txt
            variant="title"
            accessibilityRole="header"
            // The limit state needs the room for the last messages.
            numberOfLines={limitReached ? 1 : 2}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {t('coach.futureYou')}
          </Txt>
          {!limitReached && remaining <= LOW_MESSAGES_WARNING ? (
            <Txt variant="caption" color={colors.ink} accessibilityLiveRegion="polite">
              {t('coach.youHaveLeft', { count: remaining })}
            </Txt>
          ) : null}
        </View>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('coach.newChat')}
          accessibilityHint={t('coach.startsAFreshConversation')}
          accessibilityState={{ disabled: !canStartNewChat }}
          disabled={!canStartNewChat}
          onPress={newChat}
          pressedScale={0.9}
          style={[styles.newChat, !canStartNewChat && styles.disabled]}
          testID="coach-new-chat"
        >
          <ComposeGlyph color={accentInk()} />
        </PressableScale>
      </View>

      {chat.loadingHistory ? (
        <ChatSkeleton />
      ) : historyFailed || (!hasMessages && !chat.streaming) ? (
        // Scrolls: with the keyboard open a small phone has little room left.
        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.emptyContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {historyFailed ? (
            <FadeInUp>
              <GlassCard>
                <View accessibilityRole="alert" accessibilityLiveRegion="polite">
                  <Txt variant="heading">
                    {online ? t('chatErrors.loadConversation') : t('chatErrors.offline')}
                  </Txt>
                </View>
                <Button
                  title={t('coach.retry')}
                  onPress={() => dispatch(fetchChatHistory())}
                  style={styles.errorAction}
                />
              </GlassCard>
            </FadeInUp>
          ) : !limitReached ? (
            <StarterCard questions={quickReplies} onAsk={(question) => send(question)} />
          ) : null}
        </ScrollView>
      ) : (
        // FlashList recycles bubble views as a long chat scrolls instead
        // of keeping one mounted per message. Inverted: newest at the
        // bottom, and the list starts there.
        <View style={styles.list}>
          <FlashList
            ref={listRef}
            data={orderedMessages}
            keyExtractor={messageKey}
            getItemType={messageType}
            estimatedItemSize={ESTIMATED_BUBBLE}
            renderItem={renderMessage}
            extraData={lastAssistantId}
            inverted
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            // Inverted list: the header renders at the bottom.
            ListHeaderComponent={
              chat.streaming ? (
                <StreamingBubble text={chat.streaming.text} phase={chat.streaming.phase} />
              ) : null
            }
          />
        </View>
      )}

      {!online && !chat.error ? <Notice text={t('coach.offline')} /> : null}
      {chat.degradedReply && !chat.error ? <Notice text={t('coach.theAiCouldNot')} /> : null}
      {limitReached ? (
        <View style={styles.notice}>
          {/* The field is locked now, so this has to be readable without it. */}
          <Txt variant="body" color={colors.ink}>
            {t('coach.limitUrgent')}
          </Txt>
          <View
            style={styles.limit}
            accessible
            accessibilityRole="timer"
            accessibilityLabel={t('coach.limitReachedA11y', { time: countdown === null ? t('coach.aFewHours') : formatCountdown(countdown) })}
          >
            <Txt variant="caption" style={styles.limitText}>
              {t('coach.usedAll', { limit: DAILY_LIMIT_LABEL })}
            </Txt>
            {countdown !== null ? (
              <Txt variant="bodySemi" style={styles.countdown} testID="coach-countdown">
                {formatCountdown(countdown)}
              </Txt>
            ) : null}
          </View>
        </View>
      ) : null}
      {recovery ? (
        <Notice
          testID="coach-recovery"
          text={
            recovery.status === 'uncertain'
              ? t('chatErrors.replyUncertain')
              : t('chatErrors.replyPending')
          }
          action={
            recovery.status !== 'uncertain' || recovery.canRetry
              ? {
                  label: recovery.status === 'uncertain' ? t('coach.tryAgain') : t('coach.checkAgain'),
                  accessibilityLabel:
                    recovery.status === 'uncertain'
                      ? t('coach.tryAgainLabel')
                      : t('coach.checkAgainLabel'),
                  onPress: recoverAction,
                  disabled: chat.sending,
                  testID: 'coach-recovery-action',
                }
              : undefined
          }
          onDismiss={() => dispatch(dismissRecovery())}
        />
      ) : null}
      {chat.error && !noChat ? (
        <Notice
          danger
          text={chat.error}
          action={
            chat.failedText
              ? {
                  label: t('coach.retry'),
                  accessibilityLabel: t('coach.retrySending'),
                  onPress: retry,
                  disabled: chat.sending,
                }
              : undefined
          }
        />
      ) : null}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* One row that scrolls: a long question is wider than a small phone. */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.chips}
          contentContainerStyle={styles.chipsContent}
        >
          <Chip label={t('planning.planMyTime')} selected={false} onPress={() => setPlanMinutes(10)} />
          {/* An empty chat shows them in its card, and nothing can be sent
              while a reply is on its way. */}
          {remaining > 0 && hasMessages && !chat.sending ? quickReplies.map((reply) => (
            <Chip key={reply} label={reply} selected={false} onPress={() => send(reply)} />
          )) : null}
        </ScrollView>
        <View style={styles.inputBar}>
          <View style={styles.field}>
            <TextInput
              style={[
                styles.input,
                rtl && styles.inputArabic,
                // Set by hand, like the other inputs that mirror (BigNumber).
                { textAlign: rtl ? 'right' : 'left' },
              ]}
              value={draft}
              onChangeText={onChangeDraft}
              placeholder={voice.listening ? t('coach.listening') : t('coach.askYourFutureSelf2')}
              placeholderTextColor={colors.inkSoft}
              maxLength={MESSAGE_MAX_LENGTH}
              maxFontSizeMultiplier={TYPE.body.maxScale}
              multiline
              // Web renders a multiline input as a 2-row textarea by default.
              numberOfLines={1}
              editable={!limitReached}
              accessibilityLabel={t('coach.messageYourFutureSelf')}
              {...autoDir}
            />
            {draft.length > MESSAGE_MAX_LENGTH - 100 ? (
              <Txt variant="caption" color={colors.inkSoft} style={styles.counter}>
                {`${draft.length}/${MESSAGE_MAX_LENGTH}`}
              </Txt>
            ) : null}
          </View>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={voice.listening ? t('coach.stopVoiceInput') : t('coach.speakYourMessage')}
            accessibilityState={{ disabled: !canUseMic, selected: voice.listening }}
            onPress={toggleMic}
            disabled={!canUseMic}
            pressedScale={0.9}
            hitSlop={4}
            style={[
              styles.micButton,
              voice.listening && styles.micListening,
              !canUseMic && styles.disabled,
            ]}
            testID="coach-mic"
          >
            <MicGlyph
              size={22}
              color={voice.listening ? colors.onAccent : colors.inkSoft}
            />
          </PressableScale>
          {chat.sending ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={t('coach.stopGenerating')}
              onPress={stop}
              pressedScale={0.9}
              style={styles.sendButton}
              testID="coach-stop"
            >
              <View style={styles.stopSquare} />
            </PressableScale>
          ) : (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={t('coach.sendMessage')}
              accessibilityState={{ disabled: !canSend }}
              onPress={() => send()}
              disabled={!canSend}
              pressedScale={0.9}
              style={[styles.sendButton, !canSend && styles.disabled]}
            >
              <ArrowUpGlyph size={20} />
            </PressableScale>
          )}
        </View>
      </KeyboardAvoidingView>
      {planMinutes !== null ? (
        <CoachTimePlanner minutes={planMinutes} onChoose={setPlanMinutes}
          onClose={() => setPlanMinutes(null)} onApplied={() => {
            setPlanMinutes(null);
            if (minutesFromCoachMessage(draft) !== null) setDraft('');
            navigation.navigate('Today', { pillar: undefined });
          }} />
      ) : null}
    </Screen>
  );
}

/** Glass for everything that sits on the sky. */
const panel = () => ({
  ...softSurface(1),
  // Android draws elevation as a grey box behind a see-through fill.
  ...(isDarkPalette() ? { elevation: 0 } : null),
});

const styles = themed(() =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: layout.screen,
      paddingTop: spacing.lg,
      paddingBottom: spacing.sm,
    },
    headerAvatar: {
      width: 60,
      height: 60,
      borderRadius: 30,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      ...panel(),
    },
    headerText: {
      marginStart: spacing.md,
      flex: 1,
      // Hugs its text, so it stays on the start side in Arabic.
      alignItems: 'flex-start',
    },
    // Same round, soft button as the bell on Today.
    newChat: {
      width: layout.touch,
      height: layout.touch,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      marginStart: spacing.sm,
      ...panel(),
    },
    list: {
      flex: 1,
    },
    listContent: {
      paddingHorizontal: layout.screen,
      paddingVertical: spacing.md,
    },
    // At the bottom of the free space, where a thumb reaches.
    emptyContent: {
      flexGrow: 1,
      justifyContent: 'flex-end',
      paddingHorizontal: layout.screen,
      paddingVertical: spacing.md,
    },
    errorAction: {
      marginTop: spacing.lg,
    },
    starters: {
      marginTop: spacing.md,
    },
    starter: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 48,
      paddingVertical: spacing.md,
      borderTopWidth: borderWidth.hairline,
      borderTopColor: withAlpha(colors.ink, 0.12),
    },
    starterText: {
      flex: 1,
    },
    message: {
      marginBottom: spacing.sm,
    },
    stamp: {
      alignSelf: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      marginTop: spacing.sm,
      marginBottom: spacing.md,
      borderRadius: radius.pill,
      ...panel(),
    },
    bubbleRow: {
      flexDirection: 'row',
    },
    userRow: {
      justifyContent: 'flex-end',
    },
    coachRow: {
      justifyContent: 'flex-start',
    },
    bubbleColumn: {
      maxWidth: '86%',
      alignItems: 'flex-start',
    },
    userColumn: {
      alignItems: 'flex-end',
    },
    bubble: {
      borderRadius: radius.md,
      paddingHorizontal: spacing.lg - 2,
      paddingVertical: spacing.md - 2,
    },
    userBubble: {
      backgroundColor: colors.accent,
      borderBottomEndRadius: radius.xs,
    },
    coachBubble: {
      ...panel(),
      borderBottomStartRadius: radius.xs,
    },
    reconnecting: {
      marginTop: spacing.xs,
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: spacing.xs,
      borderRadius: radius.pill,
      ...panel(),
    },
    iconButton: {
      width: layout.touch,
      height: layout.touch,
      alignItems: 'center',
      justifyContent: 'center',
    },
    regenerateButton: {
      minHeight: layout.touch,
      justifyContent: 'center',
      paddingStart: spacing.xs,
      paddingEnd: spacing.lg,
    },
    notice: {
      marginHorizontal: layout.screen,
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderRadius: radius.md,
      ...panel(),
    },
    noticeTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    noticeText: {
      flex: 1,
    },
    dangerDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      // Level with the middle of the first line.
      marginTop: 7,
      marginEnd: spacing.sm,
      backgroundColor: colors.danger,
    },
    // Full touch size without making the card taller.
    dismiss: {
      marginTop: -spacing.md,
      marginBottom: -spacing.md,
      marginEnd: -spacing.md,
    },
    noticeAction: {
      alignSelf: 'flex-start',
      minHeight: layout.touch,
      minWidth: layout.touch,
      justifyContent: 'center',
      marginBottom: -spacing.sm,
    },
    limit: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      marginTop: spacing.sm,
    },
    limitText: {
      flex: 1,
    },
    countdown: {
      fontVariant: ['tabular-nums'],
    },
    chips: {
      flexGrow: 0,
    },
    chipsContent: {
      paddingStart: layout.screen,
      paddingEnd: spacing.sm,
    },
    inputBar: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      marginHorizontal: layout.screen,
      marginBottom: spacing.sm,
      paddingStart: spacing.lg,
      paddingEnd: 6,
      paddingVertical: 6,
      borderRadius: radius.lg,
      ...panel(),
    },
    // A browser gives a textarea its own width; without the 0 it pushes the
    // buttons out of the bar on a 320 px screen.
    field: {
      flex: 1,
      minWidth: 0,
    },
    input: {
      width: '100%',
      fontFamily: fonts.body,
      fontSize: TYPE.body.size,
      color: colors.ink,
      maxHeight: 110,
      minHeight: layout.touch,
      paddingTop: 12,
      paddingBottom: 12,
    },
    inputArabic: {
      fontFamily: arabicFontFor(fonts.body),
    },
    counter: {
      alignSelf: 'flex-end',
      marginBottom: spacing.xs,
    },
    micButton: {
      width: layout.touch,
      height: layout.touch,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      marginEnd: spacing.xs,
    },
    micListening: {
      backgroundColor: colors.danger,
    },
    sendButton: {
      width: layout.touch,
      height: layout.touch,
      borderRadius: radius.pill,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      ...softShadow(1),
    },
    stopSquare: {
      width: 14,
      height: 14,
      borderRadius: 3,
      backgroundColor: colors.onAccent,
    },
    disabled: {
      opacity: 0.45,
    },
    pressed: {
      opacity: 0.7,
    },
  }),
);

export default CoachScreen;
