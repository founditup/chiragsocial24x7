import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiDelete, apiGet, apiPost } from "@/src/api/client";
import { IllustrationStrip } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { supabase } from "@/src/lib/supabase";
import { fonts, radius, spacing } from "@/src/theme";

const TYPE_ICONS: Record<string, { icon: string; color: string }> = {
  friend_request: { icon: "person-add", color: "#38BDF8" },
  friend_accept: { icon: "people", color: "#22C55E" },
  message: { icon: "chatbubble", color: "#38BDF8" },
  milestone: { icon: "trophy", color: "#F97316" },
  challenge: { icon: "flag", color: "#F97316" },
  reaction: { icon: "heart", color: "#EF4444" },
  like: { icon: "heart", color: "#EF4444" },
  comment: { icon: "chatbox", color: "#22C55E" },
  group: { icon: "people-circle", color: "#38BDF8" },
};

type Notification = {
  id: string;
  type: string;
  text: string;
  ref_id: string | null;
  target_type?: string | null;
  target_id?: string | null;
  actor_id: string | null;
  read: boolean;
  created_at: string;
};

type Post = { id: string; body: string; author_id: string; media_path: string | null; image_url?: string | null; author?: { display_name?: string } };
type Comment = { id: string; text: string; author?: { display_name?: string } | null; created_at: string };

function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export default function Notifications() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [selected, setSelected] = useState<Notification | null>(null);
  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const selectedComment = selected?.target_type === "comment"
    ? comments.find((comment) => comment.id === selected.target_id)
    : null;
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const data = await apiGet("/notifications");
      const notifications: Notification[] = Array.isArray(data.items) ? data.items : [];
      setItems(notifications);
      setUnread(Number(data.unread) || 0);
    } catch (cause: any) {
      setError(cause?.message || "Unable to load notifications.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const refresh = async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  };

  const markRead = async (item: Notification) => {
    if (item.read || !user?.id) return;
    const { error: updateError } = await supabase.from("qb_notifications")
      .update({ read_at: new Date().toISOString() }).eq("id", item.id).eq("user_id", user.id).is("read_at", null);
    if (updateError) throw updateError;
    setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, read: true } : entry));
    setUnread((current) => Math.max(0, current - 1));
  };

  const markAllRead = async () => {
    try {
      await apiPost("/notifications/read");
      setItems((current) => current.map((item) => ({ ...item, read: true })));
      setUnread(0);
    } catch (cause: any) {
      setError(cause?.message || "Unable to mark notifications as read.");
    }
  };

  const openPost = async (item: Notification) => {
    setSelected(item);
    setPost(null);
    setComments([]);
    setDetailError("");
    setDetailLoading(true);
    try {
      const { data, error: postError } = await supabase.from("qb_posts")
        .select("id,body,author_id,media_path").eq("id", item.ref_id!).maybeSingle();
      if (postError) throw postError;
      if (!data) throw new Error("This post is no longer available.");
      const [commentResponse, authorResponse] = await Promise.all([
        apiGet(`/feed/${data.id}/comments`), apiGet(`/users/${data.author_id}`),
      ]);
      let imageUrl: string | null = null;
      if (data.media_path) {
        const signed = await supabase.storage.from("qb-community").createSignedUrl(data.media_path, 3600);
        imageUrl = signed.data?.signedUrl ?? null;
      }
      setPost({ ...data, image_url: imageUrl, author: authorResponse });
      setComments(commentResponse.items ?? []);
    } catch (cause: any) {
      setDetailError(cause?.message || "Unable to open this post.");
    } finally {
      setDetailLoading(false);
    }
  };

  const open = async (item: Notification) => {
    if (opening) return;
    setOpening(item.id);
    setError("");
    setDetailError("");
    try {
      await markRead(item);
      if ((item.type === "like" || item.type === "reaction" || item.type === "comment") && item.ref_id) {
        await openPost(item);
      } else if (item.type === "friend_request" && item.ref_id) {
        setSelected(item);
      } else if (item.type === "group" && item.ref_id) {
        router.push({ pathname: "/group/[id]", params: { id: item.ref_id } });
      } else if (item.type === "message" && item.actor_id) {
        router.push({ pathname: "/chat/[id]", params: { id: item.actor_id } });
      } else if (item.type === "friend_accept" && item.actor_id) {
        router.push({ pathname: "/chat/[id]", params: { id: item.actor_id } });
      } else if (item.type === "milestone") {
        router.push("/(tabs)/journey");
      } else {
        setSelected(item);
      }
    } catch (cause: any) {
      setError(cause?.message || "Unable to open notification.");
    } finally {
      setOpening(null);
    }
  };

  const respondToRequest = async (accept: boolean) => {
    if (!selected?.ref_id || opening) return;
    setOpening(selected.id);
    try {
      await apiPost("/friends/respond", { request_id: selected.ref_id, accept });
      setSelected(null);
    } catch (cause: any) {
      setDetailError(cause?.message || "Unable to respond to this request.");
    } finally {
      setOpening(null);
    }
  };

  const clearAll = async () => {
    if (!items.length || clearing) return;
    setClearing(true);
    setError("");
    try {
      await apiDelete("/notifications");
      setItems([]);
      setUnread(0);
    } catch (cause: any) {
      setError(cause?.message || "Unable to clear notifications.");
    } finally {
      setClearing(false);
    }
  };

  useEffect(() => {
    void load(false);
  }, [load]);

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`notification-list:${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "qb_notifications", filter: `user_id=eq.${user.id}` },
        () => { void load(true); },
      )
      .subscribe();
    const fallback = setInterval(() => { void load(true); }, 15000);
    return () => {
      clearInterval(fallback);
      void supabase.removeChannel(channel);
    };
  }, [load, user?.id]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} testID="notifications-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.md, borderBottomColor: colors.border, backgroundColor: colors.surfaceSecondary }]}>
        <Pressable testID="notifications-back-btn" onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
        </Pressable>
        <View style={styles.heading}><Text style={[styles.title, { color: colors.onSurface }]}>Notifications</Text>{unread > 0 && <Text style={[styles.count, { color: colors.brand }]}>{unread} unread</Text>}</View>
        <Pressable onPress={() => void markAllRead()} disabled={unread === 0} accessibilityRole="button" accessibilityLabel="Mark all notifications read" style={styles.markBtn}>
          <Ionicons name="checkmark-done" size={20} color={unread ? colors.brand : colors.muted} />
        </Pressable>
        <Pressable
          testID="notifications-clear-btn"
          onPress={clearAll}
          disabled={!items.length || clearing}
          style={styles.clearBtn}
          accessibilityRole="button"
          accessibilityLabel="Clear all notifications"
          accessibilityState={{ disabled: !items.length || clearing, busy: clearing }}
        >
          {clearing ? <ActivityIndicator size="small" color={colors.brand} /> : <Text style={[styles.clearText, { color: items.length ? colors.brand : colors.muted }]}>Clear</Text>}
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120, gap: spacing.sm }} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.brand} />}>
        <IllustrationStrip variant="community" height={96} style={{ marginBottom: spacing.sm }} />
        {loading && <ActivityIndicator testID="notifications-loading" color={colors.brand} style={styles.loader} />}
        {!!error && (
          <View style={[styles.errorBox, { backgroundColor: `${colors.error}12` }]} testID="notifications-error">
            <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
            <Pressable onPress={() => void load()} accessibilityRole="button"><Text style={[styles.retryText, { color: colors.brand }]}>Try again</Text></Pressable>
          </View>
        )}
        {!loading && !error && items.length === 0 && (
          <View style={styles.empty} testID="notifications-empty">
            <Ionicons name="notifications-outline" size={44} color={colors.muted} />
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              Nothing here yet. Friend requests, cheers, and milestone celebrations will show up here.
            </Text>
          </View>
        )}
        {items.map((n) => {
          const meta = TYPE_ICONS[n.type] || { icon: "notifications", color: colors.brand };
          return (
            <Pressable
              key={n.id}
              onPress={() => void open(n)}
              disabled={opening !== null}
              accessibilityRole="button"
              accessibilityLabel={`${n.read ? "Read" : "Unread"}: ${n.text}`}
              style={[styles.row, { backgroundColor: colors.card, borderColor: n.read ? colors.border : colors.brand }]}
              testID={`notification-${n.type}`}
            >
              <View style={[styles.iconWrap, { backgroundColor: `${meta.color}20` }]}>
                <Ionicons name={meta.icon as any} size={18} color={meta.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.text, { color: colors.onSurface }]}>{n.text}</Text>
                <Text style={[styles.time, { color: colors.muted }]}>{timeAgo(n.created_at)}</Text>
              </View>
              {opening === n.id ? <ActivityIndicator size="small" color={colors.brand} /> : !n.read ? <View style={[styles.dot, { backgroundColor: colors.brand }]} /> : <Ionicons name="chevron-forward" size={16} color={colors.muted} />}
            </Pressable>
          );
        })}
      </ScrollView>
      <Modal visible={selected !== null} animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary, paddingTop: insets.top + spacing.md }}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Pressable onPress={() => setSelected(null)} accessibilityRole="button" accessibilityLabel="Close notification" style={styles.backBtn}><Ionicons name="close" size={24} color={colors.onSurface} /></Pressable>
            <Text style={[styles.title, { color: colors.onSurface }]}>{selected?.type === "comment" ? "Comment" : selected?.type === "friend_request" ? "Friend request" : "Notification"}</Text>
            <View style={styles.backBtn} />
          </View>
          <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
            {detailLoading && <ActivityIndicator color={colors.brand} />}
            {!!detailError && <Text style={{ color: colors.error }}>{detailError}</Text>}
            {selected?.type === "friend_request" ? <>
              <Text style={[styles.text, { color: colors.onSurface }]}>{selected.text}</Text>
              <View style={{ flexDirection: "row", gap: spacing.md }}>
                <Pressable onPress={() => void respondToRequest(true)} disabled={opening !== null} style={[styles.action, { backgroundColor: colors.brand }]} accessibilityRole="button"><Text style={{ color: "white" }}>Accept</Text></Pressable>
                <Pressable onPress={() => void respondToRequest(false)} disabled={opening !== null} style={[styles.action, { backgroundColor: colors.surfaceTertiary }]} accessibilityRole="button"><Text style={{ color: colors.onSurface }}>Decline</Text></Pressable>
              </View>
            </> : post ? <>
              <Text style={[styles.title, { color: colors.onSurface }]}>{post.author?.display_name || "Community post"}</Text>
              <Text style={[styles.text, { color: colors.onSurface }]}>{post.body}</Text>
              {!!post.image_url && <Image source={{ uri: post.image_url }} style={styles.postImage} resizeMode="contain" />}
              <Text style={[styles.title, { color: colors.onSurface }]}>Comments</Text>
              {selectedComment && <View style={[styles.comment, { borderColor: colors.brand, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md }]}><Text style={{ color: colors.brand, fontWeight: "700" }}>Comment from this notification</Text><Text style={[styles.text, { color: colors.onSurface }]}>{selectedComment.author?.display_name || "Member"}</Text><Text style={[styles.text, { color: colors.onSurface }]}>{selectedComment.text}</Text></View>}
              {comments.filter((comment) => comment.id !== selectedComment?.id).map((comment) => <View key={comment.id} style={[styles.comment, { borderBottomColor: colors.border }]}><Text style={[styles.text, { color: colors.onSurface }]}>{comment.author?.display_name || "Member"}</Text><Text style={[styles.text, { color: colors.onSurface }]}>{comment.text}</Text></View>)}
              {comments.length === 0 && <Text style={{ color: colors.muted }}>No comments yet.</Text>}
            </> : !detailLoading && !detailError && <Text style={[styles.text, { color: colors.onSurface }]}>{selected?.text}</Text>}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  backBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  clearBtn: { minWidth: 44, height: 44, alignItems: "flex-end", justifyContent: "center" },
  clearText: { fontSize: 13, fontWeight: "800", fontFamily: fonts.regular },
  title: { fontSize: 18, fontWeight: "800", fontFamily: fonts.regular },
  heading: { flex: 1, alignItems: "center" },
  count: { fontSize: 11, fontFamily: fonts.regular },
  markBtn: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  action: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.md },
  comment: { paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
  postImage: { width: "100%", aspectRatio: 1, borderRadius: radius.md },
  empty: { alignItems: "center", paddingTop: spacing.xxxl, gap: spacing.md },
  emptyText: { fontSize: 13, textAlign: "center", lineHeight: 19, fontFamily: fonts.regular, paddingHorizontal: spacing.xl },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.md, borderWidth: 1, padding: spacing.md, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  iconWrap: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  text: { fontSize: 13, fontWeight: "600", lineHeight: 18, fontFamily: fonts.regular },
  time: { fontSize: 11, fontFamily: fonts.regular, marginTop: 2 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  loader: { paddingVertical: spacing.xxxl },
  errorBox: { borderRadius: radius.md, padding: spacing.lg, alignItems: "center", gap: spacing.sm },
  errorText: { fontSize: 13, lineHeight: 19, textAlign: "center", fontFamily: fonts.regular },
  retryText: { fontSize: 13, fontWeight: "800", fontFamily: fonts.regular },
});
