import { Ionicons } from "@expo/vector-icons";
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioRecorder, useAudioRecorderState } from "expo-audio";
import * as FileSystem from "expo-file-system/legacy";
import { Image } from "expo-image";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiGet, apiPost } from "@/src/api/client";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { fonts, radius, spacing } from "@/src/theme";
import { supabase } from "@/src/lib/supabase";
import { createCallInvite, parseCallInvite, type BreaksyCallMode } from "@/src/lib/calls";
import { parseGroupInvite } from "@/src/lib/group-invites";

export default function ChatScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id, name, username } = useLocalSearchParams<{ id: string; name?: string; username?: string }>();

  const [messages, setMessages] = useState<any[]>([]);
  const [loadError, setLoadError] = useState("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [friend, setFriend] = useState<any>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [recording, setRecording] = useState(false);
  const [micSheet, setMicSheet] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [startingCall, setStartingCall] = useState<BreaksyCallMode | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);
  const player = useAudioPlayer();
  const scrollRef = useRef<ScrollView>(null);
  const firstLoad = useRef(true);

  const load = useCallback(async () => {
    try {
      const d = await apiGet(`/chats/${id}/messages`);
      setMessages(d.items);
      setLoadError("");
      if (firstLoad.current) {
        firstLoad.current = false;
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 100);
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Messages could not be loaded.");
    }
  }, [id]);

  useEffect(() => {
    apiGet(`/users/${id}`).then(setFriend).catch(() => {});
    load();
    const channel = supabase
      .channel(`direct-chat:${user?.id}:${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "qb_direct_messages" }, (event) => {
        const message = (event.new || event.old) as { sender_id?: string; recipient_id?: string };
        if ([message.sender_id, message.recipient_id].includes(id)) void load();
      })
      .subscribe();
    const fallback = setInterval(load, 15000);
    return () => {
      clearInterval(fallback);
      void supabase.removeChannel(channel);
    };
  }, [id, load, user?.id]);

  const blockUser = async () => {
    setOptionsOpen(false);
    try {
      await apiPost(`/users/${id}/block`);
      toast.show(`@${username || "user"} blocked`, "info");
      router.back();
    } catch (e: any) {
      toast.show(e.message, "error");
    }
  };

  const reportUser = async (reason: string) => {
    setOptionsOpen(false);
    try {
      const res = await apiPost("/reports", { user_id: id, reason });
      toast.show(res.message || "Report submitted", "success");
    } catch (e: any) {
      toast.show(e.message, "error");
    }
  };

  const startRecording = async () => {
    const perm = await AudioModule.getRecordingPermissionsAsync();
    if (!perm.granted) {
      if (perm.canAskAgain) {
        toast.show("Buddy needs mic access to record voice notes", "info");
        const req = await AudioModule.requestRecordingPermissionsAsync();
        if (!req.granted) return;
      } else {
        setMicSheet(true);
        return;
      }
    }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
    } catch {
      toast.show("Couldn't start recording on this device", "error");
    }
  };

  const stopRecording = async (sendIt: boolean) => {
    try {
      const durationSec = Math.max(1, Math.round((recorderState.durationMillis || 0) / 1000));
      await recorder.stop();
      setRecording(false);
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!sendIt) return;
      const uri = recorder.uri;
      if (!uri) return toast.show("Recording was empty", "error");
      let b64 = "";
      let mime = "audio/mp4";
      if (Platform.OS === "web") {
        const blob = await (await fetch(uri)).blob();
        mime = blob.type || "audio/webm";
        b64 = await new Promise<string>((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result).split(",")[1] || "");
          fr.onerror = reject;
          fr.readAsDataURL(blob);
        });
      } else {
        b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
      }
      if (!b64) return toast.show("Recording was empty", "error");
      await apiPost(`/chats/${id}/messages`, { type: "voice", audio: b64, audio_mime: mime, duration: durationSec });
      load();
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (e: any) {
      setRecording(false);
      toast.show(e.message || "Voice message failed", "error");
    }
  };

  const sendImage = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.3, base64: Platform.OS === "web" });
    if (res.canceled || !res.assets?.[0]) return;
    try {
      let image = res.assets[0].base64;
      if (Platform.OS !== "web") {
        for (const [width, compress] of [[1200, 0.65], [900, 0.5], [700, 0.4]] as const) {
          const resized = await ImageManipulator.manipulateAsync(res.assets[0].uri, [{ resize: { width } }], { compress, format: ImageManipulator.SaveFormat.JPEG });
          image = await FileSystem.readAsStringAsync(resized.uri, { encoding: FileSystem.EncodingType.Base64 });
          if (image.length < 900_000) break;
        }
      }
      if (!image || image.length >= 900_000) throw new Error("This image is too large to send. Choose a smaller photo.");
      await apiPost(`/chats/${id}/messages`, { type: "image", image: `data:image/jpeg;base64,${image}` });
      load();
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (e: any) {
      toast.show(e.message, "error");
    }
  };

  const togglePlay = (m: any) => {
    if (playingId === m.id) {
      player.pause();
      setPlayingId(null);
      return;
    }
    try {
      if (!m.audio_url) {
        toast.show("This voice message is no longer available", "error");
        return;
      }
      player.replace({ uri: m.audio_url });
      player.play();
      setPlayingId(m.id);
    } catch {
      toast.show("Couldn't play this voice message", "error");
    }
  };

  const visibleMessages = searchQuery.trim()
    ? messages.filter((m) => (m.type ?? "text") === "text" && (m.text || "").toLowerCase().includes(searchQuery.trim().toLowerCase()))
    : messages;

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setInput("");
    setSending(true);
    // optimistic
    const optimistic = { id: `tmp-${Date.now()}`, sender_id: user?.id, text, created_at: new Date().toISOString() };
    setMessages((m) => [...m, optimistic]);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    try {
      const sent = await apiPost(`/chats/${id}/messages`, { text });
      setMessages((current) => current.map((message) => message.id === optimistic.id ? sent : message));
      void load();
    } catch (error) {
      setMessages((m) => m.filter((msg) => msg.id !== optimistic.id));
      setInput(text);
      toast.show(error instanceof Error ? error.message : "Message could not be sent", "error");
    } finally {
      setSending(false);
    }
  };

  const startCall = async (mode: BreaksyCallMode) => {
    if (startingCall) return;
    setStartingCall(mode);
    try {
      const call = await apiPost("/calls", { callee_id: id, mode });
      const invite = createCallInvite(mode, call.id);
      router.push(`/call/${call.id}` as never);
      // The call must not depend on the optional chat transcript entry.
      void apiPost(`/chats/${id}/messages`, { text: invite })
        .then(() => load())
        .catch(() => {});
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "The call could not be started", "error");
    } finally {
      setStartingCall(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} testID="chat-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.md, backgroundColor: colors.surfaceSecondary, borderBottomColor: colors.border }]}>
        <Pressable testID="chat-back-btn" accessibilityRole="button" accessibilityLabel="Go back" hitSlop={6} onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={[styles.title, { color: colors.onSurface }]} testID="chat-friend-name">{name || "Friend"}</Text>
            {friend?.online === true && <View style={styles.onlineDot} testID="chat-online-dot" />}
          </View>
          <Text style={[styles.subtitle, { color: colors.muted }]}>
            {friend?.online === true ? "Online" : username ? `@${username}` : ""}
          </Text>
        </View>
        <Pressable testID="chat-audio-call-btn" accessibilityRole="button" accessibilityLabel="Start an audio call" disabled={Boolean(startingCall)} hitSlop={6} onPress={() => startCall("audio")} style={styles.backBtn}>
          <Ionicons name={startingCall === "audio" ? "hourglass-outline" : "call-outline"} size={20} color={colors.brand} />
        </Pressable>
        <Pressable testID="chat-video-call-btn" accessibilityRole="button" accessibilityLabel="Start a video call" disabled={Boolean(startingCall)} hitSlop={6} onPress={() => startCall("video")} style={styles.backBtn}>
          <Ionicons name={startingCall === "video" ? "hourglass-outline" : "videocam-outline"} size={21} color={colors.brand} />
        </Pressable>
        <Pressable testID="chat-search-btn" accessibilityRole="button" accessibilityLabel={searchOpen ? "Close message search" : "Search messages"} accessibilityState={{ expanded: searchOpen }} hitSlop={6} onPress={() => { setSearchOpen(!searchOpen); setSearchQuery(""); }} style={styles.backBtn}>
          <Ionicons name={searchOpen ? "close-circle-outline" : "search"} size={20} color={colors.muted} />
        </Pressable>
        <Pressable testID="chat-options-btn" accessibilityRole="button" accessibilityLabel="Open safety options" hitSlop={6} onPress={() => setOptionsOpen(true)} style={styles.backBtn}>
          <Ionicons name="ellipsis-vertical" size={20} color={colors.muted} />
        </Pressable>
      </View>

      {searchOpen && (
        <View style={[styles.searchRow, { backgroundColor: colors.surfaceSecondary, borderBottomColor: colors.border }]}>
          <Ionicons name="search" size={16} color={colors.muted} />
          <TextInput
            testID="chat-search-input"
            accessibilityLabel="Search this conversation"
            style={[styles.searchInput, { color: colors.onSurface }]}
            placeholder="Search messages…"
            placeholderTextColor={colors.muted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus
          />
          {searchQuery.trim().length > 0 && (
            <Text style={[styles.searchCount, { color: colors.muted }]} testID="chat-search-count">
              {visibleMessages.length} found
            </Text>
          )}
        </View>
      )}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior="translate-with-padding" keyboardVerticalOffset={0}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xl }}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        >
          {!!loadError && <Pressable accessibilityRole="button" accessibilityLabel="Retry loading messages" onPress={() => void load()} style={[styles.empty, { backgroundColor: colors.surfaceTertiary }]}><Text style={[styles.emptyText, { color: colors.onSurface }]}>{loadError} Tap to retry.</Text></Pressable>}
          {messages.length === 0 && !loadError && (
            <View style={styles.empty}>
              <Ionicons name="hand-left-outline" size={40} color={colors.muted} />
              <Text style={[styles.emptyText, { color: colors.muted }]}>Say hi and cheer each other on!</Text>
            </View>
          )}
          {visibleMessages.map((m) => {
            const mine = m.sender_id === user?.id;
            const call = parseCallInvite(m.text);
            const groupInvite = parseGroupInvite(m.text);
            const receiptIcon = String(m.id).startsWith("tmp-")
              ? "time-outline"
              : m.delivered_at
                ? "checkmark-done"
                : "checkmark";
            const receiptLabel = m.read_at ? "Read" : m.delivered_at ? "Delivered" : String(m.id).startsWith("tmp-") ? "Sending" : "Sent";
            return (
              <View
                key={m.id}
                style={[
                  styles.bubble,
                  m.type === "image" && styles.imageBubble,
                  mine
                    ? { alignSelf: "flex-end", backgroundColor: colors.brand, borderBottomRightRadius: 6 }
                    : { alignSelf: "flex-start", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: 6 },
                ]}
                testID={`chat-message-${mine ? "mine" : "theirs"}`}
              >
                {call ? (
                  <View style={styles.callInvite}>
                    <View style={[styles.callIcon, { backgroundColor: mine ? "rgba(255,255,255,0.18)" : colors.surfaceTertiary }]}>
                      <Ionicons name={call.mode === "video" ? "videocam" : "call"} size={22} color={mine ? "#fff" : colors.brand} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.callTitle, { color: mine ? "#fff" : colors.onSurface }]}>{call.mode === "video" ? "Video call" : "Audio call"}</Text>
                      <Text style={[styles.callMeta, { color: mine ? "rgba(255,255,255,0.78)" : colors.muted }]}>Private in-app call</Text>
                    </View>
                    <Pressable testID={`join-call-${m.id}`} accessibilityRole="button" accessibilityLabel={`Join ${call.mode} call`} onPress={() => router.push(`/call/${call.callId}` as never)} style={[styles.joinCallBtn, { backgroundColor: mine ? "#fff" : colors.brandSecondary }]}>
                      <Text style={[styles.joinCallText, { color: mine ? colors.brand : "#fff" }]}>Join</Text>
                    </Pressable>
                  </View>
                ) : groupInvite ? (
                  <View style={styles.callInvite}>
                    <View style={[styles.callIcon, { backgroundColor: mine ? "rgba(255,255,255,0.18)" : colors.surfaceTertiary }]}>
                      <Text style={styles.groupInviteEmoji}>{groupInvite.emoji}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.callTitle, { color: mine ? "#fff" : colors.onSurface }]} numberOfLines={1}>Join {groupInvite.name}</Text>
                      <Text style={[styles.callMeta, { color: mine ? "rgba(255,255,255,0.78)" : colors.muted }]}>Support group invitation</Text>
                    </View>
                    <Pressable
                      testID={`open-group-invite-${m.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${groupInvite.name} group invitation`}
                      onPress={() => router.push({ pathname: "/group/[id]", params: { id: groupInvite.groupId } })}
                      style={[styles.joinCallBtn, { backgroundColor: mine ? "#fff" : colors.brandSecondary }]}
                    >
                      <Text style={[styles.joinCallText, { color: mine ? colors.brand : "#fff" }]}>Open</Text>
                    </Pressable>
                  </View>
                ) : m.type === "image" && m.image ? (
                  <Image source={{ uri: m.image }} style={styles.msgImage} contentFit="cover" />
                ) : m.type === "voice" ? (
                  <Pressable testID={`voice-play-${m.id}`} accessibilityRole="button" accessibilityLabel={`${playingId === m.id ? "Pause" : "Play"} voice message, ${m.duration ? `${m.duration} seconds` : "duration unknown"}`} style={styles.voiceRow} onPress={() => togglePlay(m)}>
                    <Ionicons name={playingId === m.id ? "pause-circle" : "play-circle"} size={34} color={mine ? "#fff" : colors.brand} />
                    <View style={[styles.voiceBar, { backgroundColor: mine ? "rgba(255,255,255,0.35)" : colors.surfaceTertiary }]}>
                      <View style={[styles.voiceBarFill, { backgroundColor: mine ? "#fff" : colors.brand }]} />
                    </View>
                    <Text style={[styles.voiceDur, { color: mine ? "rgba(255,255,255,0.85)" : colors.muted }]}>
                      {m.duration ? `${m.duration}s` : "▶"}
                    </Text>
                  </Pressable>
                ) : (
                  <Text style={[styles.bubbleText, { color: mine ? "#fff" : colors.onSurface }]}>{m.text}</Text>
                )}
                <View style={styles.timeRow}>
                  <Text style={[styles.time, { color: mine ? "rgba(255,255,255,0.7)" : colors.muted }]}>
                    {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </Text>
                  {mine && (
                    <Ionicons
                      testID={`message-receipt-${m.id}`}
                      accessibilityLabel={receiptLabel}
                      name={receiptIcon}
                      size={14}
                      color={m.read_at ? "#BAE6FD" : "rgba(255,255,255,0.82)"}
                    />
                  )}
                </View>
              </View>
            );
          })}
        </ScrollView>

        <View style={[styles.inputRow, { paddingBottom: insets.bottom + spacing.md, backgroundColor: colors.surfaceSecondary }]}>
          {recording ? (
            <>
              <Pressable testID="record-cancel-btn" accessibilityRole="button" accessibilityLabel="Discard voice recording" onPress={() => stopRecording(false)} style={styles.iconBtn}>
                <Ionicons name="trash-outline" size={24} color={colors.error} />
              </Pressable>
              <View style={[styles.recordingPill, { backgroundColor: colors.card, borderColor: colors.error }]} testID="recording-indicator">
                <View style={[styles.recDot, { backgroundColor: colors.error }]} />
                <Text style={[styles.recTime, { color: colors.onSurface }]}>
                  Recording… {Math.floor((recorderState.durationMillis || 0) / 1000)}s
                </Text>
              </View>
              <Pressable testID="record-send-btn" accessibilityRole="button" accessibilityLabel="Send voice recording" style={[styles.sendBtn, { backgroundColor: colors.brand }]} onPress={() => stopRecording(true)}>
                <Ionicons name="arrow-up" size={20} color="#fff" />
              </Pressable>
            </>
          ) : (
            <>
              <Pressable testID="chat-image-btn" accessibilityRole="button" accessibilityLabel="Choose an image to send" onPress={sendImage} style={styles.iconBtn}>
                <Ionicons name="image-outline" size={26} color={colors.muted} />
              </Pressable>
              <TextInput
                testID="chat-input"
                accessibilityLabel="Write a message"
                style={[styles.input, { backgroundColor: colors.card, color: colors.onSurface, borderColor: colors.border }]}
                placeholder="Message…"
                placeholderTextColor={colors.muted}
                value={input}
                onChangeText={setInput}
                multiline
              />
              {input.trim() ? (
                <Pressable
                  testID="chat-send-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Send message"
                  style={[styles.sendBtn, { backgroundColor: colors.brand }]}
                  onPress={send}
                  disabled={sending}
                >
                  <Ionicons name="arrow-up" size={20} color="#fff" />
                </Pressable>
              ) : (
                <Pressable testID="chat-mic-btn" accessibilityRole="button" accessibilityLabel="Record a voice message" style={[styles.sendBtn, { backgroundColor: colors.brandSecondary }]} onPress={startRecording}>
                  <Ionicons name="mic" size={20} color="#fff" />
                </Pressable>
              )}
            </>
          )}
        </View>
      </KeyboardAvoidingView>

      {/* Mic permission sheet */}
      <Modal visible={micSheet} transparent animationType="slide" onRequestClose={() => setMicSheet(false)}>
        <Pressable style={styles.modalOverlay} accessibilityViewIsModal onPress={() => setMicSheet(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + spacing.xl }]} onPress={() => {}}>
            <Ionicons name="mic-outline" size={36} color={colors.brand} style={{ alignSelf: "center" }} />
            <Text style={[styles.sheetTitle, { color: colors.onSurface }]}>Microphone access needed</Text>
            <Text style={[styles.micSheetText, { color: colors.muted }]}>
              To send voice messages, enable microphone access for Breaksy in your device settings.
            </Text>
            <Pressable
              testID="open-settings-btn"
              accessibilityRole="button"
              accessibilityLabel="Open device settings"
              style={[styles.sheetBtn, { backgroundColor: colors.brand }]}
              onPress={() => { setMicSheet(false); Linking.openSettings(); }}
            >
              <Ionicons name="settings-outline" size={18} color="#fff" />
              <Text style={[styles.sheetBtnText, { color: "#fff" }]}>Open Settings</Text>
            </Pressable>
            <Pressable testID="mic-sheet-cancel" accessibilityRole="button" accessibilityLabel="Close microphone permission message" style={[styles.sheetBtn, { backgroundColor: colors.surfaceTertiary }]} onPress={() => setMicSheet(false)}>
              <Text style={[styles.sheetBtnText, { color: colors.onSurface }]}>Not now</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Safety options bottom sheet */}
      <Modal visible={optionsOpen} transparent animationType="slide" onRequestClose={() => setOptionsOpen(false)}>
        <Pressable style={styles.modalOverlay} accessibilityViewIsModal onPress={() => setOptionsOpen(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + spacing.xl }]} onPress={() => {}}>
            <Text style={[styles.sheetTitle, { color: colors.onSurface }]}>Safety options</Text>
            <Pressable testID="report-spam-btn" accessibilityRole="button" accessibilityLabel="Report this user for spam" style={[styles.sheetBtn, { backgroundColor: colors.surfaceTertiary }]} onPress={() => reportUser("Spam")}>
              <Ionicons name="flag-outline" size={18} color={colors.onSurface} />
              <Text style={[styles.sheetBtnText, { color: colors.onSurface }]}>Report spam</Text>
            </Pressable>
            <Pressable testID="report-abuse-btn" accessibilityRole="button" accessibilityLabel="Report this user for abuse" style={[styles.sheetBtn, { backgroundColor: colors.surfaceTertiary }]} onPress={() => reportUser("Abuse")}>
              <Ionicons name="warning-outline" size={18} color={colors.onSurface} />
              <Text style={[styles.sheetBtnText, { color: colors.onSurface }]}>Report abuse</Text>
            </Pressable>
            <Pressable testID="block-user-btn" accessibilityRole="button" accessibilityLabel={`Block ${username || "user"}`} style={[styles.sheetBtn, { backgroundColor: "rgba(239,68,68,0.12)" }]} onPress={blockUser}>
              <Ionicons name="ban-outline" size={18} color={colors.error} />
              <Text style={[styles.sheetBtnText, { color: colors.error }]}>Block @{username || "user"}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 68, paddingHorizontal: spacing.md, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  backBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 17, fontWeight: "800", fontFamily: fonts.regular },
  subtitle: { fontSize: 12, fontFamily: fonts.regular },
  onlineDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: "#22C55E" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.xl, gap: spacing.md },
  sheetTitle: { fontSize: 17, fontWeight: "800", fontFamily: fonts.regular, textAlign: "center", marginBottom: spacing.xs },
  sheetBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, height: 48, borderRadius: radius.md },
  sheetBtnText: { fontSize: 14, fontWeight: "700", fontFamily: fonts.regular },
  empty: { alignItems: "center", paddingTop: spacing.xxxl, gap: spacing.sm },
  emptyText: { fontSize: 13, fontFamily: fonts.regular },
  bubble: { maxWidth: "82%", paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.lg, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  bubbleText: { fontSize: 15, lineHeight: 20, fontFamily: fonts.regular },
  timeRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 3, marginTop: 4 },
  time: { fontSize: 10, fontFamily: fonts.regular },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(100,116,139,0.18)" },
  input: { flex: 1, minHeight: 46, maxHeight: 110, borderRadius: radius.lg, borderWidth: 1, paddingHorizontal: spacing.lg, paddingVertical: 12, fontSize: 15, fontFamily: fonts.regular },
  sendBtn: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.24)", alignItems: "center", justifyContent: "center", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  iconBtn: { width: 46, height: 46, alignItems: "center", justifyContent: "center" },
  imageBubble: { padding: 6 },
  msgImage: { width: 200, height: 200, borderRadius: radius.md },
  voiceRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minWidth: 170 },
  voiceBar: { flex: 1, height: 4, borderRadius: 2, overflow: "hidden" },
  voiceBarFill: { width: "40%", height: 4, borderRadius: 2 },
  voiceDur: { fontSize: 11, fontWeight: "700", fontFamily: fonts.regular },
  callInvite: { minWidth: 250, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  callIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  groupInviteEmoji: { fontSize: 22 },
  callTitle: { fontSize: 14, fontWeight: "800", fontFamily: fonts.regular },
  callMeta: { fontSize: 10, marginTop: 2, fontFamily: fonts.regular },
  joinCallBtn: { minWidth: 54, height: 34, paddingHorizontal: spacing.md, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  joinCallText: { fontSize: 12, fontWeight: "800", fontFamily: fonts.regular },
  recordingPill: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm, height: 46, borderRadius: radius.lg, borderWidth: 1, paddingHorizontal: spacing.lg },
  recDot: { width: 10, height: 10, borderRadius: 5 },
  recTime: { fontSize: 14, fontWeight: "600", fontFamily: fonts.regular },
  searchRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  searchInput: { flex: 1, height: 38, fontSize: 14, fontFamily: fonts.regular },
  searchCount: { fontSize: 12, fontWeight: "600", fontFamily: fonts.regular },
  micSheetText: { fontSize: 13, lineHeight: 19, textAlign: "center", fontFamily: fonts.regular },
});
