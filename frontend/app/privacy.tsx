import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiGet, apiPatch, apiPost } from "@/src/api/client";
import { useToast } from "@/src/components/Toast";
import { IllustrationStrip } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { fonts, radius, spacing } from "@/src/theme";

const VISIBILITIES = [
  { key: "public", label: "Public", icon: "globe-outline" },
  { key: "friends", label: "Friends Only", icon: "people-outline" },
  { key: "private", label: "Private", icon: "lock-closed-outline" },
] as const;

const TOGGLES = [
  { key: "show_streak", label: "Show my streak", desc: "Friends can see your streak days" },
  { key: "show_money", label: "Show money saved", desc: "Friends can see how much you've saved" },
  { key: "show_badges", label: "Show achievements", desc: "Your badges appear on your profile" },
  { key: "allow_requests", label: "Allow friend requests", desc: "Others can send you friend requests" },
  { key: "allow_chat", label: "Allow chat messages", desc: "Friends can send you private messages" },
] as const;

export default function Privacy() {
  const { colors } = useTheme();
  const toast = useToast();
  const showToast = useRef(toast.show);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [settings, setSettings] = useState<any>(null);
  const [blocked, setBlocked] = useState<any[]>([]);
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef<Record<string, boolean | string>>({});
  const saved = useRef<Record<string, boolean | string>>({});

  useEffect(() => {
    apiGet("/privacy").then((value) => {
      saved.current = value;
      setSettings({ ...value, ...pending.current });
    }).catch((error) => showToast.current(error.message, "error"));
    apiGet("/blocks").then((d) => setBlocked(d.items)).catch(() => {});
  }, []);

  const unblock = async (userId: string) => {
    try {
      await apiPost(`/users/${userId}/unblock`);
      setBlocked((b) => b.filter((u) => u.id !== userId));
      toast.show("User unblocked", "info");
    } catch (e: any) {
      toast.show(e.message, "error");
    }
  };

  const update = useCallback((patch: Record<string, boolean | string>) => {
    pending.current = { ...pending.current, ...patch };
    setSettings((current: any) => ({ ...(current || {}), ...patch }));
    writeQueue.current = writeQueue.current.then(async () => {
      try {
        const fresh = await apiPatch("/privacy", patch);
        saved.current = fresh;
        Object.entries(patch).forEach(([key, value]) => {
          if (pending.current[key] === value) delete pending.current[key];
        });
        setSettings((current: any) => ({ ...(current || {}), ...fresh, ...pending.current }));
      } catch (e: any) {
        Object.entries(patch).forEach(([key, value]) => {
          if (pending.current[key] === value) delete pending.current[key];
        });
        toast.show(`Privacy change was not saved: ${e.message}`, "error");
        try {
          const authoritative = await apiGet("/privacy");
          saved.current = authoritative;
          setSettings({ ...authoritative, ...pending.current });
        } catch {
          setSettings({ ...saved.current, ...pending.current });
        }
      }
    });
  }, [toast]);

  const card = { backgroundColor: colors.card, borderColor: colors.border };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} testID="privacy-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.md, borderBottomColor: colors.border, backgroundColor: colors.surfaceSecondary }]}>
        <Pressable testID="privacy-back-btn" onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
        </Pressable>
        <Text style={[styles.title, { color: colors.onSurface }]}>Privacy</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120, gap: spacing.md }} showsVerticalScrollIndicator={false}>
        <IllustrationStrip variant="calm" height={96} />
        <Text style={[styles.note, { color: colors.muted }]}>
          Your recovery data belongs to you. Nothing sensitive is ever shown without your permission. 💚
        </Text>

        <Text style={[styles.sectionTitle, { color: colors.muted }]}>PROFILE VISIBILITY</Text>
        <View style={{ gap: spacing.sm }}>
          {VISIBILITIES.map((v) => {
            const sel = settings?.profile_visibility === v.key;
            return (
              <Pressable
                key={v.key}
                testID={`visibility-${v.key}`}
                style={[styles.visRow, card, sel && { borderColor: colors.brand, borderWidth: 1.5 }]}
                onPress={() => update({ profile_visibility: v.key })}
              >
                <Ionicons name={v.icon as any} size={20} color={sel ? colors.brand : colors.muted} />
                <Text style={[styles.visLabel, { color: colors.onSurface }]}>{v.label}</Text>
                {sel && <Ionicons name="checkmark-circle" size={22} color={colors.brand} style={{ marginLeft: "auto" }} />}
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.hint, { color: colors.muted }]}> 
          {settings?.profile_visibility === "private"
            ? "You won't appear in search and only you can view your full profile."
            : settings?.profile_visibility === "friends"
              ? "Only friends can see your full profile details."
              : "Anyone can find you and view your profile."}
        </Text>

        <Text style={[styles.sectionTitle, { color: colors.muted }]}>COMMUNITY POST AUDIENCE</Text>
        <View style={styles.audienceRow}>
          {VISIBILITIES.map((v) => {
            const selected = settings?.post_visibility === v.key;
            return (
              <Pressable
                key={v.key}
                testID={`post-visibility-${v.key}`}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={[styles.audienceButton, card, selected && { borderColor: colors.brand, backgroundColor: colors.surfaceTertiary }]}
                onPress={() => update({ post_visibility: v.key })}
                disabled={!settings}
              >
                <Ionicons name={v.icon as any} size={18} color={selected ? colors.brand : colors.muted} />
                <Text style={[styles.audienceLabel, { color: selected ? colors.brand : colors.onSurface }]}>{v.label.replace(" Only", "")}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.hint, { color: colors.muted }]}>This is the default audience for new community posts. Existing posts keep their own audience.</Text>

        <Text style={[styles.sectionTitle, { color: colors.muted }]}>WHAT OTHERS CAN SEE</Text>
        <View style={[styles.menu, card]}>
          {TOGGLES.map((t, i) => (
            <View key={t.key}>
              {i > 0 && <View style={[styles.divider, { backgroundColor: colors.border }]} />}
              <View style={styles.toggleRow} testID={`toggle-${t.key}`}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.toggleLabel, { color: colors.onSurface }]}>{t.label}</Text>
                  <Text style={[styles.toggleDesc, { color: colors.muted }]}>{t.desc}</Text>
                </View>
                <Switch
                  testID={`switch-${t.key}`}
                  value={!!settings?.[t.key]}
                  onValueChange={(val) => update({ [t.key]: val })}
                  disabled={!settings}
                  trackColor={{ false: colors.surfaceTertiary, true: colors.brand }}
                  thumbColor="#fff"
                />
              </View>
            </View>
          ))}
        </View>

        <Text style={[styles.sectionTitle, { color: colors.muted }]}>BLOCKED USERS ({blocked.length})</Text>
        {blocked.length === 0 && (
          <Text style={[styles.hint, { color: colors.muted }]}>No blocked users. You can block someone from your chat with them.</Text>
        )}
        {blocked.map((u) => (
          <View key={u.id} style={[styles.blockRow, card]} testID={`blocked-user-${u.username}`}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.toggleLabel, { color: colors.onSurface }]}>{u.display_name}</Text>
              <Text style={[styles.toggleDesc, { color: colors.muted }]}>@{u.username}</Text>
            </View>
            <Pressable testID={`unblock-${u.username}`} style={[styles.unblockBtn, { backgroundColor: colors.surfaceTertiary }]} onPress={() => unblock(u.id)}>
              <Text style={[styles.unblockText, { color: colors.onSurface }]}>Unblock</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  backBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, fontWeight: "800", fontFamily: fonts.regular },
  note: { fontSize: 13, lineHeight: 19, fontFamily: fonts.regular },
  sectionTitle: { fontSize: 11, fontWeight: "800", letterSpacing: 1, fontFamily: fonts.regular, marginTop: spacing.sm },
  visRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, minHeight: 56, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  visLabel: { fontSize: 15, fontWeight: "600", fontFamily: fonts.regular },
  hint: { fontSize: 12, fontFamily: fonts.regular, lineHeight: 17 },
  audienceRow: { flexDirection: "row", gap: spacing.sm },
  audienceButton: { flex: 1, minHeight: 64, borderRadius: radius.md, borderWidth: 1, alignItems: "center", justifyContent: "center", gap: 5, paddingHorizontal: spacing.xs },
  audienceLabel: { fontSize: 11, fontWeight: "700", fontFamily: fonts.regular, textAlign: "center" },
  menu: { borderRadius: radius.md, borderWidth: 1, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg },
  toggleLabel: { fontSize: 14, fontWeight: "700", fontFamily: fonts.regular },
  toggleDesc: { fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: spacing.lg },
  blockRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  unblockBtn: { paddingHorizontal: spacing.lg, height: 34, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  unblockText: { fontSize: 12, fontWeight: "700", fontFamily: fonts.regular },
});
