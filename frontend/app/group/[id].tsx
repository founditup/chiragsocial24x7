import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiDelete, apiGet, apiPatch, apiPost } from "@/src/api/client";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { fonts, radius, spacing } from "@/src/theme";
import { supabase } from "@/src/lib/supabase";

export default function GroupChat() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [group, setGroup] = useState<any>(null);
  const [groupLoadError, setGroupLoadError] = useState("");
  const [messages, setMessages] = useState<any[]>([]);
  const [loadError, setLoadError] = useState("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState<any | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteQuery, setInviteQuery] = useState("");
  const [inviteResults, setInviteResults] = useState<any[]>([]);
  const [inviteSearching, setInviteSearching] = useState(false);
  const [inviteBusy, setInviteBusy] = useState<string | null>(null);
  const [memberBusy, setMemberBusy] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [room, setRoom] = useState<any | null>(null);
  const [roomBusy, setRoomBusy] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const firstLoad = useRef(true);
  const inviteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inviteVersion = useRef(0);
  const messagesLoading = useRef(false);

  const confirmAction = (title: string, message: string, action: string, onConfirm: () => void) => {
    if (Platform.OS === "web") {
      if (globalThis.confirm?.(`${title}\n\n${message}`)) onConfirm();
      return;
    }
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel" },
      { text: action, style: "destructive", onPress: onConfirm },
    ]);
  };

  const loadGroup = useCallback(async () => {
    try {
      const nextGroup = await apiGet(`/groups/${id}`);
      setGroup(nextGroup);
      setGroupLoadError("");
      if (nextGroup.is_member) {
        void apiGet(`/groups/${id}/room`).then(setRoom).catch(() => setRoom(null));
      } else {
        setRoom(null);
      }
      return true;
    } catch (error) {
      setGroupLoadError(error instanceof Error ? error.message : "Unable to load this group");
      return false;
    }
  }, [id]);

  const load = useCallback(async () => {
    if (messagesLoading.current) return;
    messagesLoading.current = true;
    try {
      const d = await apiGet(`/groups/${id}/messages`);
      if (!Array.isArray(d.items)) throw new Error("Group messages could not be loaded.");
      setMessages(d.items);
      setLoadError("");
      if (firstLoad.current) {
        firstLoad.current = false;
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 100);
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Group messages could not be loaded.");
    } finally {
      messagesLoading.current = false;
    }
  }, [id]);

  useEffect(() => {
    void loadGroup().then((ready) => { if (ready) void load(); });
    const channel = supabase
      .channel(`group-chat:${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "qb_group_messages", filter: `group_id=eq.${id}` }, () => void load())
      .subscribe();
    const fallback = setInterval(() => { if (AppState.currentState === "active") void load(); }, 15000);
    return () => {
      clearInterval(fallback);
      if (inviteTimer.current) clearTimeout(inviteTimer.current);
      void supabase.removeChannel(channel);
    };
  }, [id, load, loadGroup]);

  const searchPeople = (value: string) => {
    setInviteQuery(value);
    if (inviteTimer.current) clearTimeout(inviteTimer.current);
    const q = value.trim();
    const version = ++inviteVersion.current;
    if (!q) {
      setInviteResults([]);
      setInviteSearching(false);
      return;
    }
    setInviteSearching(true);
    inviteTimer.current = setTimeout(async () => {
      try {
        const data = await apiGet(`/users/search?q=${encodeURIComponent(q)}`);
        if (version === inviteVersion.current) setInviteResults(data.items || []);
      } catch (error) {
        if (version === inviteVersion.current) {
          setInviteResults([]);
          toast.show(error instanceof Error ? error.message : "Unable to search people", "error");
        }
      } finally {
        if (version === inviteVersion.current) setInviteSearching(false);
      }
    }, 300);
  };

  const invitePerson = async (person: any) => {
    if (inviteBusy || !group) return;
    setInviteBusy(person.id);
    try {
      if (person.friendship !== "friends") {
        if (person.friendship === "none") {
          await apiPost("/friends/request", { user_id: person.id });
          setInviteResults((items) => items.map((item) => item.id === person.id ? { ...item, friendship: "pending_sent" } : item));
          toast.show(`Friend request sent to @${person.username}. Invite them after they accept.`, "success");
        }
        return;
      }
      await apiPost(`/groups/${id}/members`, { user_id: person.id });
      setInviteResults((items) => items.filter((item) => item.id !== person.id));
      await loadGroup();
      toast.show(`${person.display_name} is now in the group`, "success");
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "Unable to invite this person", "error");
    } finally {
      setInviteBusy(null);
    }
  };

  const openRoom = async () => {
    if (roomBusy) return;
    setRoomBusy(true);
    try {
      const activeRoom = room ?? await apiPost(`/groups/${id}/room`, { title: `${group?.name || "Group"} support circle` });
      setRoom(activeRoom);
      router.push(`/group-room/${activeRoom.id}` as any);
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "Unable to open the audio room", "error");
    } finally {
      setRoomBusy(false);
    }
  };

  const removeMember = async (member: any) => {
    if (memberBusy || !canManage || member.role === "owner" || (member.role === "admin" && !isOwner) || member.id === user?.id) return;
    setMemberBusy(member.id);
    try {
      await apiDelete(`/groups/${id}/members/${member.id}`);
      await loadGroup();
      toast.show(`${member.display_name} was removed from the group`, "success");
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "Unable to remove this member", "error");
    } finally {
      setMemberBusy(null);
    }
  };

  const confirmRemoveMember = (member: any) => {
    confirmAction("Remove member?", `${member.display_name} will lose access to this group and its messages.`, "Remove", () => void removeMember(member));
  };

  const changeMemberRole = async (member: any) => {
    if (memberBusy || group?.membership_role !== "owner") return;
    setMemberBusy(member.id);
    const nextRole = member.role === "admin" ? "member" : "admin";
    try {
      await apiPatch(`/groups/${id}/members/${member.id}`, { role: nextRole });
      await loadGroup();
      toast.show(nextRole === "admin" ? `${member.display_name} is now an admin` : `${member.display_name} is now a member`, "success");
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "Unable to change this member's role", "error");
    } finally {
      setMemberBusy(null);
    }
  };

  const send = async () => {
    const text = input.trim();
    if (!text || sending || !group?.is_member) return;
    setInput("");
    setSending(true);
    try {
      const sent = await apiPost(`/groups/${id}/messages`, { text, parent_message_id: replyingTo?.id ?? null });
      setMessages((current) => [...current, { ...sent, sender: { display_name: user?.display_name || "You" } }]);
      setReplyingTo(null);
      void load();
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (e: any) {
      setInput(text);
      toast.show(e.message, "error");
    } finally {
      setSending(false);
    }
  };

  const leave = async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      await apiPost(`/groups/${id}/leave`);
      toast.show("You left the group", "info");
      router.back();
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setLeaving(false);
    }
  };

  const confirmLeave = () => {
    confirmAction("Leave group?", isOwner
      ? "Ownership will pass to an admin or another member. If no one else is here, the group will be deleted. You will lose access to its messages."
      : "You will lose access to this group's messages. An owner or admin can add you again later.", "Leave", () => void leave());
  };

  const deleteGroup = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await apiDelete(`/groups/${id}`);
      toast.show("Group deleted", "success");
      router.back();
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "Unable to delete this group", "error");
    } finally {
      setDeleting(false);
    }
  };

  const confirmDelete = () => {
    confirmAction(
      "Delete group?",
      "This permanently removes the group, its messages, and active rooms for every member.",
      "Delete group", () => void deleteGroup(),
    );
  };

  const canManage = group?.membership_role === "owner" || group?.membership_role === "admin";
  const isOwner = group?.membership_role === "owner";

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} testID="group-chat-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.md, backgroundColor: colors.surfaceSecondary, borderBottomColor: colors.border }]}>
        <Pressable testID="group-back-btn" accessibilityRole="button" accessibilityLabel="Go back" hitSlop={6} onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.onSurface }]} testID="group-name" numberOfLines={1}>
            {group ? `${group.emoji} ${group.name}` : "Group"}
          </Text>
          <Text style={[styles.subtitle, { color: colors.muted }]}>{group?.member_count ?? "…"} members</Text>
        </View>
        {group?.is_member && (
          <>
            {canManage && (
              <Pressable testID="group-invite-btn" accessibilityRole="button" accessibilityLabel="Manage group members" hitSlop={6} onPress={() => setInviteOpen(true)} style={styles.backBtn}>
                <Ionicons name="people-outline" size={22} color={colors.brand} />
              </Pressable>
            )}
            {group.is_member && (
              <Pressable testID="group-leave-btn" accessibilityRole="button" accessibilityLabel="Leave group" accessibilityState={{ disabled: leaving }} disabled={leaving} hitSlop={6} onPress={confirmLeave} style={styles.backBtn}>
                <Ionicons name={leaving ? "hourglass-outline" : "exit-outline"} size={20} color={colors.error} />
              </Pressable>
            )}
            {isOwner && (
              <Pressable testID="group-delete-btn" accessibilityRole="button" accessibilityLabel="Delete group" accessibilityState={{ disabled: deleting }} disabled={deleting} hitSlop={6} onPress={confirmDelete} style={styles.backBtn}>
                <Ionicons name={deleting ? "hourglass-outline" : "trash-outline"} size={20} color={colors.error} />
              </Pressable>
            )}
          </>
        )}
      </View>

      {group?.is_member && (
        <Pressable
          testID="group-audio-room"
          accessibilityRole="button"
          accessibilityLabel={room ? "Join live group audio room" : "Start a group audio room"}
          onPress={() => void openRoom()}
          style={[styles.roomBanner, { backgroundColor: room ? colors.brand : colors.card, borderColor: room ? colors.brand : colors.border }]}
        >
          <View style={[styles.roomIcon, { backgroundColor: room ? "rgba(255,255,255,0.2)" : colors.surfaceTertiary }]}>
            <Ionicons name="mic" size={21} color={room ? "#fff" : colors.brand} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.roomEyebrow, { color: room ? "rgba(255,255,255,0.78)" : colors.brand }]}>{room ? "LIVE AUDIO" : "GROUP AUDIO"}</Text>
            <Text style={[styles.roomTitle, { color: room ? "#fff" : colors.onSurface }]}>{room ? room.title : "Start a support circle"}</Text>
            <Text style={[styles.roomMeta, { color: room ? "rgba(255,255,255,0.75)" : colors.muted }]}>{room ? `${room.participant_count} listening · tap to join` : "Talk together privately in Breaksy"}</Text>
          </View>
          <Ionicons name={roomBusy ? "hourglass-outline" : "arrow-forward-circle"} size={26} color={room ? "#fff" : colors.brand} />
        </Pressable>
      )}

      {!group ? (
        <View style={styles.joinState}>
          {groupLoadError ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Retry loading group" onPress={() => void loadGroup().then((ready) => { if (ready) void load(); })}>
              <Text style={[styles.emptyText, { color: colors.error }]}>{groupLoadError} Tap to retry.</Text>
            </Pressable>
          ) : <><ActivityIndicator color={colors.brand} /><Text style={[styles.emptyText, { color: colors.muted }]}>Loading group…</Text></>}
        </View>
      ) : !group.is_member ? (
        <View style={styles.joinState}>
          <View style={[styles.joinIcon, { backgroundColor: colors.surfaceTertiary }]}>
            <Text style={styles.joinEmoji}>{group.emoji || "🤝"}</Text>
          </View>
          <Text style={[styles.joinTitle, { color: colors.onSurface }]}>Private group</Text>
          <Text style={[styles.joinDescription, { color: colors.muted }]}>{group.description || "This group's conversations are private."}</Text>
          <Text style={[styles.joinMembers, { color: colors.brand }]}>{group.member_count || 0} members</Text>
          <View testID="invite-only-group" style={[styles.inviteOnlyNotice, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name="lock-closed" size={18} color={colors.brand} />
            <Text style={[styles.inviteOnlyText, { color: colors.onSurface }]}>Only an owner or admin can add members</Text>
          </View>
        </View>
      ) : (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="translate-with-padding" keyboardVerticalOffset={0}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xl }}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        >
          {!!loadError && <Pressable accessibilityRole="button" accessibilityLabel="Retry loading group messages" onPress={() => void load()} style={[styles.empty, { backgroundColor: colors.surfaceTertiary }]}><Text style={[styles.emptyText, { color: colors.onSurface }]}>{loadError} Tap to retry.</Text></Pressable>}
          {messages.length === 0 && !loadError && (
            <View style={styles.empty}>
              <Ionicons name="people-outline" size={40} color={colors.muted} />
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                {group?.description || "Welcome! Cheer each other on."}
              </Text>
            </View>
          )}
          {messages.map((m) => {
            const mine = m.sender_id === user?.id;
            const parent = m.parent_message_id ? messages.find((candidate) => candidate.id === m.parent_message_id) : null;
            return (
              <View
                key={m.id}
                style={[
                  styles.bubble,
                  mine
                    ? { alignSelf: "flex-end", backgroundColor: colors.brand, borderBottomRightRadius: 6 }
                    : { alignSelf: "flex-start", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: 6 },
                ]}
                testID={`group-message-${mine ? "mine" : "theirs"}`}
              >
                {!mine && <Text style={[styles.senderName, { color: colors.brandSecondary }]}>{m.sender?.display_name || "User"}</Text>}
                {parent && (
                  <View style={[styles.replyQuote, { borderLeftColor: mine ? "rgba(255,255,255,0.75)" : colors.brand, backgroundColor: mine ? "rgba(255,255,255,0.12)" : colors.surfaceTertiary }]}>
                    <Text numberOfLines={2} style={[styles.replyQuoteText, { color: mine ? "#fff" : colors.muted }]}>{parent.sender?.display_name || "User"}: {parent.text}</Text>
                  </View>
                )}
                <Text style={[styles.bubbleText, { color: mine ? "#fff" : colors.onSurface }]}>{m.text}</Text>
                <View style={styles.messageMeta}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Reply to ${m.sender?.display_name || "message"}`} onPress={() => setReplyingTo(m)} hitSlop={8}>
                    <Ionicons name="return-up-back" size={14} color={mine ? "rgba(255,255,255,0.78)" : colors.muted} />
                  </Pressable>
                  <Text style={[styles.time, { color: mine ? "rgba(255,255,255,0.7)" : colors.muted }]}>
                    {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </Text>
                </View>
              </View>
            );
          })}
        </ScrollView>

        {replyingTo && (
          <View style={[styles.replyingBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.replyingLabel, { color: colors.brand }]}>Replying to {replyingTo.sender?.display_name || "message"}</Text>
              <Text numberOfLines={1} style={[styles.replyingText, { color: colors.muted }]}>{replyingTo.text}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Cancel reply" onPress={() => setReplyingTo(null)} hitSlop={8}>
              <Ionicons name="close" size={20} color={colors.muted} />
            </Pressable>
          </View>
        )}
        <View style={[styles.inputRow, { paddingBottom: insets.bottom + spacing.md, backgroundColor: colors.surfaceSecondary }]}>
          <TextInput
                testID="group-chat-input"
                accessibilityLabel="Write a group message"
            style={[styles.input, { backgroundColor: colors.card, color: colors.onSurface, borderColor: colors.border }]}
            placeholder="Message the group…"
            placeholderTextColor={colors.muted}
            value={input}
            onChangeText={setInput}
            multiline
          />
          <Pressable
            testID="group-chat-send-btn"
            accessibilityRole="button"
            accessibilityLabel="Send group message"
            accessibilityState={{ disabled: !input.trim() || sending }}
            style={[styles.sendBtn, { backgroundColor: input.trim() ? colors.brand : colors.surfaceTertiary }]}
            onPress={send}
            disabled={!input.trim() || sending}
          >
            <Ionicons name="arrow-up" size={20} color={input.trim() ? "#fff" : colors.muted} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      )}

      <Modal visible={inviteOpen} transparent animationType="slide" onRequestClose={() => setInviteOpen(false)}>
        <Pressable style={styles.modalOverlay} accessibilityViewIsModal onPress={() => setInviteOpen(false)}>
          <Pressable style={[styles.inviteSheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + spacing.xl }]} onPress={() => {}}>
            <View style={styles.inviteHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.inviteTitle, { color: colors.onSurface }]}>Manage members</Text>
                <Text style={[styles.inviteSubtitle, { color: colors.muted }]}>{isOwner ? "Invite friends, manage admins, or remove members." : "Invite friends or remove members. Only the owner can manage admins."}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close invitations" onPress={() => setInviteOpen(false)} style={styles.backBtn}>
                <Ionicons name="close" size={22} color={colors.muted} />
              </Pressable>
            </View>
            <Text style={[styles.memberSectionLabel, { color: colors.muted }]}>CURRENT MEMBERS</Text>
            <ScrollView style={[styles.currentMembers, { borderColor: colors.border }]} nestedScrollEnabled>
              {(group?.members || []).map((member: any) => {
                const protectedOwner = member.role === "owner";
                const adminProtected = member.role === "admin" && !isOwner;
                return (
                  <View key={member.id} style={[styles.managedMember, { borderBottomColor: colors.border }]}>
                    <View style={[styles.personAvatar, { backgroundColor: colors.surfaceTertiary }]}>
                      <Text style={styles.personAvatarText}>{(member.display_name || member.username || "?").slice(0, 1).toUpperCase()}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.personName, { color: colors.onSurface }]}>{member.display_name}</Text>
                      <Text style={[styles.personUsername, { color: colors.muted }]}>@{member.username} · {member.role}</Text>
                    </View>
                    {isOwner && !protectedOwner && (
                      <Pressable accessibilityRole="button" accessibilityLabel={member.role === "admin" ? `Remove admin role from ${member.display_name}` : `Make ${member.display_name} an admin`} disabled={!!memberBusy} onPress={() => void changeMemberRole(member)} style={[styles.roleAction, { backgroundColor: colors.surfaceTertiary }]}>
                        <Text style={[styles.roleActionText, { color: colors.brand }]}>{member.role === "admin" ? "Demote" : "Make admin"}</Text>
                      </Pressable>
                    )}
                    {!protectedOwner && !adminProtected && member.id !== user?.id && (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${member.display_name} from group`} disabled={!!memberBusy} onPress={() => confirmRemoveMember(member)} style={styles.removeAction}>
                        <Ionicons name="person-remove-outline" size={18} color={colors.error} />
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </ScrollView>
            <Text style={[styles.memberSectionLabel, { color: colors.muted }]}>INVITE A FRIEND</Text>
            <View style={[styles.inviteSearch, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
              <Ionicons name="search" size={18} color={colors.muted} />
              <TextInput
                testID="group-invite-search"
                accessibilityLabel="Search a username to invite"
                autoCapitalize="none"
                autoCorrect={false}
                autoFocus
                value={inviteQuery}
                onChangeText={searchPeople}
                placeholder="Search username or name"
                placeholderTextColor={colors.muted}
                style={[styles.inviteInput, { color: colors.onSurface }]}
              />
            </View>
            <ScrollView style={styles.inviteResults} keyboardShouldPersistTaps="handled">
              {inviteSearching && <Text style={[styles.inviteEmpty, { color: colors.muted }]}>Searching community members…</Text>}
              {!inviteSearching && inviteQuery.trim() && inviteResults.length === 0 && <Text style={[styles.inviteEmpty, { color: colors.muted }]}>No users found for “{inviteQuery.trim()}”</Text>}
              {inviteResults.map((person) => {
                const isMember = group?.members?.some((member: any) => member.id === person.id);
                const canInvite = person.friendship === "friends" && !isMember;
                const pending = person.friendship === "pending_sent" || person.friendship === "pending_received";
                return (
                  <View key={person.id} style={[styles.invitePerson, { borderBottomColor: colors.border }]}>
                    <View style={[styles.personAvatar, { backgroundColor: colors.surfaceTertiary }]}>
                      <Text style={styles.personAvatarText}>{(person.display_name || person.username || "?").slice(0, 1).toUpperCase()}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.personName, { color: colors.onSurface }]}>{person.display_name}</Text>
                      <Text style={[styles.personUsername, { color: colors.muted }]}>@{person.username}</Text>
                    </View>
                    <Pressable
                      testID={`group-invite-${person.username}`}
                      accessibilityRole="button"
                      accessibilityLabel={isMember ? `${person.display_name} is already a member` : pending ? `Friend request pending for ${person.display_name}` : canInvite ? `Add ${person.display_name} to group` : `Send friend request to ${person.display_name}`}
                      disabled={pending || isMember || !!inviteBusy}
                      onPress={() => invitePerson(person)}
                      style={[styles.inviteAction, { backgroundColor: pending ? colors.surfaceTertiary : canInvite ? colors.brand : colors.brandSecondary }]}
                    >
                      <Text style={[styles.inviteActionText, { color: pending || isMember ? colors.muted : "#fff" }]}>{inviteBusy === person.id ? "Adding…" : isMember ? "Member" : pending ? "Pending" : canInvite ? "Add" : "Add friend"}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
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
  roomBanner: { marginHorizontal: spacing.md, marginTop: spacing.md, borderRadius: radius.lg, borderWidth: 1, padding: spacing.md, flexDirection: "row", alignItems: "center", gap: spacing.md, boxShadow: "0 6px 18px rgba(19,35,31,0.12)", elevation: 3 },
  roomIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  roomEyebrow: { fontSize: 10, fontWeight: "900", letterSpacing: 1, fontFamily: fonts.regular },
  roomTitle: { fontSize: 14, fontWeight: "800", marginTop: 1, fontFamily: fonts.regular },
  roomMeta: { fontSize: 11, marginTop: 2, fontFamily: fonts.regular },
  empty: { alignItems: "center", paddingTop: spacing.xxxl, gap: spacing.sm, paddingHorizontal: spacing.xl },
  emptyText: { fontSize: 13, fontFamily: fonts.regular, textAlign: "center", lineHeight: 19 },
  bubble: { maxWidth: "82%", paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.lg, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  senderName: { fontSize: 11, fontWeight: "800", fontFamily: fonts.regular, marginBottom: 2 },
  replyQuote: { borderLeftWidth: 3, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 6, marginBottom: spacing.xs },
  replyQuoteText: { fontSize: 11, lineHeight: 15, fontFamily: fonts.regular },
  bubbleText: { fontSize: 15, lineHeight: 20, fontFamily: fonts.regular },
  messageMeta: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: spacing.sm, marginTop: 5 },
  time: { fontSize: 10, fontFamily: fonts.regular },
  replyingBar: { marginHorizontal: spacing.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderWidth: 1, borderRadius: radius.md, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  replyingLabel: { fontSize: 11, fontWeight: "800", fontFamily: fonts.regular },
  replyingText: { fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(100,116,139,0.18)" },
  input: { flex: 1, minHeight: 46, maxHeight: 110, borderRadius: radius.lg, borderWidth: 1, paddingHorizontal: spacing.lg, paddingVertical: 12, fontSize: 15, fontFamily: fonts.regular },
  sendBtn: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.24)", alignItems: "center", justifyContent: "center", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  joinState: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.xxl, gap: spacing.md },
  joinIcon: { width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center" },
  joinEmoji: { fontSize: 42 },
  joinTitle: { fontSize: 24, fontWeight: "800", fontFamily: fonts.regular, textAlign: "center" },
  joinDescription: { maxWidth: 360, fontSize: 14, lineHeight: 21, fontFamily: fonts.regular, textAlign: "center" },
  joinMembers: { fontSize: 13, fontWeight: "700", fontFamily: fonts.regular },
  joinButton: { minWidth: 180, height: 50, borderRadius: radius.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, borderBottomWidth: 3, borderBottomColor: "rgba(0,0,0,0.14)" },
  joinButtonText: { color: "#fff", fontSize: 15, fontWeight: "800", fontFamily: fonts.regular },
  inviteOnlyNotice: { minHeight: 50, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  inviteOnlyText: { fontSize: 13, fontWeight: "700", fontFamily: fonts.regular },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  inviteSheet: { maxHeight: "78%", borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.xl, gap: spacing.md },
  inviteHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  inviteTitle: { fontSize: 19, fontWeight: "800", fontFamily: fonts.regular },
  inviteSubtitle: { marginTop: 3, fontSize: 12, fontFamily: fonts.regular },
  inviteSearch: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md },
  inviteInput: { flex: 1, minHeight: 46, fontSize: 14, fontFamily: fonts.regular },
  inviteResults: { minHeight: 120 },
  memberSectionLabel: { fontSize: 10, fontWeight: "900", letterSpacing: 1, fontFamily: fonts.regular, marginTop: spacing.xs },
  currentMembers: { maxHeight: 220, borderWidth: 1, borderRadius: radius.md, overflow: "hidden" },
  managedMember: { minHeight: 62, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  roleAction: { minHeight: 32, borderRadius: radius.pill, paddingHorizontal: spacing.sm, alignItems: "center", justifyContent: "center" },
  roleActionText: { fontSize: 10, fontWeight: "800", fontFamily: fonts.regular },
  removeAction: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  inviteEmpty: { paddingVertical: spacing.xl, textAlign: "center", fontSize: 13, fontFamily: fonts.regular },
  invitePerson: { minHeight: 70, flexDirection: "row", alignItems: "center", gap: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  personAvatar: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  personAvatarText: { fontSize: 16, fontWeight: "800", color: "#16846F", fontFamily: fonts.regular },
  personName: { fontSize: 14, fontWeight: "800", fontFamily: fonts.regular },
  personUsername: { marginTop: 2, fontSize: 11, fontFamily: fonts.regular },
  inviteAction: { minWidth: 82, height: 36, paddingHorizontal: spacing.md, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  inviteActionText: { fontSize: 11, fontWeight: "800", fontFamily: fonts.regular },
});
