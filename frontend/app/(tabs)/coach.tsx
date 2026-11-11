import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EditorialHero } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { recoveryContent } from "@/src/domain/recovery-track";
import { CoachClientError, loadCoachQuota, sendCoachMessage } from "@/src/features/coach/client";
import { createThread, emptyChats, readLocalChats, writeLocalChats, type LocalChats } from "@/src/features/coach/local-chats";
import { localDayKey } from "@/src/features/coach/storage";
import { CoachMessage, CoachQuota } from "@/src/features/coach/types";
import { usePremiumEntitlement } from "@/src/features/premium/entitlement";
import { fonts, radius, spacing } from "@/src/theme";

function dayLabel(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Earlier";
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  if (day === start) return "Today";
  if (day === start - 86_400_000) return "Yesterday";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: date.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

export default function Coach() {
  const { colors } = useTheme();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 700;
  const userId = user?.id || "signed-out";
  const track = recoveryContent(user?.quit_types);
  const { isPremium: premium } = usePremiumEntitlement(userId);
  const premiumRef = useRef(premium);
  premiumRef.current = premium;

  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [quota, setQuota] = useState<CoachQuota | null>(null);
  const [remoteQuota, setRemoteQuota] = useState<CoachQuota | null>(null);
  const [error, setError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [chats, setChats] = useState<LocalChats>(emptyChats);
  const chatsRef = useRef<LocalChats>(emptyChats());
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  const scrollRef = useRef<ScrollView>(null);
  const requestInFlight = useRef(false);
  const activeUserId = useRef(user?.id);
  activeUserId.current = user?.id;

  const commitChats = useCallback((next: LocalChats, ownerId: string) => {
    chatsRef.current = next;
    setChats(next);
    const active = next.threads.find((thread) => thread.id === next.activeThreadId);
    setMessages(active?.messages ?? []);
    const used = next.usage.dayKey === localDayKey(new Date()) ? next.usage.count : 0;
    setQuota({ premium, used, limit: premium ? null : 3, remaining: premium ? null : Math.max(0, 3 - used), dayKey: localDayKey(new Date()) });
    writeQueue.current = writeQueue.current.catch(() => undefined).then(() => writeLocalChats(ownerId, next));
    void writeQueue.current.catch(() => setError({ message: "Buddy could not save this chat on your device. Check available storage.", retryable: false }));
  }, [premium]);

  const load = useCallback(async () => {
    if (authLoading) return;
    if (!userId || userId === "signed-out") {
      setMessages([]);
      setQuota(null);
      setRemoteQuota(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setRemoteQuota(null);
    setError(null);
    const requestedUserId = userId;
    try {
      const session = await readLocalChats(requestedUserId);
      if (activeUserId.current !== requestedUserId) return;
      chatsRef.current = session;
      setChats(session);
      setMessages(session.threads.find((thread) => thread.id === session.activeThreadId)?.messages ?? []);
      const used = session.usage.dayKey === localDayKey(new Date()) ? session.usage.count : 0;
      setQuota({ premium: premiumRef.current, used, limit: premiumRef.current ? null : 3, remaining: premiumRef.current ? null : Math.max(0, 3 - used), dayKey: localDayKey(new Date()) });
      try {
        const serverQuota = await loadCoachQuota();
        if (activeUserId.current === requestedUserId) setRemoteQuota(serverQuota);
      } catch {
        if (activeUserId.current === requestedUserId) setRemoteQuota(null);
      }
    } catch (cause) {
      if (activeUserId.current !== requestedUserId) return;
      setError({
        message: cause instanceof Error ? cause.message : "Buddy could not load your conversation.",
        retryable: !(cause instanceof CoachClientError) || cause.retryable,
      });
    } finally {
      if (activeUserId.current === requestedUserId) setLoading(false);
    }
  }, [authLoading, userId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setQuota((current) => current ? { ...current, premium, limit: premium ? null : 3, remaining: premium ? null : Math.max(0, 3 - current.used) } : null); }, [premium]);

  const scrollToEnd = () => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  const visibleQuota = remoteQuota ?? quota;
  const limitReached = visibleQuota?.premium === false && visibleQuota.remaining === 0;
  const hasPremium = visibleQuota?.premium ?? premium;

  const send = useCallback(async (text: string, retryId?: string) => {
    const trimmed = text.trim();
    if (!user || !trimmed || requestInFlight.current || limitReached) return;

    requestInFlight.current = true;
    const requestedUserId = user.id;
    const initial = chatsRef.current;
    const active = initial.threads.find((thread) => thread.id === initial.activeThreadId) ?? createThread();
    const threadId = active.id;
    const priorHistory = active.messages.filter((item) => item.delivery === "sent");
    if (!retryId) setInput("");
    setError(null);
    setSending(true);
    const pendingId = retryId || `pending-${Date.now()}`;
    const pending: CoachMessage = { id: pendingId, role: "user", content: trimmed, createdAt: new Date().toISOString(), delivery: "sending" };
    const pendingThread = { ...active, title: active.messages.length ? active.title : trimmed.slice(0, 46), updatedAt: pending.createdAt,
      messages: retryId ? active.messages.map((item) => item.id === retryId ? pending : item) : [...active.messages, pending] };
    commitChats({ ...initial, activeThreadId: threadId, threads: [pendingThread, ...initial.threads.filter((item) => item.id !== threadId)] }, requestedUserId);
    scrollToEnd();

    try {
      const reply = await sendCoachMessage(trimmed, priorHistory);
      if (activeUserId.current !== requestedUserId) return;
      const assistant: CoachMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: reply.content,
        createdAt: new Date().toISOString(),
        delivery: "sent",
      };
      const current = chatsRef.current;
      const thread = current.threads.find((item) => item.id === threadId);
      if (thread) commitChats({ ...current,
        usage: { dayKey: localDayKey(new Date()), count: (current.usage.dayKey === localDayKey(new Date()) ? current.usage.count : 0) + 1 },
        threads: current.threads.map((item) => item.id === threadId ? { ...item, updatedAt: assistant.createdAt,
          messages: [...item.messages.map((message) => message.id === pendingId ? { ...message, delivery: "sent" as const } : message), assistant] } : item),
      }, requestedUserId);
      try {
        const serverQuota = await loadCoachQuota();
        if (activeUserId.current === requestedUserId) setRemoteQuota(serverQuota);
      } catch { /* The local count remains available if quota refresh fails. */ }
    } catch (cause) {
      if (activeUserId.current !== requestedUserId) return;
      const current = chatsRef.current;
      commitChats({ ...current, threads: current.threads.map((thread) => thread.id === threadId ? {
        ...thread, messages: thread.messages.map((message) => message.id === pendingId ? { ...message, delivery: "failed" as const } : message),
      } : thread) }, requestedUserId);
      const clientError = cause instanceof CoachClientError ? cause : null;
      setError({
        message: cause instanceof Error ? cause.message : "Buddy could not reply. Your message was not counted.",
        retryable: clientError?.retryable ?? true,
      });
      if (clientError?.code === "COACH_DAILY_LIMIT") {
        try {
          const serverQuota = await loadCoachQuota();
          if (activeUserId.current === requestedUserId) setRemoteQuota(serverQuota);
        } catch { /* Keep the request error visible. */ }
      }
    } finally {
      requestInFlight.current = false;
      if (activeUserId.current === requestedUserId) setSending(false);
      scrollToEnd();
    }
  }, [limitReached, user, commitChats]);

  const failedMessage = useMemo(
    () => [...messages].reverse().find((message) => message.role === "user" && message.delivery === "failed") ?? null,
    [messages],
  );
  const openThread = useCallback((threadId: string) => {
    if (!user || sending) return;
    commitChats({ ...chatsRef.current, activeThreadId: threadId }, user.id);
    setError(null);
    setHistoryOpen(false);
  }, [user, sending, commitChats]);

  const newChat = useCallback(() => {
    if (!user || sending) return;
    const thread = createThread();
    commitChats({ ...chatsRef.current, activeThreadId: thread.id, threads: [thread, ...chatsRef.current.threads] }, user.id);
    setError(null);
    setHistoryOpen(false);
  }, [user, sending, commitChats]);

  const confirmClearHistory = useCallback(() => {
    const clear = () => {
      setClearing(true);
      if (user) commitChats({ ...chatsRef.current, activeThreadId: null, threads: [] }, user.id);
      setHistoryOpen(false);
      setClearing(false);
    };
    if (Platform.OS === "web") {
      if (globalThis.confirm?.("Clear Buddy history? This permanently removes your saved conversation.")) clear();
      return;
    }
    Alert.alert(
      "Clear Buddy history?",
      "This removes Buddy conversations stored on this device.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear history",
          style: "destructive",
          onPress: clear,
        },
      ],
    );
  }, [user, commitChats]);

  if (authLoading) {
    return (
      <View style={[styles.centeredPage, { backgroundColor: colors.surfaceSecondary }]} accessibilityLiveRegion="polite" testID="coach-auth-loading-state">
        <ActivityIndicator color={colors.brand} size="large" />
        <Text style={[styles.stateText, { color: colors.muted }]}>Checking your secure session…</Text>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={[styles.centeredPage, { backgroundColor: colors.surfaceSecondary, paddingTop: insets.top + spacing.xl }]} testID="coach-auth-required-state">
        <View style={[styles.authCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.authIcon, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name="lock-closed" size={26} color={colors.brand} /></View>
          <Text style={[styles.authTitle, { color: colors.onSurface }]}>Your conversation stays with you</Text>
          <Text style={[styles.authBody, { color: colors.muted }]}>Sign in to talk with Buddy. Conversations are saved only on this device.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Sign in to use Buddy" onPress={() => router.push("/auth")} style={[styles.authButton, { backgroundColor: colors.brand }]} testID="coach-sign-in-btn">
            <Text style={styles.authButtonText}>Sign in to continue</Text><Ionicons name="arrow-forward" size={17} color="#fff" />
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} testID="coach-screen" accessibilityLabel="Buddy coaching conversation">
      <View style={[styles.header, { paddingTop: insets.top + spacing.md, backgroundColor: colors.surfaceSecondary, borderBottomColor: colors.border }]}> 
        <View style={[styles.coachAvatar, { backgroundColor: colors.surfaceTertiary }]}>
          <Image source={require("../../assets/images/mascot/buddy-fox-avatar.png")} style={styles.coachAvatarImage} contentFit="contain" accessibilityLabel="Buddy fox" />
        </View>
        <View style={styles.headerCopy}>
          <Text style={[styles.title, { color: colors.onSurface }]}>Buddy</Text>
          <Text numberOfLines={1} style={[styles.subtitle, { color: colors.brand }]}>Private · saved on this device</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="New Buddy chat" onPress={newChat} style={[styles.headerButton, { backgroundColor: colors.card, borderColor: colors.border }]} testID="coach-new-chat-btn">
          <Ionicons name="create-outline" size={20} color={colors.onSurface} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Open Buddy chats" onPress={() => setHistoryOpen(true)} style={[styles.headerButton, { backgroundColor: colors.card, borderColor: colors.border }]} testID="coach-history-btn">
          <Ionicons name="menu-outline" size={21} color={colors.onSurface} />
        </Pressable>
        {hasPremium && <View style={[styles.premiumBadge, { backgroundColor: colors.streak }]}><Ionicons name="star" size={12} color="#fff" />{!compact && <Text style={styles.premiumText}>Unlimited</Text>}</View>}
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior="translate-with-padding" keyboardVerticalOffset={Platform.OS === "ios" ? insets.top : 0}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={[styles.conversation, compact && styles.mobileConversation, !compact && styles.webConversation]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
        >
          {loading ? (
            <View style={styles.stateWrap} testID="coach-loading-state">
              <ActivityIndicator color={colors.brand} size="large" />
              <Text style={[styles.stateText, { color: colors.muted }]}>Opening your conversation…</Text>
            </View>
          ) : error && messages.length === 0 ? (
            <View style={[styles.errorCard, { backgroundColor: colors.card, borderColor: colors.border }]} testID="coach-load-error-state">
              <Ionicons name="cloud-offline-outline" size={26} color={colors.warning} />
              <Text style={[styles.errorTitle, { color: colors.onSurface }]}>Buddy could not open</Text>
              <Text style={[styles.errorText, { color: colors.muted }]}>{error.message}</Text>
              {error.retryable && <Pressable accessibilityRole="button" accessibilityLabel="Try loading Buddy again" onPress={() => void load()} style={[styles.retryButton, { backgroundColor: colors.brand }]} testID="coach-retry-btn"><Text style={styles.retryText}>Try again</Text></Pressable>}
            </View>
          ) : (
            <>
              {messages.length === 0 && (
                <EditorialHero variant="calm" icon="sparkles" kicker="A judgment-free space" title="How are you feeling today?" body="Share a craving, trigger, setback, or difficult moment. Buddy will help you choose one practical next step." height={300} testID="coach-empty-state" />
              )}
              {messages.map((message) => (
                <View
                  key={message.id}
                  style={[styles.bubble, compact && styles.mobileBubble, message.role === "user" ? { alignSelf: "flex-end", backgroundColor: message.delivery === "failed" ? colors.warning : colors.brand, borderBottomRightRadius: 6 } : { alignSelf: "flex-start", backgroundColor: colors.card, borderBottomLeftRadius: 6, borderWidth: 1, borderColor: colors.border }]}
                  testID={`coach-message-${message.role}`}
                  accessible={message.delivery !== "failed"}
                  accessibilityLabel={`${message.role === "user" ? "You" : "Buddy"}: ${message.content}${message.delivery === "failed" ? ". Not sent." : ""}`}
                >
                  <Text style={[styles.bubbleText, { color: message.role === "user" ? "#fff" : colors.onSurface }]}>{message.content}</Text>
                  <Text style={[styles.messageTime, { color: message.role === "user" ? "rgba(255,255,255,0.72)" : colors.muted }]}>{new Date(message.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</Text>
                  {message.delivery === "failed" && (
                    <View style={styles.failedActions}>
                      <Text style={styles.failedLabel}>Not sent</Text>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Retry message: ${message.content}`} onPress={() => void send(message.content, message.id)} disabled={sending} hitSlop={8}>
                        <Text style={styles.failedRetryText}>Retry</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              ))}
              {sending && (
                <View style={[styles.typingBubble, { backgroundColor: colors.card, borderColor: colors.border }]} accessibilityLiveRegion="polite" accessibilityLabel="Buddy is preparing a reply" testID="coach-reply-loading-state">
                  <ActivityIndicator size="small" color={colors.brand} />
                  <Text style={[styles.typingText, { color: colors.muted }]}>Buddy is thinking of a practical next step…</Text>
                </View>
              )}
              {limitReached && (
                <View style={[styles.limitCard, { backgroundColor: colors.card, borderColor: colors.streak }]} testID="coach-limit-card">
                  <Ionicons name="lock-closed" size={28} color={colors.streak} style={styles.centerIcon} />
                  <Text style={[styles.limitTitle, { color: colors.onSurface }]}>You’ve used your 3 free messages today</Text>
                  <Text style={[styles.limitText, { color: colors.muted }]}>Chats stay on this device. Your daily allowance resets automatically, or Premium keeps Buddy unlimited.</Text>
                  <Pressable testID="coach-upgrade-btn" style={[styles.upgradeBtn, { backgroundColor: colors.streak }]} onPress={() => router.push("/premium")}><Ionicons name="star" size={16} color="#fff" /><Text style={styles.upgradeText}>See Premium</Text></Pressable>
                </View>
              )}
            </>
          )}
        </ScrollView>

        {!loading && error && messages.length > 0 && (
          <View style={[styles.inlineError, !compact && styles.webChrome, { backgroundColor: colors.card, borderColor: colors.warning }]} accessibilityLiveRegion="assertive" testID="coach-send-error-state">
            <Ionicons name="alert-circle-outline" size={17} color={colors.warning} /><Text style={[styles.inlineErrorText, { color: colors.onSurface }]}>{error.message}</Text>
            {error.retryable && failedMessage && <Pressable accessibilityRole="button" accessibilityLabel="Retry failed message" onPress={() => void send(failedMessage.content, failedMessage.id)} disabled={sending} style={styles.inlineRetry} testID="coach-message-retry-btn"><Text style={[styles.inlineRetryText, { color: colors.brand }]}>Retry</Text></Pressable>}
          </View>
        )}

        {visibleQuota && !visibleQuota.premium && !limitReached && (
          <Pressable accessibilityRole="button" accessibilityLabel={`${visibleQuota.remaining} free Buddy messages remaining today. View Premium.`} testID="coach-quota-chip" onPress={() => router.push("/premium")} style={[styles.quotaChip, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name="chatbubble-ellipses" size={12} color={colors.streak} /><Text style={[styles.quotaText, { color: colors.muted }]}>{visibleQuota.remaining} of 3 free messages left today · Premium is unlimited</Text>
          </Pressable>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={[styles.promptScroller, !compact && styles.webChrome]} contentContainerStyle={styles.promptContent}>
          {track.coachPrompts.map((prompt) => (
            <Pressable key={prompt} accessibilityRole="button" accessibilityLabel={`Send quick message: ${prompt}`} testID={`quick-prompt-${prompt}`} style={[styles.promptChip, { backgroundColor: colors.card, borderColor: colors.border }]} onPress={() => void send(prompt)} disabled={loading || sending || limitReached}>
              <Text style={[styles.promptText, { color: colors.onSurface }]}>{prompt}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={[styles.composer, compact && styles.mobileComposer, !compact && styles.webChrome, { paddingBottom: Math.max(insets.bottom, spacing.sm) + (compact ? 66 : 12), backgroundColor: colors.surfaceSecondary }]}>
          <Text style={[styles.safetyText, { color: colors.muted }]}>Behavioral support, not medical care. For immediate danger or severe withdrawal, contact local emergency or clinical services.</Text>
          <View style={styles.inputRow}>
            <TextInput
              testID="coach-input"
              style={[styles.input, { backgroundColor: colors.card, color: colors.onSurface, borderColor: error ? colors.warning : colors.border }]}
              placeholder={limitReached ? "Free messages reset tomorrow" : "Talk to Buddy…"}
              placeholderTextColor={colors.muted}
              value={input}
              onChangeText={(value) => { setInput(value); if (error) setError(null); }}
              multiline
              maxLength={2000}
              editable={!loading && !sending && !limitReached}
              submitBehavior="submit"
              onSubmitEditing={() => void send(input)}
              accessibilityLabel="Message Buddy"
              accessibilityHint="Enter up to 2,000 characters, then press send"
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Send message" testID="coach-send-btn" style={[styles.sendBtn, { backgroundColor: input.trim() && !loading && !sending && !limitReached ? colors.brand : colors.surfaceTertiary }]} onPress={() => void send(input)} disabled={!input.trim() || loading || sending || limitReached}>
              {sending ? <ActivityIndicator size="small" color={colors.muted} /> : <Ionicons name="arrow-up" size={20} color={input.trim() && !loading && !limitReached ? "#fff" : colors.muted} />}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={historyOpen} transparent animationType="slide" onRequestClose={() => setHistoryOpen(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close chat history" onPress={() => setHistoryOpen(false)} />
          <View style={[styles.historySheet, !compact && styles.historySheetWide, { paddingBottom: Math.max(insets.bottom, spacing.lg), backgroundColor: colors.card, borderColor: colors.border }]} testID="coach-history-sheet">
            <View style={styles.historyHeader}>
              <View style={styles.historyHeading}>
                <View style={[styles.historyIcon, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name="time-outline" size={21} color={colors.brand} /></View>
                <View>
                  <Text style={[styles.historyTitle, { color: colors.onSurface }]}>Your chats</Text>
                  <Text style={[styles.historySubtitle, { color: colors.muted }]}>Stored on this device only</Text>
                </View>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close chat history" onPress={() => setHistoryOpen(false)} style={styles.closeButton}><Ionicons name="close" size={24} color={colors.onSurface} /></Pressable>
            </View>
            <ScrollView style={styles.historyList} contentContainerStyle={styles.historyContent} showsVerticalScrollIndicator={false}>
              <Pressable accessibilityRole="button" accessibilityLabel="Start a new chat" onPress={newChat} style={[styles.historyRow, { borderBottomColor: colors.border }]} testID="coach-sidebar-new-chat">
                <View style={[styles.historyDateIcon, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name="add" size={20} color={colors.brand} /></View>
                <Text style={[styles.historyDate, { color: colors.onSurface }]}>New chat</Text>
              </Pressable>
              {chats.threads.length === 0 ? (
                <View style={styles.emptyHistory}>
                  <Ionicons name="chatbubbles-outline" size={30} color={colors.muted} />
                  <Text style={[styles.emptyHistoryTitle, { color: colors.onSurface }]}>No saved conversations yet</Text>
                  <Text style={[styles.emptyHistoryText, { color: colors.muted }]}>Conversations you start on this device will appear here.</Text>
                </View>
              ) : chats.threads.map((thread) => (
                <Pressable key={thread.id} accessibilityRole="button" accessibilityLabel={`Open ${thread.title}`} onPress={() => openThread(thread.id)} style={[styles.historyRow, { borderBottomColor: colors.border }]}>
                  <View style={[styles.historyDateIcon, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.brand} /></View>
                  <View style={styles.historyRowCopy}>
                    <View style={styles.historyRowTop}><Text numberOfLines={1} style={[styles.historyDate, { color: colors.onSurface, flex: 1 }]}>{thread.title}</Text><Text style={[styles.historyCount, { color: colors.muted }]}>{dayLabel(thread.updatedAt)}</Text></View>
                    <Text numberOfLines={1} style={[styles.historyPreview, { color: colors.muted }]}>{thread.messages.at(-1)?.content ?? "Start a conversation"}</Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${thread.title}`} hitSlop={8} onPress={() => {
                    if (!user || sending) return;
                    const threads = chatsRef.current.threads.filter((item) => item.id !== thread.id);
                    commitChats({ ...chatsRef.current, threads, activeThreadId: chatsRef.current.activeThreadId === thread.id ? threads[0]?.id ?? null : chatsRef.current.activeThreadId }, user.id);
                  }}><Ionicons name="trash-outline" size={18} color={colors.muted} /></Pressable>
                </Pressable>
              ))}
            </ScrollView>
            {chats.threads.length > 0 && (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear all Buddy chat history" disabled={clearing} onPress={confirmClearHistory} style={[styles.clearHistoryButton, { borderColor: colors.border }]} testID="coach-clear-history-btn">
                {clearing ? <ActivityIndicator size="small" color={colors.warning} /> : <Ionicons name="trash-outline" size={18} color={colors.warning} />}
                <Text style={[styles.clearHistoryText, { color: colors.warning }]}>{clearing ? "Clearing…" : "Clear all history"}</Text>
              </Pressable>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centeredPage: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md },
  authCard: { width: "100%", maxWidth: 460, borderRadius: radius.lg, borderWidth: 1, padding: spacing.xl, alignItems: "center", gap: spacing.md, boxShadow: "0 12px 34px rgba(19,35,31,0.10)", elevation: 5 },
  authIcon: { width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center" },
  authTitle: { fontSize: 22, lineHeight: 28, textAlign: "center", fontWeight: "800", fontFamily: fonts.regular },
  authBody: { maxWidth: 360, fontSize: 14, lineHeight: 21, textAlign: "center", fontFamily: fonts.regular },
  authButton: { width: "100%", minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, borderRadius: radius.md, marginTop: spacing.sm },
  authButtonText: { color: "#fff", fontSize: 15, fontWeight: "800", fontFamily: fonts.regular },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  headerCopy: { flex: 1 },
  headerButton: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  coachAvatar: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: "rgba(120,180,200,0.25)", alignItems: "center", justifyContent: "center", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  coachAvatarImage: { width: 40, height: 40 },
  title: { fontSize: 18, fontWeight: "800", fontFamily: fonts.regular },
  subtitle: { fontSize: 12, fontWeight: "600", fontFamily: fonts.regular },
  premiumBadge: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.pill, paddingHorizontal: spacing.sm, height: 28 },
  premiumText: { color: "#fff", fontSize: 10, fontWeight: "800", fontFamily: fonts.regular },
  conversation: { padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  mobileConversation: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  webConversation: { width: "100%", maxWidth: 760, alignSelf: "center" },
  webChrome: { width: "100%", maxWidth: 760, alignSelf: "center" },
  stateWrap: { minHeight: 300, alignItems: "center", justifyContent: "center", gap: spacing.md },
  stateText: { fontSize: 13, fontFamily: fonts.regular },
  errorCard: { minHeight: 260, borderRadius: radius.lg, borderWidth: 1, padding: spacing.xl, alignItems: "center", justifyContent: "center", gap: spacing.sm },
  errorTitle: { fontSize: 17, fontWeight: "800", fontFamily: fonts.regular },
  errorText: { fontSize: 13, lineHeight: 19, textAlign: "center", fontFamily: fonts.regular },
  retryButton: { minWidth: 120, height: 42, paddingHorizontal: spacing.lg, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginTop: spacing.sm },
  retryText: { color: "#fff", fontSize: 13, fontWeight: "800", fontFamily: fonts.regular },
  bubble: { maxWidth: "82%", paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.lg, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  mobileBubble: { maxWidth: "90%", paddingHorizontal: spacing.md },
  bubbleText: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular },
  messageTime: { alignSelf: "flex-end", fontSize: 9, lineHeight: 12, marginTop: 5, fontFamily: fonts.regular },
  failedActions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: spacing.sm, marginTop: 5 },
  failedLabel: { color: "#fff", opacity: 0.9, fontSize: 10, fontWeight: "700", fontFamily: fonts.regular },
  failedRetryText: { color: "#fff", fontSize: 11, fontWeight: "900", textDecorationLine: "underline", fontFamily: fonts.regular },
  typingBubble: { alignSelf: "flex-start", maxWidth: "88%", minHeight: 46, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, borderWidth: 1, borderRadius: radius.lg, borderBottomLeftRadius: 6 },
  typingText: { flex: 1, fontSize: 12, fontFamily: fonts.regular },
  promptScroller: { maxHeight: 56, flexGrow: 0 },
  promptContent: { gap: spacing.sm, paddingHorizontal: spacing.lg, alignItems: "center" },
  promptChip: { paddingHorizontal: spacing.lg, height: 38, borderRadius: radius.pill, borderWidth: 1, borderBottomWidth: 3, alignItems: "center", justifyContent: "center", flexShrink: 0, boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  promptText: { fontSize: 13, fontWeight: "600", fontFamily: fonts.regular },
  composer: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs, gap: spacing.xs },
  mobileComposer: { paddingHorizontal: spacing.md },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm },
  input: { flex: 1, minHeight: 46, maxHeight: 110, borderRadius: radius.lg, borderWidth: 1, paddingHorizontal: spacing.lg, paddingVertical: 12, fontSize: 15, fontFamily: fonts.regular },
  sendBtn: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.25)", alignItems: "center", justifyContent: "center", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  limitCard: { borderRadius: radius.md, borderWidth: 1.5, padding: spacing.xl, gap: spacing.sm, marginTop: spacing.md },
  centerIcon: { alignSelf: "center" },
  limitTitle: { fontSize: 16, fontWeight: "800", fontFamily: fonts.regular, textAlign: "center" },
  limitText: { fontSize: 13, lineHeight: 19, textAlign: "center", fontFamily: fonts.regular },
  upgradeBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, height: 48, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.24)", marginTop: spacing.sm, boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  upgradeText: { color: "#fff", fontSize: 14, fontWeight: "700", fontFamily: fonts.regular },
  quotaChip: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, alignSelf: "center", paddingHorizontal: spacing.md, minHeight: 28, borderRadius: radius.pill, borderWidth: 1, borderBottomWidth: 3, marginBottom: spacing.xs },
  quotaText: { fontSize: 11, fontWeight: "600", fontFamily: fonts.regular },
  inlineError: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginHorizontal: spacing.lg, marginBottom: spacing.xs, padding: spacing.sm, borderWidth: 1, borderRadius: radius.md },
  inlineErrorText: { flex: 1, fontSize: 11, lineHeight: 16, fontFamily: fonts.regular },
  inlineRetry: { minWidth: 52, minHeight: 36, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.sm },
  inlineRetryText: { fontSize: 12, fontWeight: "800", fontFamily: fonts.regular },
  safetyText: { fontSize: 9, lineHeight: 12, textAlign: "center", fontFamily: fonts.regular },
  modalBackdrop: { flex: 1, justifyContent: "flex-start", alignItems: "flex-start", backgroundColor: "rgba(7,20,18,0.45)" },
  historySheet: { width: "86%", maxWidth: 380, height: "100%", borderRightWidth: 1, paddingTop: spacing.xl, overflow: "hidden" },
  historySheetWide: { width: 360, maxWidth: 360 },
  sheetHandle: { width: 42, height: 4, borderRadius: 2, backgroundColor: "rgba(100,120,116,0.3)", alignSelf: "center", marginBottom: spacing.sm },
  historyHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  historyHeading: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  historyIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  historyTitle: { fontSize: 19, fontWeight: "800", fontFamily: fonts.regular },
  historySubtitle: { fontSize: 11, marginTop: 2, fontFamily: fonts.regular },
  closeButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  historyList: { flexShrink: 1 },
  historyContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  historyRow: { minHeight: 82, flexDirection: "row", alignItems: "center", gap: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: spacing.md },
  historyDateIcon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  historyRowCopy: { flex: 1, gap: 4 },
  historyRowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  historyDate: { fontSize: 14, fontWeight: "800", fontFamily: fonts.regular },
  historyCount: { fontSize: 10, fontWeight: "600", fontFamily: fonts.regular },
  historyPreview: { fontSize: 12, lineHeight: 17, fontFamily: fonts.regular },
  emptyHistory: { minHeight: 250, alignItems: "center", justifyContent: "center", gap: spacing.sm, paddingHorizontal: spacing.xl },
  emptyHistoryTitle: { fontSize: 16, fontWeight: "800", textAlign: "center", fontFamily: fonts.regular },
  emptyHistoryText: { maxWidth: 300, fontSize: 12, lineHeight: 18, textAlign: "center", fontFamily: fonts.regular },
  clearHistoryButton: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, marginHorizontal: spacing.lg },
  clearHistoryText: { fontSize: 13, fontWeight: "800", fontFamily: fonts.regular },
});
