import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiGet, apiPatch, apiPost } from "@/src/api/client";
import { useToast } from "@/src/components/Toast";
import { IllustrationStrip, SyncControl, ThemeToggle } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { usePremiumEntitlement } from "@/src/features/premium/entitlement";
import { fonts, radius, spacing } from "@/src/theme";

export default function Profile() {
  const { colors } = useTheme();
  const { user, setUser, logout, refreshUser } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isPremium: isPro } = usePremiumEntitlement(user?.id || "local");

  const [achievements, setAchievements] = useState<any[]>([]);
  const [level, setLevel] = useState<any>(null);
  const [privacy, setPrivacy] = useState<any>(null);
  const [relapseModal, setRelapseModal] = useState(false);

  const load = useCallback(async () => {
    try {
      const [d, privacySettings] = await Promise.all([apiGet("/achievements"), apiGet("/privacy").catch(() => null)]);
      setAchievements(d.items);
      setLevel(d.level);
      if (privacySettings) setPrivacy(privacySettings);
      refreshUser();
    } catch {
      // silent
    }
  }, [refreshUser]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const pickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toast.show("Photo access is needed to set a profile picture", "info");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.4,
      base64: true,
    });
    if (res.canceled || !res.assets[0]?.base64) return;
    const dataUri = `data:image/jpeg;base64,${res.assets[0].base64}`;
    try {
      const fresh = await apiPatch("/profile", { avatar: dataUri });
      setUser(fresh);
      toast.show("Profile photo updated!", "success");
    } catch (e: any) {
      toast.show(e.message, "error");
    }
  };

  const confirmRelapse = async () => {
    setRelapseModal(false);
    try {
      const res = await apiPost("/relapse", {});
      toast.show(res.message, "info");
      refreshUser();
    } catch (e: any) {
      toast.show(e.message, "error");
    }
  };

  const doLogout = async () => {
    await logout();
    router.replace("/auth");
  };

  const unlocked = achievements.filter((a) => a.unlocked);
  const card = { backgroundColor: colors.card, borderColor: colors.border };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} testID="profile-screen">
      <ScrollView accessibilityLabel="Profile and settings" contentContainerStyle={{ paddingTop: insets.top + spacing.xl, padding: spacing.lg, paddingBottom: 120, gap: spacing.md }} showsVerticalScrollIndicator={false}>
        <IllustrationStrip variant="community" height={104} />
        {/* Header */}
        <View style={[styles.profileCard, card]}>
          <Pressable testID="profile-avatar-btn" onPress={pickAvatar} style={styles.avatarButton} accessibilityRole="button" accessibilityLabel="Change profile photo" accessibilityHint="Opens your photo library">
            {user?.avatar ? (
              <Image source={{ uri: user.avatar }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, { backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" }]}>
                <Ionicons name="person" size={34} color={colors.brand} />
              </View>
            )}
            <View style={[styles.editBadge, { backgroundColor: colors.brand }]}>
              <Ionicons name="camera" size={12} color="#fff" />
            </View>
          </Pressable>
          <Text style={[styles.name, { color: colors.onSurface }]} testID="profile-display-name">{user?.display_name}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Text style={[styles.username, { color: colors.muted }]}>@{user?.username}{user?.is_guest ? " · Guest" : ""}</Text>
            {isPro && (
              <View style={[styles.proBadge, { backgroundColor: colors.streak }]} testID="profile-pro-badge">
                <Ionicons name="star" size={9} color="#fff" />
                <Text style={styles.proText}>PRO</Text>
              </View>
            )}
          </View>

          {/* Level bar */}
          {level && (
            <View style={{ width: "100%", marginTop: spacing.lg }}>
              <View style={styles.levelRow}>
                <Text style={[styles.levelText, { color: colors.onSurface }]}>Level {level.level}</Text>
                <Text style={[styles.xpText, { color: colors.muted }]}>{level.xp_in_level}/{level.xp_for_next} XP</Text>
              </View>
              <View style={[styles.xpTrack, { backgroundColor: colors.surfaceTertiary }]}>
              <View style={[styles.xpFill, { backgroundColor: colors.brandSecondary, width: `${Math.min(100, (level.xp_in_level / level.xp_for_next) * 100)}%` }]} />
              </View>
            </View>
          )}
        </View>

        {/* Badges */}
        <Text style={[styles.sectionTitle, { color: colors.muted }]}>BADGES ({unlocked.length}/{achievements.length})</Text>
        <View style={styles.badgeGrid}>
          {achievements.map((a, i) => (
            <View key={`${a.title}-${i}`} style={[styles.badge, card, !a.unlocked && { opacity: 0.35 }]} testID={`badge-${a.title}`}>
              <View style={[styles.badgeIcon, { backgroundColor: a.unlocked ? "rgba(249,115,22,0.12)" : colors.surfaceTertiary }]}>
                <Ionicons name={a.icon as any} size={20} color={a.unlocked ? colors.streak : colors.muted} />
              </View>
              <Text style={[styles.badgeTitle, { color: colors.onSurface }]} numberOfLines={2}>{a.title}</Text>
            </View>
          ))}
        </View>

        {/* Menu */}
        <Text style={[styles.sectionTitle, { color: colors.muted }]}>MORE</Text>
        <View style={[styles.menu, card]}>
          <Pressable testID="menu-fox" style={styles.menuRow} onPress={() => router.push("/fox")} accessibilityRole="button" accessibilityLabel="Companion and wardrobe">
            <Ionicons name="paw-outline" size={20} color={colors.brand} />
            <Text style={[styles.menuText, { color: colors.onSurface }]}>Companion & Wardrobe</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <Pressable testID="menu-quit-plan" style={styles.menuRow} onPress={() => router.push("/quit-plan")} accessibilityRole="button" accessibilityLabel="My personalized quit plan">
            <Ionicons name="map-outline" size={20} color={colors.brandSecondary} />
            <Text style={[styles.menuText, { color: colors.onSurface }]}>My Quit Plan</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <Pressable testID="menu-selfies" style={styles.menuRow} onPress={() => router.push("/selfies")} accessibilityRole="button" accessibilityLabel="Private progress selfies">
            <Ionicons name="camera-outline" size={20} color={colors.streak} />
            <Text style={[styles.menuText, { color: colors.onSurface }]}>Private Progress Selfies</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <Pressable testID="menu-games" style={styles.menuRow} onPress={() => router.push("/games")} accessibilityRole="button" accessibilityLabel="Daily reset games">
            <Ionicons name="game-controller-outline" size={20} color={colors.success} />
            <Text style={[styles.menuText, { color: colors.onSurface }]}>Daily Reset Games</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <Pressable testID="menu-premium" style={styles.menuRow} onPress={() => router.push("/premium")} accessibilityRole="button" accessibilityLabel={isPro ? "Breaksy Premium active" : "Upgrade to Premium"}>
            <Ionicons name="star-outline" size={20} color={colors.streak} />
            <Text style={[styles.menuText, { color: colors.onSurface }]}>{isPro ? "Breaksy Premium ✓" : "Upgrade to Premium"}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <Pressable testID="menu-money-goals" style={styles.menuRow} onPress={() => router.push("/money")} accessibilityRole="button" accessibilityLabel="Money saved and goals">
            <Ionicons name="wallet-outline" size={20} color={colors.brand} />
            <Text style={[styles.menuText, { color: colors.onSurface }]}>Money Saved & Goals</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <Pressable testID="menu-journal" style={styles.menuRow} onPress={() => router.push("/journal")} accessibilityRole="button" accessibilityLabel="Journal and mood">
            <Ionicons name="book-outline" size={20} color={colors.brandSecondary} />
            <Text style={[styles.menuText, { color: colors.onSurface }]}>Journal & Mood</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <Pressable testID="menu-stats" style={styles.menuRow} onPress={() => router.push("/stats")} accessibilityRole="button" accessibilityLabel="Recovery statistics">
            <Ionicons name="stats-chart-outline" size={20} color={colors.success} />
            <Text style={[styles.menuText, { color: colors.onSurface }]}>Statistics</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <Pressable testID="menu-privacy" style={styles.menuRow} onPress={() => router.push("/privacy")} accessibilityRole="button" accessibilityLabel="Privacy and safety settings">
            <Ionicons name="lock-closed-outline" size={20} color={colors.streak} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuText, { color: colors.onSurface }]}>Privacy & Safety</Text>
              <Text style={[styles.menuDetail, { color: colors.muted }]}>Profile: {privacy?.profile_visibility || "friends"} · Posts: {privacy?.post_visibility || "friends"}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <Pressable testID="menu-share" style={styles.menuRow} onPress={() => router.push("/share")} accessibilityRole="button" accessibilityLabel="Share my streak">
            <Ionicons name="share-social-outline" size={20} color={colors.brand} />
            <Text style={[styles.menuText, { color: colors.onSurface }]}>Share My Streak</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        </View>

        {/* Appearance */}
        <Text style={[styles.sectionTitle, { color: colors.muted }]}>APPEARANCE</Text>
        <View style={[styles.menu, card, { padding: spacing.sm }]}> 
          <ThemeToggle />
        </View>

        <Text style={[styles.sectionTitle, { color: colors.muted }]}>DATA & SYNC</Text>
        <View style={[styles.menu, card]}>
          <SyncControl />
        </View>

        {/* Danger-free zone */}
        <View style={{ gap: spacing.md, marginTop: spacing.md }}>
          <Pressable testID="relapse-btn" style={[styles.relapseBtn, { borderColor: colors.border, backgroundColor: colors.card }]} onPress={() => setRelapseModal(true)} accessibilityRole="button" accessibilityLabel="Restart my streak after a relapse">
            <Text style={[styles.relapseText, { color: colors.onSurfaceSecondary }]}>I relapsed — restart my streak</Text>
          </Pressable>
          <Pressable testID="logout-btn" style={styles.logoutBtn} onPress={doLogout} accessibilityRole="button" accessibilityLabel="Log out">
            <Text style={[styles.logoutText, { color: colors.error }]}>Log Out</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Relapse bottom sheet */}
      <Modal visible={relapseModal} transparent animationType="slide" onRequestClose={() => setRelapseModal(false)} accessibilityViewIsModal>
        <Pressable style={styles.modalOverlay} onPress={() => setRelapseModal(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + spacing.xl }]} onPress={() => {}}>
            <Ionicons name="heart-circle" size={44} color={colors.brand} style={{ alignSelf: "center" }} />
            <Text style={[styles.sheetTitle, { color: colors.onSurface }]}>{"It's one slip — not the end"}</Text>
            <Text style={[styles.sheetText, { color: colors.muted }]}>
              Your brain remembers every single day you fought. Nothing is erased. Restarting today means you never really stopped trying.
            </Text>
            <Pressable testID="relapse-confirm-btn" style={[styles.sheetBtn, { backgroundColor: colors.brand }]} onPress={confirmRelapse} accessibilityRole="button" accessibilityLabel="Restart my streak now">
              <Text style={styles.sheetBtnText}>Restart my streak now</Text>
            </Pressable>
            <Pressable testID="relapse-cancel-btn" style={[styles.sheetBtn, { backgroundColor: colors.surfaceTertiary }]} onPress={() => setRelapseModal(false)} accessibilityRole="button" accessibilityLabel="Cancel relapse restart">
              <Text style={[styles.sheetBtnText, { color: colors.onSurface }]}>{"Never mind, I'm still going 🔥"}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  profileCard: { alignItems: "center", borderRadius: radius.lg, borderWidth: 1, padding: spacing.xl, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  avatarButton: { borderRadius: 48 },
  avatar: { width: 88, height: 88, borderRadius: 44 },
  editBadge: { position: "absolute", right: -2, bottom: -2, width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  name: { fontSize: 22, fontWeight: "800", fontFamily: fonts.regular, marginTop: spacing.md },
  username: { fontSize: 13, fontFamily: fonts.regular, marginTop: 2 },
  proBadge: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill, marginTop: 2 },
  proText: { color: "#fff", fontSize: 9, fontWeight: "800", letterSpacing: 0.5, fontFamily: fonts.regular },
  levelRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: spacing.sm },
  levelText: { fontSize: 14, fontWeight: "800", fontFamily: fonts.regular },
  xpText: { fontSize: 12, fontFamily: fonts.regular },
  xpTrack: { height: 8, borderRadius: radius.pill, overflow: "hidden" },
  xpFill: { height: 8, borderRadius: radius.pill },
  sectionTitle: { fontSize: 11, fontWeight: "800", letterSpacing: 1, fontFamily: fonts.regular, marginTop: spacing.sm },
  badgeGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  badge: { width: "31%", borderRadius: radius.md, borderWidth: 1, padding: spacing.md, alignItems: "center", gap: 6, minHeight: 96, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  badgeIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  badgeTitle: { fontSize: 10, fontWeight: "700", textAlign: "center", fontFamily: fonts.regular },
  menu: { borderRadius: radius.md, borderWidth: 1, overflow: "hidden", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  menuRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, minHeight: 52 },
  menuText: { flex: 1, fontSize: 14, fontWeight: "600", fontFamily: fonts.regular },
  menuDetail: { fontSize: 11, lineHeight: 16, fontFamily: fonts.regular, textTransform: "capitalize", marginTop: 2 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 52 },
  themeBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 44, borderRadius: radius.md, borderColor: "rgba(90,145,170,0.18)", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  themeText: { fontSize: 12, fontWeight: "700", fontFamily: fonts.regular },
  relapseBtn: { height: 54, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, alignItems: "center", justifyContent: "center", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  relapseText: { fontSize: 14, fontWeight: "600", fontFamily: fonts.regular },
  logoutBtn: { height: 44, alignItems: "center", justifyContent: "center" },
  logoutText: { fontSize: 14, fontWeight: "700", fontFamily: fonts.regular },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.xl, gap: spacing.md },
  sheetTitle: { fontSize: 20, fontWeight: "800", fontFamily: fonts.regular, textAlign: "center" },
  sheetText: { fontSize: 14, lineHeight: 21, textAlign: "center", fontFamily: fonts.regular },
  sheetBtn: { height: 50, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  sheetBtnText: { color: "#fff", fontSize: 15, fontWeight: "700", fontFamily: fonts.regular },
});
