import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { apiGet, apiPost } from "@/src/api/client";
import { useToast } from "@/src/components/Toast";
import { useTheme } from "@/src/context/ThemeContext";
import { fonts, radius, spacing } from "@/src/theme";

const EMOJIS = ["🤝", "🚭", "🍺", "💨", "🔥", "💪", "🧘", "🏆"];

export default function GroupsSection() {
  const { colors } = useTheme();
  const toast = useToast();
  const router = useRouter();

  const [mine, setMine] = useState<any[]>([]);
  const [discover, setDiscover] = useState<any[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [emoji, setEmoji] = useState("🤝");
  const [friends, setFriends] = useState<any[]>([]);
  const [friendQuery, setFriendQuery] = useState("");
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    const mineRequest = apiGet("/groups")
      .then((result) => {
        if (!Array.isArray(result.items)) throw new Error("Invalid group response");
        setMine(result.items);
        setLoadError(false);
      })
      .catch(() => setLoadError(true));
    const discoverRequest = apiGet("/groups/discover")
      .then((result) => { if (Array.isArray(result.items)) setDiscover(result.items); })
      .catch(() => undefined);
    await Promise.all([mineRequest, discoverRequest]);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggleCreate = async () => {
    const next = !showCreate;
    setShowCreate(next);
    if (next && friends.length === 0) {
      try {
        const data = await apiGet("/friends");
        setFriends(data.items ?? []);
      } catch {
        toast.show("Friends could not be loaded right now", "error");
      }
    }
  };

  const create = async () => {
    if (creating) return;
    if (!name.trim()) return toast.show("Give your group a name", "error");
    setCreating(true);
    try {
      const g = await apiPost("/groups", { name: name.trim(), description: description.trim(), emoji, member_ids: selectedFriends });
      setName(""); setDescription(""); setFriendQuery(""); setSelectedFriends([]); setShowCreate(false);
      toast.show("Group created! 🎉", "success");
      load();
      router.push({ pathname: "/group/[id]", params: { id: g.id } });
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setCreating(false);
    }
  };

  const card = { backgroundColor: colors.card, borderColor: colors.border };

  const groupRow = (g: any, action: React.ReactNode) => (
    <Pressable
      key={g.id}
      testID={`group-row-${g.id}`}
      style={[styles.row, card]}
      onPress={() => router.push({ pathname: "/group/[id]", params: { id: g.id } })}
    >
      <View style={[styles.groupIcon, { backgroundColor: colors.surfaceTertiary }]}>
        <Text style={{ fontSize: 22 }}>{g.emoji}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: colors.onSurface }]}>{g.name}</Text>
        <Text style={[styles.rowMeta, { color: colors.muted }]} numberOfLines={1}>
          {g.member_count} member{g.member_count === 1 ? "" : "s"}{g.last_message ? ` · ${g.last_message.text}` : g.description ? ` · ${g.description}` : ""}
        </Text>
      </View>
      {action}
    </Pressable>
  );

  return (
    <View style={{ gap: spacing.md }} testID="groups-section">
      <Pressable
        testID="group-create-toggle"
        style={[styles.createBtn, { backgroundColor: showCreate ? colors.surfaceTertiary : colors.brand }]}
        onPress={() => void toggleCreate()}
      >
        <Ionicons name={showCreate ? "close" : "add"} size={18} color={showCreate ? colors.onSurface : "#fff"} />
        <Text style={[styles.createText, { color: showCreate ? colors.onSurface : "#fff" }]}>
          {showCreate ? "Cancel" : "Create a Support Group"}
        </Text>
      </Pressable>

      {showCreate && (
        <View style={[styles.form, card]}>
          <View style={styles.emojiRow}>
            {EMOJIS.map((e) => (
              <Pressable
                key={e}
                testID={`group-emoji-${e}`}
                style={[styles.emojiBtn, { backgroundColor: emoji === e ? "rgba(34,197,94,0.15)" : colors.surfaceSecondary, borderColor: emoji === e ? colors.brand : colors.border }]}
                onPress={() => setEmoji(e)}
              >
                <Text style={{ fontSize: 18 }}>{e}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            testID="group-name-input"
            style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.onSurface, borderColor: colors.border }]}
            placeholder="Group name (e.g. Quit Smoking Together)"
            placeholderTextColor={colors.muted}
            value={name}
            onChangeText={setName}
            maxLength={40}
          />
          <TextInput
            testID="group-description-input"
            style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.onSurface, borderColor: colors.border }]}
            placeholder="Description (optional)"
            placeholderTextColor={colors.muted}
            value={description}
            onChangeText={setDescription}
            maxLength={200}
          />
          <View style={styles.memberHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.memberTitle, { color: colors.onSurface }]}>Add friends</Text>
              <Text style={[styles.memberHint, { color: colors.muted }]}>Start the conversation together</Text>
            </View>
            <Text style={[styles.memberCount, { color: colors.brand }]}>{selectedFriends.length} selected</Text>
          </View>
          {friends.length > 0 && (
            <>
              <TextInput
                testID="group-member-search"
                style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.onSurface, borderColor: colors.border }]}
                placeholder="Search your friends"
                placeholderTextColor={colors.muted}
                value={friendQuery}
                onChangeText={setFriendQuery}
              />
              <View style={styles.friendList}>
                {friends.filter((friend) => `${friend.display_name} ${friend.username}`.toLowerCase().includes(friendQuery.trim().toLowerCase())).map((friend) => {
                  const selected = selectedFriends.includes(friend.id);
                  return (
                    <Pressable
                      key={friend.id}
                      testID={`group-member-${friend.username}`}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      onPress={() => setSelectedFriends((ids) => selected ? ids.filter((id) => id !== friend.id) : ids.length < 20 ? [...ids, friend.id] : ids)}
                      style={[styles.friendRow, { borderColor: selected ? colors.brand : colors.border, backgroundColor: selected ? colors.surfaceTertiary : colors.surfaceSecondary }]}
                    >
                      <View style={[styles.friendAvatar, { backgroundColor: colors.brand }]}><Text style={styles.friendAvatarText}>{(friend.display_name || friend.username || "?").slice(0, 1).toUpperCase()}</Text></View>
                      <View style={{ flex: 1 }}><Text style={[styles.friendName, { color: colors.onSurface }]}>{friend.display_name}</Text><Text style={[styles.friendUsername, { color: colors.muted }]}>@{friend.username}</Text></View>
                      <Ionicons name={selected ? "checkmark-circle" : "add-circle-outline"} size={23} color={selected ? colors.brand : colors.muted} />
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}
          <Pressable testID="group-create-btn" accessibilityRole="button" accessibilityState={{ disabled: creating }} disabled={creating} style={[styles.submitBtn, { backgroundColor: colors.brand, opacity: creating ? 0.6 : 1 }]} onPress={() => void create()}>
            <Text style={styles.submitText}>{creating ? "Creating…" : "Create Group"}</Text>
          </Pressable>
        </View>
      )}

      <Text style={[styles.sectionTitle, { color: colors.muted }]}>MY GROUPS ({mine.length})</Text>
      {loadError && (
        <Pressable accessibilityRole="button" accessibilityLabel="Retry loading groups" onPress={() => void load()}>
          <Text style={[styles.emptyText, { color: colors.error }]}>Groups could not be refreshed. Tap to retry.</Text>
        </Pressable>
      )}
      {mine.length === 0 && (
        !loadError && <Text style={[styles.emptyText, { color: colors.muted }]}>Create a private group or ask a group admin for an invitation.</Text>
      )}
      {mine.map((g) => groupRow(g, <Ionicons name="chevron-forward" size={18} color={colors.muted} />))}

      {discover.length > 0 && (
        <>
          <Text style={[styles.sectionTitle, { color: colors.muted }]}>PRIVATE GROUPS</Text>
          {discover.map((g) =>
            groupRow(
              g,
              <View testID={`group-private-${g.id}`} style={[styles.privateBadge, { backgroundColor: colors.surfaceTertiary }]}>
                <Ionicons name="lock-closed" size={13} color={colors.brand} />
                <Text style={[styles.privateText, { color: colors.brand }]}>Invite only</Text>
              </View>,
            ),
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  createBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, height: 50, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.24)", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  createText: { fontSize: 14, fontWeight: "700", fontFamily: fonts.regular },
  form: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, gap: spacing.md, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  emojiRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  emojiBtn: { width: 40, height: 40, borderRadius: radius.sm, borderWidth: 1, borderBottomWidth: 3, alignItems: "center", justifyContent: "center" },
  input: { height: 46, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.lg, fontSize: 14, fontFamily: fonts.regular },
  submitBtn: { height: 46, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  submitText: { color: "#fff", fontSize: 14, fontWeight: "700", fontFamily: fonts.regular },
  memberHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.xs },
  memberTitle: { fontSize: 14, fontWeight: "800", fontFamily: fonts.regular },
  memberHint: { fontSize: 11, marginTop: 2, fontFamily: fonts.regular },
  memberCount: { fontSize: 11, fontWeight: "800", fontFamily: fonts.regular },
  friendList: { gap: spacing.sm, maxHeight: 224 },
  friendRow: { minHeight: 58, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, flexDirection: "row", alignItems: "center", gap: spacing.md },
  friendAvatar: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  friendAvatarText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  friendName: { fontSize: 13, fontWeight: "700", fontFamily: fonts.regular },
  friendUsername: { fontSize: 11, fontFamily: fonts.regular },
  sectionTitle: { fontSize: 11, fontWeight: "800", letterSpacing: 1, fontFamily: fonts.regular, marginTop: spacing.sm },
  emptyText: { fontSize: 13, fontFamily: fonts.regular, textAlign: "center", paddingVertical: spacing.md, paddingHorizontal: spacing.xl, lineHeight: 19 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.md, borderWidth: 1, padding: spacing.md, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  groupIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 15, fontWeight: "700", fontFamily: fonts.regular },
  rowMeta: { fontSize: 12, fontFamily: fonts.regular, marginTop: 1 },
  privateBadge: { paddingHorizontal: spacing.md, height: 34, borderRadius: radius.pill, flexDirection: "row", gap: 5, alignItems: "center", justifyContent: "center" },
  privateText: { fontSize: 11, fontWeight: "800", fontFamily: fonts.regular },
});
