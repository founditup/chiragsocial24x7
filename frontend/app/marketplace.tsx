import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FoxAccessoryCard, FoxAccessoryItem } from "@/src/components/fox/FoxAccessoryCard";
import { FoxCompanion, FoxAccessory } from "@/src/components/fox/FoxCompanion";
import { useAuth } from "@/src/context/AuthContext";
import { useProgression } from "@/src/context/ProgressionContext";
import { useTheme } from "@/src/context/ThemeContext";
import { getQuitDays } from "@/src/features/progression/model";
import { useFreemiumAccess } from "@/src/features/premium/entitlement";
import { fonts, radius, spacing } from "@/src/theme";
import { formatCurrency } from "@/src/utils/currency";

const ITEMS: FoxAccessoryItem[] = [
  { id: "trail-cap", name: "Trail Cap", category: "accessory", icon: "baseball-outline", accent: "#167C68", coinPrice: 120 },
  { id: "tiny-pack", name: "Tiny Backpack", category: "accessory", icon: "bag-handle-outline", accent: "#C88932", coinPrice: 180 },
  { id: "sunny-shades", name: "Sunny Shades", category: "accessory", icon: "glasses-outline", accent: "#4773B8", coinPrice: 240 },
  { id: "everyday-tee", name: "Everyday Tee", category: "outfit", icon: "shirt-outline", accent: "#4F9B7E", coinPrice: 300 },
  { id: "calm-cove", name: "Calm Cove", category: "background", icon: "image-outline", accent: "#65A8D5", levelRequired: 10, coinPrice: 360 },
  { id: "city-jacket", name: "City Jacket", category: "outfit", icon: "shirt", accent: "#4B70B5", premium: true, priceLabel: "$2.99" },
  { id: "focus-watch", name: "Focus Watch", category: "accessory", icon: "watch-outline", accent: "#C06B5B", premium: true, priceLabel: "$1.99" },
  { id: "studio-phones", name: "Studio Phones", category: "accessory", icon: "headset-outline", accent: "#775DA6", premium: true, priceLabel: "$2.99" },
  { id: "comeback-set", name: "Comeback Set", category: "seasonal", icon: "sparkles", accent: "#D96D52", premium: true, limited: true, priceLabel: "$7.99" },
];

type Filter = "all" | "earned" | "premium";

const ACCESSORY_MAP: Record<string, FoxAccessory> = {
  "trail-cap": "cap",
  "tiny-pack": "backpack",
  "sunny-shades": "sunglasses",
  "everyday-tee": "tee",
  "calm-cove": "calm-cove",
  "city-jacket": "jacket",
  "focus-watch": "watch",
  "studio-phones": "headphones",
};
const PROGRESSION_KEY: Record<string, string> = {
  "trail-cap": "cap",
  "tiny-pack": "backpack",
  "sunny-shades": "sunglasses",
  "everyday-tee": "tee",
  "calm-cove": "calm-cove",
  "city-jacket": "jacket",
  "focus-watch": "watch",
  "studio-phones": "headphones",
};

export default function MarketplaceScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const progression = useProgression();
  const access = useFreemiumAccess(user?.id || "local", user?.created_at);
  const [filter, setFilter] = useState<Filter>("all");
  const [notice, setNotice] = useState("Earn coins through meaningful actions, then choose what feels like you.");
  const [pendingEquip, setPendingEquip] = useState<string | null>(null);

  const visible = useMemo(() => ITEMS
    .filter((item) => filter === "all" || (filter === "premium" ? item.premium : !item.premium))
    .map((item) => {
      if (!item.premium) return item;
      const usd = Number(item.priceLabel?.replace(/[^0-9.]/g, "") || 0);
      return { ...item, priceLabel: formatCurrency(usd, user?.currency_code || "INR", user?.country_code, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) };
    }), [filter, user?.country_code, user?.currency_code]);
  const owned = ITEMS.filter((item) => progression.unlockedAccessories.includes(PROGRESSION_KEY[item.id])).map((item) => item.id);
  const equipped = ITEMS.filter((item) => PROGRESSION_KEY[item.id] === progression.equippedAccessory).map((item) => item.id);
  const equippedVisuals = equipped.map((id) => ACCESSORY_MAP[id]).filter(Boolean);
  const quitDays = getQuitDays(user?.streak_start || user?.quit_date);

  useEffect(() => {
    if (!pendingEquip || !progression.unlockedAccessories.includes(pendingEquip)) return;
    progression.equipAccessory(pendingEquip);
    setPendingEquip(null);
  }, [pendingEquip, progression]);

  const choose = (item: FoxAccessoryItem) => {
    if (item.levelRequired && item.levelRequired > progression.level) return;
    if (owned.includes(item.id)) {
      if (!ACCESSORY_MAP[item.id]) {
        setNotice(`${item.name} is ready in your collection.`);
        return;
      }
      const key = PROGRESSION_KEY[item.id];
      if (key) progression.equipAccessory(key);
      setNotice(`${item.name} looks great on Buddy.`);
      return;
    }
    if (item.premium) {
      setNotice(`${item.name} is a premium cosmetic. Your recovery progress never depends on a purchase.`);
      return;
    }
    const price = item.coinPrice ?? 0;
    if (progression.coins < price) {
      setNotice(`You’re ${price - progression.coins} coins away. Check-ins, challenges, games, and coaching sessions can help.`);
      return;
    }
    const key = PROGRESSION_KEY[item.id];
    if (key && progression.unlockAccessory(key, price)) {
      setPendingEquip(key);
      setNotice(`${item.name} joined your wardrobe and is being equipped.`);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.surfaceSecondary }]} testID="marketplace-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, backgroundColor: colors.surfaceSecondary, borderBottomColor: colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={[styles.headerTitle, { color: colors.onSurface }]}>Companion atelier</Text>
          <Text style={[styles.headerSubtitle, { color: colors.muted }]}>Personal style, earned at your pace</Text>
        </View>
        <View style={[styles.wallet, { backgroundColor: isDark ? "rgba(251,191,36,0.12)" : "#FFF7DD" }]}>
          <Ionicons name="ellipse" size={13} color="#D99A16" />
          <Text style={[styles.walletText, { color: colors.onSurface }]}>{progression.coins}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 80 }]} showsVerticalScrollIndicator={false}>
        <FoxCompanion compact totalXp={access.hasAccess ? progression.xp : Math.min(progression.xp, 499)} coins={progression.coins} days={quitDays} mood="excited" accessories={equippedVisuals} />

        <View style={[styles.notice, { backgroundColor: colors.surfaceTertiary }]} accessibilityLiveRegion="polite">
          <Ionicons name="information-circle-outline" size={18} color={colors.brand} />
          <Text style={[styles.noticeText, { color: colors.onSurfaceSecondary }]}>{notice}</Text>
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={[styles.sectionKicker, { color: colors.brand }]}>CURATED FOR YOUR COMPANION</Text>
            <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Find a new look</Text>
            <Text style={[styles.sectionSubtitle, { color: colors.muted }]}>{owned.length} collected · your collection grows with your journey</Text>
          </View>
          <Ionicons name="sparkles-outline" size={20} color={colors.brandSecondary} />
        </View>

        <View style={[styles.segment, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {(["all", "earned", "premium"] as Filter[]).map((value) => {
            const active = value === filter;
            return (
              <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => setFilter(value)} style={[styles.segmentButton, active && { backgroundColor: colors.brand }]}>
                <Text style={[styles.segmentText, { color: active ? colors.onBrand : colors.muted }]}>{value === "earned" ? "Coins" : value[0].toUpperCase() + value.slice(1)}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.grid}>
          {visible.map((item) => (
            <FoxAccessoryCard
              key={item.id}
              item={item}
              owned={owned.includes(item.id)}
              equipped={equipped.includes(item.id)}
              locked={!!item.levelRequired && item.levelRequired > progression.level}
              onPress={() => choose(item)}
            />
          ))}
        </View>

        <View style={[styles.earnCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.earnIcon, { backgroundColor: colors.surfaceTertiary }]}>
            <Ionicons name="trophy-outline" size={24} color={colors.brand} />
          </View>
          <View style={styles.earnCopy}>
            <Text style={[styles.earnTitle, { color: colors.onSurface }]}>Earn without pressure</Text>
            <Text style={[styles.earnBody, { color: colors.muted }]}>Check-ins, challenges, games, progress moments, and coaching sessions earn coins. Simply opening the app does not.</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", minHeight: 76, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  headerButton: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  headerCopy: { flex: 1, alignItems: "center" },
  headerTitle: { fontFamily: fonts.regular, fontSize: 17, fontWeight: "800" },
  headerSubtitle: { fontFamily: fonts.regular, fontSize: 10, marginTop: 2 },
  wallet: { minWidth: 58, height: 36, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, borderRadius: radius.pill, paddingHorizontal: spacing.sm },
  walletText: { fontFamily: fonts.regular, fontSize: 11, fontWeight: "800" },
  content: { padding: spacing.lg, gap: spacing.lg, maxWidth: 760, width: "100%", alignSelf: "center" },
  notice: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, borderRadius: radius.lg, padding: spacing.lg },
  noticeText: { flex: 1, fontFamily: fonts.regular, fontSize: 11, lineHeight: 17 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { fontFamily: fonts.regular, fontSize: 18, fontWeight: "800" },
  sectionKicker: { fontFamily: fonts.regular, fontSize: 9, fontWeight: "800", letterSpacing: 1, marginBottom: 5 },
  sectionSubtitle: { fontFamily: fonts.regular, fontSize: 11, marginTop: 3 },
  segment: { flexDirection: "row", borderWidth: 1, borderRadius: radius.pill, padding: 4 },
  segmentButton: { flex: 1, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  segmentText: { fontFamily: fonts.regular, fontSize: 11, fontWeight: "800" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  earnCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, boxShadow: "0 8px 22px rgba(17,49,42,.06)", elevation: 2 },
  earnIcon: { width: 48, height: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  earnCopy: { flex: 1 },
  earnTitle: { fontFamily: fonts.regular, fontSize: 14, fontWeight: "800" },
  earnBody: { fontFamily: fonts.regular, fontSize: 10, lineHeight: 16, marginTop: 3 },
});
