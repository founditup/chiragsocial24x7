import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiDelete, apiGet, apiPost } from "@/src/api/client";
import ChallengesSection from "@/src/components/social/ChallengesSection";
import GroupsSection from "@/src/components/social/GroupsSection";
import { useToast } from "@/src/components/Toast";
import { EditorialHero } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { prepareCommunityImage } from "@/src/features/media/imagePreparation";
import { fonts, radius, spacing } from "@/src/theme";
import { supabase } from "@/src/lib/supabase";
import { parseGroupInvite } from "@/src/lib/group-invites";
import { parseCallInvite } from "@/src/lib/calls";

type Segment = "feed" | "friends" | "chats" | "groups" | "challenges";
type Visibility = "public" | "friends" | "private";

const AUDIENCES: { key: Visibility; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "public", label: "Public", icon: "globe-outline" },
  { key: "friends", label: "Friends", icon: "people-outline" },
  { key: "private", label: "Only me", icon: "lock-closed-outline" },
];

const SEGMENTS: { key: Segment; label: string }[] = [
  { key: "feed", label: "Feed" },
  { key: "friends", label: "Friends" },
  { key: "chats", label: "Chats" },
  { key: "groups", label: "Groups" },
  { key: "challenges", label: "Challenges" },
];

function Avatar({ user, size = 44 }: { user: any; size?: number }) {
  const { colors } = useTheme();
  if (user?.avatar) return <Image source={{ uri: user.avatar }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name="person" size={size * 0.48} color={colors.brand} />
    </View>
  );
}

export default function Social() {
  const { colors } = useTheme();
  const toast = useToast();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [segment, setSegment] = useState<Segment>("feed");
  const [refreshing, setRefreshing] = useState(false);

  // Feed
  const [posts, setPosts] = useState<any[]>([]);
  const [postText, setPostText] = useState("");
  const [postImage, setPostImage] = useState<string | null>(null);
  const [postVisibility, setPostVisibility] = useState<Visibility>("public");
  const [posting, setPosting] = useState(false);
  const [deletingPost, setDeletingPost] = useState<string | null>(null);
  const [expandedPost, setExpandedPost] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, any[]>>({});
  const [commentText, setCommentText] = useState("");
  const [sendingComment, setSendingComment] = useState<string | null>(null);
  const [deletingComment, setDeletingComment] = useState<string | null>(null);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState("");

  // Friends
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [requests, setRequests] = useState<any[]>([]);
  const [friends, setFriends] = useState<any[]>([]);
  const [suggested, setSuggested] = useState<any[]>([]);

  // Chats
  const [chats, setChats] = useState<any[]>([]);
  const feedRequest = useRef<Promise<void> | null>(null);
  const friendsRequest = useRef<Promise<void> | null>(null);
  const chatsRequest = useRef<Promise<void> | null>(null);
  const feedMutationVersion = useRef(0);
  const friendsMutationVersion = useRef(0);

  const confirmAction = useCallback((title: string, message: string, destructiveLabel: string) => {
    if (Platform.OS === "web") {
      return Promise.resolve(globalThis.confirm?.(`${title}\n\n${message}`) ?? false);
    }
    return new Promise<boolean>((resolve) => {
      Alert.alert(title, message, [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: destructiveLabel, style: "destructive", onPress: () => resolve(true) },
      ], { cancelable: true, onDismiss: () => resolve(false) });
    });
  }, []);

  const loadFeed = useCallback(() => {
    if (feedRequest.current) return feedRequest.current;
    const version = feedMutationVersion.current;
    setFeedError("");
    const request = apiGet("/feed")
      .then((response) => {
        if (!Array.isArray(response.items)) throw new Error("Community feed returned an invalid response. Please try again.");
        if (version === feedMutationVersion.current) setPosts(response.items);
      })
      .catch((error) => {
        setFeedError(error instanceof Error ? error.message : "Community posts could not be loaded.");
      })
      .finally(() => {
        setFeedLoading(false);
        feedRequest.current = null;
        if (version !== feedMutationVersion.current) void loadFeed();
      });
    feedRequest.current = request;
    return request;
  }, []);

  const loadFriends = useCallback(() => {
    if (friendsRequest.current) return friendsRequest.current;
    const version = friendsMutationVersion.current;
    const request = Promise.allSettled([
      apiGet("/friends/requests").then((response) => { if (!Array.isArray(response.items)) throw new Error("Invalid friend requests response"); if (version === friendsMutationVersion.current) setRequests(response.items); }),
      apiGet("/friends").then((response) => { if (!Array.isArray(response.items)) throw new Error("Invalid friends response"); if (version === friendsMutationVersion.current) setFriends(response.items); }),
      apiGet("/users/suggested").then((response) => { if (!Array.isArray(response.items)) throw new Error("Invalid suggestions response"); if (version === friendsMutationVersion.current) setSuggested(response.items); }),
    ]).then((results) => {
      if (results.every((result) => result.status === "rejected")) {
        const rejected = results[0];
        toast.show(rejected.status === "rejected" && rejected.reason instanceof Error ? rejected.reason.message : "Friends could not be refreshed", "error");
      }
    }).finally(() => { friendsRequest.current = null; if (version !== friendsMutationVersion.current) void loadFriends(); });
    friendsRequest.current = request;
    return request;
  }, [toast]);

  const loadChats = useCallback(() => {
    if (chatsRequest.current) return chatsRequest.current;
    const request = apiGet("/chats")
      .then((response) => setChats(response.items ?? []))
      .catch((error) => toast.show(error instanceof Error ? error.message : "Chats could not be refreshed", "error"))
      .finally(() => { chatsRequest.current = null; });
    chatsRequest.current = request;
    return request;
  }, [toast]);

  useFocusEffect(useCallback(() => {
    if (segment === "feed") {
      void loadFeed();
      void loadFriends();
      void apiGet("/privacy").then((settings) => {
        if (["public", "friends", "private"].includes(settings.post_visibility)) {
          setPostVisibility(settings.post_visibility);
        }
      }).catch(() => undefined);
    } else if (segment === "friends") {
      void loadFriends();
    } else if (segment === "chats") {
      void loadChats();
    }
  }, [loadChats, loadFeed, loadFriends, segment]));

  const realtimeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchVersion = useRef(0);
  useEffect(() => {
    const refreshFeed = () => {
      if (realtimeTimer.current) clearTimeout(realtimeTimer.current);
      realtimeTimer.current = setTimeout(() => { void loadFeed(); }, 350);
    };
    const channel = supabase.channel(`community:${user?.id || "guest"}`);
    for (const table of ["qb_posts", "qb_post_likes", "qb_post_comments"]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, refreshFeed);
    }
    for (const table of ["qb_friend_requests", "qb_friendships"]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        void loadFriends();
        void loadChats();
      });
    }
    channel.subscribe();
    return () => {
      if (realtimeTimer.current) clearTimeout(realtimeTimer.current);
      if (searchTimer.current) clearTimeout(searchTimer.current);
      void supabase.removeChannel(channel);
    };
  }, [loadChats, loadFeed, loadFriends, user?.id]);

  const onRefresh = async () => {
    setRefreshing(true);
    if (segment === "feed") await Promise.all([loadFeed(), loadFriends()]);
    else if (segment === "friends") await loadFriends();
    else if (segment === "chats") await loadChats();
    setRefreshing(false);
  };

  const runSearch = async (q: string, version: number) => {
    try {
      const response = await apiGet(`/users/search?q=${encodeURIComponent(q.trim())}`);
      if (searchVersion.current === version) setResults(response.items ?? []);
    } catch (error) {
      if (searchVersion.current === version) toast.show(error instanceof Error ? error.message : "Search is unavailable", "error");
    } finally {
      if (searchVersion.current === version) setSearching(false);
    }
  };

  const search = (value: string) => {
    setQuery(value);
    const q = value.trim();
    const version = ++searchVersion.current;
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (!q) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    searchTimer.current = setTimeout(() => void runSearch(q, version), 300);
  };

  const submitSearch = () => {
    const q = query.trim();
    if (!q) return;
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const version = ++searchVersion.current;
    setSearching(true);
    void runSearch(q, version);
  };

  const chatPreview = (message: any) => {
    if (!message) return "Say hi 👋";
    if (message.type === "voice") return "🎤 Voice message";
    if (message.type === "image") return "📷 Photo";
    const groupInvite = parseGroupInvite(message.text);
    if (groupInvite) return `${groupInvite.emoji} Invitation to ${groupInvite.name}`;
    const callInvite = parseCallInvite(message.text);
    if (callInvite) return callInvite.mode === "video" ? "Video call invitation" : "Audio call invitation";
    return message.text;
  };

  const sendRequest = async (userId: string) => {
    try {
      await apiPost("/friends/request", { user_id: userId });
      friendsMutationVersion.current += 1;
      toast.show("Friend request sent! 🎉", "success");
      setResults((r) => r.map((u) => (u.id === userId ? { ...u, friendship: "pending_sent" } : u)));
      setSuggested((r) => r.map((u) => (u.id === userId ? { ...u, friendship: "pending_sent" } : u)));
      void loadFriends();
    } catch (e: any) {
      toast.show(e.message, "error");
    }
  };

  const respond = async (requestId: string, accept: boolean) => {
    const friendRequest = requests.find((item) => item.request_id === requestId);
    if (!friendRequest) return;
    try {
      await apiPost("/friends/respond", { request_id: requestId, accept });
      friendsMutationVersion.current += 1;
      setRequests((current) => current.filter((item) => item.request_id !== requestId));
      if (accept) setFriends((current) => [{ ...friendRequest, friendship: "friends" }, ...current.filter((item) => item.id !== friendRequest.id)]);
      toast.show(accept ? "You're now friends! 💚" : "Request declined", accept ? "success" : "info");
      void loadFriends();
    } catch (e: any) {
      toast.show(e.message, "error");
    }
  };

  const removeFriend = async (friend: any) => {
    const confirmed = await confirmAction("Remove friend?", `${friend.display_name} will be removed from your support circle.`, "Remove");
    if (!confirmed) return;
    try {
      await apiDelete(`/friends/${friend.id}`);
      friendsMutationVersion.current += 1;
      setFriends((current) => current.filter((item) => item.id !== friend.id));
      setSuggested((current) => [{ ...friend, friendship: "none" }, ...current.filter((item) => item.id !== friend.id)]);
      toast.show(`${friend.display_name} was removed`, "info");
      void loadFriends();
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "Friend could not be removed", "error");
    }
  };

  const choosePostImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [4, 3], quality: 0.8 });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    try {
      setPostImage(await prepareCommunityImage(asset));
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "The selected photo could not be prepared", "error");
    }
  };

  const createPost = async () => {
    if ((!postText.trim() && !postImage) || posting) return;
    setPosting(true);
    try {
      const created = await apiPost("/feed", { text: postText.trim(), image: postImage || undefined, visibility: postVisibility });
      feedMutationVersion.current += 1;
      const optimisticPost = {
        ...created,
        text: postText.trim(),
        image_url: created?.image_url || postImage,
        author: user,
        like_count: created?.like_count || 0,
        liked_by_me: false,
        comment_count: 0,
        is_mine: true,
      };
      setPostText("");
      setPostImage(null);
      toast.show("Posted! +5 XP 🎉", "success");
      setPosts((current) => [optimisticPost, ...current.filter((post) => post.id !== optimisticPost.id)]);
      void loadFeed();
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setPosting(false);
    }
  };

  const changePostVisibility = (visibility: Visibility) => {
    setPostVisibility(visibility);
  };

  const deletePost = async (postId: string) => {
    const confirmed = await confirmAction("Delete this post?", "This removes the post and its comments for everyone.", "Delete");
    if (!confirmed) return;
    setDeletingPost(postId);
    try {
      await apiDelete(`/feed/${postId}`);
      feedMutationVersion.current += 1;
      setPosts((current) => current.filter((post) => post.id !== postId));
      setExpandedPost((current) => current === postId ? null : current);
      toast.show("Post deleted", "info");
      void loadFeed();
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setDeletingPost(null);
    }
  };

  const toggleLike = async (postId: string) => {
    try {
      const res = await apiPost(`/feed/${postId}/like`);
      setPosts((p) => p.map((post) => (post.id === postId ? { ...post, liked_by_me: res.liked, like_count: res.like_count } : post)));
    } catch {
      // silent
    }
  };

  const openComments = async (postId: string) => {
    if (expandedPost === postId) return setExpandedPost(null);
    setExpandedPost(postId);
    try {
      const res = await apiGet(`/feed/${postId}/comments`);
      setComments((c) => ({ ...c, [postId]: res.items }));
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "Comments could not be loaded", "error");
    }
  };

  const addComment = async (postId: string) => {
    const text = commentText.trim();
    if (!text || sendingComment) return;
    setSendingComment(postId);
    try {
      const c = await apiPost(`/feed/${postId}/comments`, { text });
      setComments((prev) => ({ ...prev, [postId]: [...(prev[postId] || []), c] }));
      setPosts((p) => p.map((post) => (post.id === postId ? { ...post, comment_count: (post.comment_count || 0) + 1 } : post)));
      setCommentText("");
      toast.show("Comment posted", "success");
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "Comment could not be posted", "error");
    } finally {
      setSendingComment(null);
    }
  };

  const deleteComment = async (postId: string, commentId: string, ownsComment: boolean) => {
    const confirmed = await confirmAction(
      "Delete this comment?",
      ownsComment ? "This removes your comment from the post." : "This removes the comment from your post for everyone.",
      "Delete",
    );
    if (!confirmed) return;
    setDeletingComment(commentId);
    try {
      await apiDelete(`/feed/${postId}/comments/${commentId}`);
      setComments((current) => ({
        ...current,
        [postId]: (current[postId] || []).filter((comment) => comment.id !== commentId),
      }));
      setPosts((current) => current.map((post) => post.id === postId
        ? { ...post, comment_count: Math.max(0, (post.comment_count || 0) - 1) }
        : post));
      toast.show("Comment deleted", "info");
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "Comment could not be deleted", "error");
    } finally {
      setDeletingComment(null);
    }
  };

  const card = { backgroundColor: colors.card, borderColor: colors.border };

  const friendRow = (u: any, action: React.ReactNode, key?: string) => (
      <View key={key || u.id} style={[styles.userRow, card]}>
      <Avatar user={u} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.userName, { color: colors.onSurface }]}>{u.display_name}</Text>
        <Text style={[styles.userMeta, { color: colors.muted }]}>@{u.username} · 🔥 {u.streak_days ?? "—"}d · Lv {u.level}</Text>
      </View>
      {action}
    </View>
  );

  const addBtn = (u: any) =>
    u.friendship === "friends" ? (
      <Ionicons name="checkmark-circle" size={26} color={colors.brand} />
    ) : u.friendship === "pending_sent" ? (
      <Text style={[styles.pendingText, { color: colors.muted }]}>Pending</Text>
    ) : u.friendship === "pending_received" ? (
      <Text style={[styles.pendingText, { color: colors.muted }]}>Awaiting your reply</Text>
    ) : (
      <Pressable
        testID={`add-friend-${u.username}`}
        accessibilityRole="button"
        accessibilityLabel={`Add ${u.display_name} as a friend`}
        style={[styles.smallBtn, { backgroundColor: colors.brand }]}
        onPress={() => sendRequest(u.id)}
      >
        <Text style={styles.smallBtnText}>Add</Text>
      </Pressable>
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} testID="social-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.md, backgroundColor: colors.surfaceSecondary }]}>
        <Text style={[styles.title, { color: colors.onSurface }]}>Community</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ height: 56, flexGrow: 0 }}
          contentContainerStyle={{ gap: spacing.sm, alignItems: "center" }}
        >
          {SEGMENTS.map((s) => (
            <Pressable
              key={s.key}
              testID={`segment-${s.key}`}
              accessibilityRole="tab"
              accessibilityLabel={`${s.label} community section`}
              accessibilityState={{ selected: segment === s.key }}
              style={[styles.segChip, { backgroundColor: segment === s.key ? colors.brand : colors.card, borderColor: segment === s.key ? colors.brand : colors.border }]}
              onPress={() => setSegment(s.key)}
            >
              <Text style={[styles.segChipText, { color: segment === s.key ? "#fff" : colors.onSurface }]}>{s.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
        showsVerticalScrollIndicator={false}
      >
        <EditorialHero
          variant="community"
          icon="people"
          kicker="Your support circle"
          title="Recovery is lighter when it is shared."
          body={`${friends.length} friends · ${requests.length} requests · ${posts.length} community updates`}
          height={200}
        />
        {segment === "feed" && (
          <>
            <View style={[styles.composer, card]}>
              <View style={styles.composerMain}>
                <TextInput
                  testID="feed-composer-input"
                  accessibilityLabel="Write a community post"
                  style={[styles.composerInput, { color: colors.onSurface }]}
                  placeholder="Share a win, story, or photo…"
                  placeholderTextColor={colors.muted}
                  value={postText}
                  onChangeText={setPostText}
                  multiline
                  maxLength={2000}
                />
                {postImage && (
                  <View style={styles.composerPreview}>
                    <Image source={{ uri: postImage }} style={styles.composerPreviewImage} contentFit="cover" />
                    <Pressable accessibilityLabel="Remove selected photo" onPress={() => setPostImage(null)} style={styles.removeImage}><Ionicons name="close" size={18} color="#fff" /></Pressable>
                  </View>
                )}
                <View style={styles.composerActions}>
                  <Pressable testID="feed-photo-btn" accessibilityRole="button" accessibilityLabel="Add a photo" onPress={choosePostImage} style={[styles.photoButton, { backgroundColor: colors.surfaceTertiary }]}>
                    <Ionicons name="image-outline" size={20} color={colors.brand} />
                    <Text style={[styles.photoButtonText, { color: colors.brand }]}>Photo</Text>
                  </Pressable>
                  <Pressable
                    testID="feed-post-btn"
                    accessibilityRole="button"
                    accessibilityLabel="Publish community post"
                    accessibilityState={{ disabled: (!postText.trim() && !postImage) || posting }}
                    style={[styles.smallBtn, { backgroundColor: postText.trim() || postImage ? colors.brand : colors.surfaceTertiary }]}
                    onPress={createPost}
                    disabled={(!postText.trim() && !postImage) || posting}
                  >
                    <Text style={[styles.smallBtnText, !postText.trim() && !postImage && { color: colors.muted }]}>{posting ? "Posting…" : "Post"}</Text>
                  </Pressable>
                </View>
                <View style={styles.audiencePicker} accessibilityRole="radiogroup">
                  <Text style={[styles.audienceTitle, { color: colors.muted }]}>Audience</Text>
                  {AUDIENCES.map((audience) => {
                    const selected = postVisibility === audience.key;
                    return (
                      <Pressable
                        key={audience.key}
                        testID={`composer-visibility-${audience.key}`}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        style={[styles.audienceChip, { backgroundColor: selected ? colors.surfaceTertiary : "transparent" }]}
                        onPress={() => changePostVisibility(audience.key)}
                      >
                        <Ionicons name={audience.icon} size={14} color={selected ? colors.brand : colors.muted} />
                        <Text style={[styles.audienceChipText, { color: selected ? colors.brand : colors.muted }]}>{audience.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
            {feedLoading && posts.length === 0 && (
              <View style={styles.empty} testID="feed-loading-state" accessibilityLiveRegion="polite">
                <ActivityIndicator size="large" color={colors.brand} />
                <Text style={[styles.emptyText, { color: colors.muted }]}>Loading community posts…</Text>
              </View>
            )}
            {!!feedError && posts.length === 0 && !feedLoading && (
              <View style={styles.empty} testID="feed-error-state" accessibilityRole="alert">
                <Ionicons name="cloud-offline-outline" size={38} color={colors.error} />
                <Text style={[styles.emptyText, { color: colors.muted }]}>{feedError}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Retry loading community posts" onPress={() => { setFeedLoading(true); void loadFeed(); }} style={[styles.smallBtn, { backgroundColor: colors.brand }]}>
                  <Text style={styles.smallBtnText}>Try again</Text>
                </Pressable>
              </View>
            )}
            {!feedLoading && !feedError && posts.length === 0 && (
              <View style={styles.empty} testID="feed-empty-state">
                <Ionicons name="chatbubbles-outline" size={44} color={colors.muted} />
                <Text style={[styles.emptyText, { color: colors.muted }]}>No posts yet. Share your first win or add friends to build your support squad!</Text>
              </View>
            )}
            {posts.map((post) => (
              <View key={post.id} style={[styles.postCard, card]} testID={`feed-post-${post.id}`}>
                <View style={styles.postHeader}>
                  <Avatar user={post.author} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.userName, { color: colors.onSurface }]}>{post.author.display_name}</Text>
                    <Text style={[styles.userMeta, { color: colors.muted }]}>@{post.author.username} · 🔥 {post.author.streak_days ?? "—"}d</Text>
                  </View>
                  <View style={styles.postMetaActions}>
                    <Ionicons
                      name={post.visibility === "public" ? "globe-outline" : post.visibility === "private" ? "lock-closed-outline" : "people-outline"}
                      size={16}
                      color={colors.muted}
                      accessibilityLabel={`${post.visibility || "friends"} post`}
                    />
                    {(post.is_mine || (post.author?.id === user?.id && !post.is_progress_selfie)) && (
                      <Pressable
                        testID={`delete-post-${post.id}`}
                        accessibilityRole="button"
                        accessibilityLabel="Delete your post"
                        hitSlop={10}
                        disabled={deletingPost === post.id}
                        onPress={() => deletePost(post.id)}
                        style={styles.deleteButton}
                      >
                        <Ionicons name="trash-outline" size={18} color={colors.error} />
                      </Pressable>
                    )}
                  </View>
                </View>
                {post.image_url && <Image source={typeof post.image_url === "string" ? { uri: post.image_url } : post.image_url} style={styles.postImage} contentFit="cover" transition={180} />}
                {!!post.text && <Text style={[styles.postText, { color: colors.onSurface }]}>{post.text}</Text>}
                <View style={styles.postActions}>
                  <Pressable
                    testID={`like-btn-${post.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${post.liked_by_me ? "Unlike" : "Like"} post by ${post.author.display_name}`}
                    accessibilityState={{ selected: post.liked_by_me }}
                    hitSlop={8}
                    style={styles.actionItem}
                    onPress={() => toggleLike(post.id)}
                  >
                    <Ionicons name={post.liked_by_me ? "heart" : "heart-outline"} size={20} color={post.liked_by_me ? colors.error : colors.muted} />
                    <Text style={[styles.actionCount, { color: colors.muted }]}>{post.like_count}</Text>
                  </Pressable>
                  <Pressable
                    testID={`comment-btn-${post.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${expandedPost === post.id ? "Hide" : "Show"} comments for post by ${post.author.display_name}`}
                    accessibilityState={{ expanded: expandedPost === post.id }}
                    hitSlop={8}
                    style={styles.actionItem}
                    onPress={() => openComments(post.id)}
                  >
                    <Ionicons name="chatbubble-outline" size={18} color={colors.muted} />
                    <Text style={[styles.actionCount, { color: colors.muted }]}>{post.comment_count}</Text>
                  </Pressable>
                </View>
                {expandedPost === post.id && (
                  <View style={[styles.commentsWrap, { borderTopColor: colors.border }]}>
                    {(comments[post.id] || []).map((c) => (
                      <View key={c.id} style={styles.commentRow}>
                        <View style={styles.commentCopy}>
                          <Text style={[styles.commentAuthor, { color: colors.onSurface }]}>{c.author?.display_name || "User"}</Text>
                          <Text style={[styles.commentText, { color: colors.onSurfaceSecondary }]}>{c.text}</Text>
                        </View>
                        {(c.user_id === user?.id || post.is_mine || post.author?.id === user?.id) && (
                          <Pressable
                            testID={`delete-comment-${c.id}`}
                            accessibilityRole="button"
                            accessibilityLabel={c.user_id === user?.id ? "Delete your comment" : "Delete comment from your post"}
                            hitSlop={10}
                            disabled={deletingComment === c.id}
                            onPress={() => void deleteComment(post.id, c.id, c.user_id === user?.id)}
                            style={styles.commentDelete}
                          >
                            {deletingComment === c.id
                              ? <ActivityIndicator size="small" color={colors.error} />
                              : <Ionicons name="trash-outline" size={16} color={colors.error} />}
                          </Pressable>
                        )}
                      </View>
                    ))}
                    <View style={styles.commentInputRow}>
                      <TextInput
                        testID={`comment-input-${post.id}`}
                        accessibilityLabel="Write an encouraging comment"
                        style={[styles.commentInput, { backgroundColor: colors.surfaceSecondary, color: colors.onSurface, borderColor: colors.border }]}
                        placeholder="Send encouragement…"
                        placeholderTextColor={colors.muted}
                        value={commentText}
                        onChangeText={setCommentText}
                        maxLength={500}
                        returnKeyType="send"
                        onSubmitEditing={() => void addComment(post.id)}
                      />
                      <Pressable
                        testID={`comment-send-${post.id}`}
                        accessibilityRole="button"
                        accessibilityLabel="Send comment"
                        accessibilityState={{ disabled: !commentText.trim() || sendingComment === post.id }}
                        disabled={!commentText.trim() || sendingComment === post.id}
                        style={[styles.commentSend, { backgroundColor: commentText.trim() ? colors.brand : colors.surfaceTertiary }]}
                        onPress={() => void addComment(post.id)}
                      >
                        {sendingComment === post.id
                          ? <ActivityIndicator size="small" color="#fff" />
                          : <Ionicons name="send" size={18} color={commentText.trim() ? "#fff" : colors.muted} />}
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            ))}
          </>
        )}

        {segment === "friends" && (
          <>
            <View style={[styles.searchWrap, card]}>
              <Ionicons name="search" size={18} color={colors.muted} />
              <TextInput
                testID="friend-search-input"
                accessibilityLabel="Search community members"
                style={[styles.searchInput, { color: colors.onSurface }]}
                placeholder="Search by username or name"
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                value={query}
                onChangeText={search}
                onSubmitEditing={submitSearch}
                returnKeyType="search"
              />
              <Pressable testID="friend-search-submit" accessibilityRole="button" accessibilityLabel="Search for this username" onPress={submitSearch} style={[styles.searchSubmit, { backgroundColor: colors.brand }]}>
                <Ionicons name="arrow-forward" size={17} color="#fff" />
              </Pressable>
            </View>
            {query.trim().length > 0 && (
              <>
                <Text style={[styles.sectionTitle, { color: colors.muted }]}>SEARCH RESULTS</Text>
                {searching && <Text style={[styles.emptyText, { color: colors.muted }]}>Searching community members…</Text>}
                {!searching && results.length === 0 && <Text style={[styles.emptyText, { color: colors.muted }]}>No users found for “{query.trim()}”</Text>}
                {results.map((u) => friendRow(u, addBtn(u)))}
              </>
            )}
            {requests.length > 0 && (
              <>
                <Text style={[styles.sectionTitle, { color: colors.muted }]}>FRIEND REQUESTS</Text>
                {requests.map((r) =>
                  friendRow(
                    r,
                    <View style={{ flexDirection: "row", gap: spacing.sm }}>
                      <Pressable testID={`accept-request-${r.username}`} accessibilityRole="button" accessibilityLabel={`Accept friend request from ${r.display_name}`} style={[styles.smallBtn, { backgroundColor: colors.brand }]} onPress={() => respond(r.request_id, true)}>
                        <Text style={styles.smallBtnText}>Accept</Text>
                      </Pressable>
                      <Pressable testID={`decline-request-${r.username}`} accessibilityRole="button" accessibilityLabel={`Decline friend request from ${r.display_name}`} style={[styles.smallBtn, { backgroundColor: colors.surfaceTertiary }]} onPress={() => respond(r.request_id, false)}>
                        <Text style={[styles.smallBtnText, { color: colors.muted }]}>Decline</Text>
                      </Pressable>
                    </View>,
                    r.request_id,
                  ),
                )}
              </>
            )}
            <Text style={[styles.sectionTitle, { color: colors.muted }]}>MY FRIENDS ({friends.length})</Text>
            {friends.length === 0 && (
              <View style={styles.empty}>
                <Ionicons name="people-outline" size={40} color={colors.muted} />
                <Text style={[styles.emptyText, { color: colors.muted }]}>Invite friends to build your support squad!</Text>
              </View>
            )}
            {friends.map((u) =>
              friendRow(
                u,
                <View style={styles.friendActions}>
                  <Pressable
                    testID={`message-friend-${u.username}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Message ${u.display_name}`}
                    style={[styles.iconAction, { backgroundColor: colors.brandSecondary }]}
                    onPress={() => router.push({ pathname: "/chat/[id]", params: { id: u.id, name: u.display_name, username: u.username } })}
                  >
                    <Ionicons name="chatbubble" size={14} color="#fff" />
                  </Pressable>
                  <Pressable
                    testID={`remove-friend-${u.username}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${u.display_name} from friends`}
                    style={[styles.iconAction, { backgroundColor: colors.surfaceTertiary }]}
                    onPress={() => removeFriend(u)}
                  >
                    <Ionicons name="person-remove-outline" size={15} color={colors.error} />
                  </Pressable>
                </View>,
              ),
            )}
            {suggested.length > 0 && (
              <>
                <Text style={[styles.sectionTitle, { color: colors.muted }]}>SUGGESTED FRIENDS</Text>
                {suggested.map((u) => friendRow(u, addBtn(u)))}
              </>
            )}
          </>
        )}

        {segment === "chats" && (
          <>
            {chats.length === 0 && (
              <View style={styles.empty} testID="chats-empty-state">
                <Ionicons name="chatbubble-ellipses-outline" size={40} color={colors.muted} />
                <Text style={[styles.emptyText, { color: colors.muted }]}>Add friends to start chatting. Support goes both ways!</Text>
              </View>
            )}
            {chats.map((c) => (
              <Pressable
                key={c.id}
                testID={`chat-row-${c.username}`}
                accessibilityRole="button"
                accessibilityLabel={`Open chat with ${c.display_name}${c.unread > 0 ? `, ${c.unread} unread messages` : ""}`}
                style={[styles.userRow, card]}
                onPress={() => router.push({ pathname: "/chat/[id]", params: { id: c.id, name: c.display_name, username: c.username } })}
              >
                <View>
                  <Avatar user={c} />
                  {c.online === true && <View style={styles.onlineDot} testID={`online-dot-${c.username}`} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.userName, { color: colors.onSurface }]}>{c.display_name}</Text>
                  <Text style={[styles.userMeta, { color: colors.muted }]} numberOfLines={1}>
                  {chatPreview(c.last_message)}
                  </Text>
                </View>
                {c.unread > 0 && (
                  <View style={[styles.unreadBadge, { backgroundColor: colors.brand }]}>
                    <Text style={styles.unreadText}>{c.unread}</Text>
                  </View>
                )}
              </Pressable>
            ))}
          </>
        )}

        {segment === "groups" && <GroupsSection />}
        {segment === "challenges" && <ChallengesSection />}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.md },
  title: { fontSize: 26, fontWeight: "800", fontFamily: fonts.regular },
  communityHero: { height: 200, justifyContent: "flex-end", padding: spacing.xl, borderRadius: radius.lg, overflow: "hidden", backgroundColor: "#173F3E", borderWidth: 1, borderColor: "rgba(255,255,255,0.26)", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  communityImage: { opacity: 0.78 },
  communityScrim: { backgroundColor: "rgba(8,42,42,0.52)" },
  communityBadge: { width: 38, height: 38, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(38,121,168,0.9)", marginBottom: spacing.md },
  communityKicker: { color: "#B9E5FF", fontSize: 11, lineHeight: 16, fontWeight: "800", textTransform: "uppercase", fontFamily: fonts.regular },
  communityTitle: { color: "#FFFFFF", fontSize: 22, lineHeight: 28, fontWeight: "800", fontFamily: fonts.regular, marginTop: spacing.xs },
  communityMeta: { color: "rgba(255,255,255,0.75)", fontSize: 11, lineHeight: 17, fontFamily: fonts.regular, marginTop: spacing.sm },
  segChip: { minHeight: 42, borderRadius: radius.pill, borderWidth: 1, borderBottomWidth: 3, paddingHorizontal: spacing.lg, alignItems: "center", justifyContent: "center", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  segChipText: { fontSize: 13, fontWeight: "700", fontFamily: fonts.regular },
  segmentWrap: { flexDirection: "row", borderRadius: radius.md, padding: 3 },
  segmentBtn: { flex: 1, height: 38, borderRadius: radius.md - 3, alignItems: "center", justifyContent: "center" },
  segmentText: { fontSize: 13, fontWeight: "700", fontFamily: fonts.regular },
  composer: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  composerMain: { gap: spacing.sm },
  composerInput: { flex: 1, minHeight: 40, maxHeight: 100, fontSize: 14, fontFamily: fonts.regular, paddingTop: 10 },
  composerActions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  audiencePicker: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 5, paddingTop: spacing.xs },
  audienceTitle: { fontSize: 11, fontWeight: "700", fontFamily: fonts.regular, marginRight: 2 },
  audienceChip: { minHeight: 32, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: spacing.sm },
  audienceChipText: { fontSize: 11, fontWeight: "700", fontFamily: fonts.regular },
  photoButton: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: spacing.md, borderRadius: radius.pill },
  photoButtonText: { fontSize: 12, fontWeight: "800", fontFamily: fonts.regular },
  composerPreview: { height: 180, borderRadius: radius.md, overflow: "hidden" },
  composerPreviewImage: { width: "100%", height: "100%" },
  removeImage: { position: "absolute", top: spacing.sm, right: spacing.sm, width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(5,18,16,.68)", alignItems: "center", justifyContent: "center" },
  postCard: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, gap: spacing.md, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  postHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  postMetaActions: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  deleteButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  postText: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular },
  postImage: { width: "100%", aspectRatio: 4 / 3, borderRadius: radius.md, backgroundColor: "#E8EFEC" },
  postActions: { flexDirection: "row", gap: spacing.xl },
  actionItem: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: spacing.xs },
  actionCount: { fontSize: 13, fontWeight: "600", fontFamily: fonts.regular },
  commentsWrap: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md, gap: spacing.sm },
  commentRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  commentCopy: { flex: 1, flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  commentAuthor: { fontSize: 13, fontWeight: "800", fontFamily: fonts.regular },
  commentText: { fontSize: 13, fontFamily: fonts.regular, flex: 1 },
  commentDelete: { width: 34, height: 34, alignItems: "center", justifyContent: "center", marginTop: -7 },
  commentInputRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.xs },
  commentInput: { flex: 1, height: 40, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: spacing.lg, fontSize: 13, fontFamily: fonts.regular },
  commentSend: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  searchWrap: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.md, height: 48 },
  searchInput: { flex: 1, fontSize: 14, fontFamily: fonts.regular, height: 48 },
  searchSubmit: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  sectionTitle: { fontSize: 11, fontWeight: "800", letterSpacing: 1, fontFamily: fonts.regular, marginTop: spacing.sm },
  userRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 70, borderRadius: radius.md, borderWidth: 1, padding: spacing.md, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  userName: { fontSize: 15, fontWeight: "700", fontFamily: fonts.regular },
  userMeta: { fontSize: 12, fontFamily: fonts.regular, marginTop: 1 },
  smallBtn: { paddingHorizontal: spacing.lg, height: 36, borderRadius: radius.pill, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.24)", alignItems: "center", justifyContent: "center", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  friendActions: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  iconAction: { width: 36, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  smallBtnText: { color: "#fff", fontSize: 13, fontWeight: "700", fontFamily: fonts.regular },
  pendingText: { fontSize: 12, fontWeight: "600", fontFamily: fonts.regular },
  empty: { alignItems: "center", gap: spacing.md, paddingVertical: spacing.xl },
  emptyText: { fontSize: 13, textAlign: "center", lineHeight: 19, fontFamily: fonts.regular, paddingHorizontal: spacing.xl },
  unreadBadge: { minWidth: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  unreadText: { color: "#fff", fontSize: 11, fontWeight: "800", fontFamily: fonts.regular },
  onlineDot: { position: "absolute", right: 0, bottom: 0, width: 12, height: 12, borderRadius: 6, backgroundColor: "#22C55E", borderWidth: 2, borderColor: "#fff" },
});
