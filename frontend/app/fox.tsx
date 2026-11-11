import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { type Href, useRouter } from "expo-router";
import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FoxAccessory, FoxCompanion, FoxMood } from "@/src/components/fox/FoxCompanion";
import { FOXY_LEVEL_IMAGES } from "@/src/components/fox/foxyAssets";
import { useAuth } from "@/src/context/AuthContext";
import { useProgression } from "@/src/context/ProgressionContext";
import { useTheme } from "@/src/context/ThemeContext";
import { buildProgressMilestones, FOXY_LEVELS, getFoxyEvolution, getQuitDays } from "@/src/features/progression/model";
import { useFreemiumAccess } from "@/src/features/premium/entitlement";
import { fonts, radius, spacing } from "@/src/theme";

const MOMENTS: { mood: FoxMood; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { mood: "happy", label: "Checked in", icon: "checkmark-circle" },
  { mood: "excited", label: "Milestone", icon: "sparkles" },
  { mood: "supportive", label: "Craving", icon: "heart" },
  { mood: "empathetic", label: "Fresh start", icon: "refresh-circle" },
];

export default function FoxScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { user } = useAuth();
  const progression = useProgression();
  const access = useFreemiumAccess(user?.id || "local", user?.created_at);
  const [mood, setMood] = useState<FoxMood>("happy");
  const quitDays = getQuitDays(user?.streak_start || user?.quit_date);
  const visibleXp = access.hasAccess ? progression.xp : Math.min(progression.xp, 499);
  const evolution = getFoxyEvolution(visibleXp);
  const milestones = buildProgressMilestones(quitDays).filter((item) => [1, 7, 30, 90, 180, 365].includes(item.day));

  return (
    <View style={[styles.screen, { backgroundColor: colors.surfaceSecondary }]} testID="fox-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, backgroundColor: colors.surfaceSecondary, borderBottomColor: colors.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={[styles.headerTitle, { color: colors.onSurface }]}>Companion studio</Text>
          <Text style={[styles.headerSubtitle, { color: colors.muted }]}>A familiar face for every kind of day</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Open fox marketplace" onPress={() => router.push("/marketplace" as Href)} style={[styles.headerButton, { backgroundColor: colors.surfaceTertiary }]}>
          <Ionicons name="storefront-outline" size={20} color={colors.brand} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 80 }]} showsVerticalScrollIndicator={false}>
        <FoxCompanion totalXp={visibleXp} coins={progression.coins} days={quitDays} mood={mood} accessories={progression.equippedAccessory ? [progression.equippedAccessory as FoxAccessory] : []} />
        {!access.loading && !access.hasAccess && progression.xp >= 500 ? <Pressable accessibilityRole="button" onPress={() => router.push("/premium")} style={[styles.note, { backgroundColor: colors.surfaceTertiary }]} testID="fox-premium"><Ionicons name="lock-closed-outline" size={19} color={colors.brand} /><Text style={[styles.noteText, { color: colors.onSurfaceSecondary }]}>Your XP is safe. Foxy levels 3 and above unlock with Premium. See Premium</Text></Pressable> : null}

        <View style={[styles.evolutionCard, { backgroundColor: colors.surfaceTertiary, borderColor: colors.border }]}> 
          <View style={[styles.evolutionIcon, { backgroundColor: colors.brand }]}><Ionicons name={evolution.level === 5 ? "diamond" : evolution.level >= 3 ? "ribbon" : evolution.level === 2 ? "baseball" : "leaf"} size={22} color={colors.onBrand} /></View>
          <View style={styles.marketCopy}><Text style={[styles.marketTitle, { color: colors.onSurface }]}>Level {evolution.level} · {evolution.label}</Text><Text style={[styles.marketBody, { color: colors.muted }]}>{evolution.unlock}. {evolution.next ? `${evolution.xpRemaining.toLocaleString()} XP to ${evolution.next.label}.` : "The legendary evolution is complete."}</Text></View>
        </View>

        <View>
          <Text style={[styles.sectionKicker, { color: colors.brand }]}>FIVE EVOLUTIONS</Text>
          <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Meet every version of Foxy</Text>
          <Text style={[styles.sectionBody, { color: colors.muted }]}>Meaningful actions earn XP. Each stage stays unlocked once you reach it.</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.levelRow}>
          {FOXY_LEVELS.map((item) => {
            const unlocked = progression.xp >= item.minXp && (item.level < 3 || access.hasAccess);
            const current = evolution.level === item.level;
            return (
              <View key={item.level} style={[styles.levelCard, { backgroundColor: colors.card, borderColor: current ? colors.brand : colors.border }, !unlocked && styles.levelLocked]}>
                <Image source={FOXY_LEVEL_IMAGES[item.level]} style={styles.levelImage} contentFit="cover" contentPosition="top" accessibilityLabel={`Foxy level ${item.level}, ${item.label}`} />
                <View style={styles.levelBody}>
                  <View style={styles.levelTitleRow}><Text style={[styles.levelTitle, { color: colors.onSurface }]}>Level {item.level}</Text><Ionicons name={unlocked ? "checkmark-circle" : "lock-closed"} size={16} color={unlocked ? colors.success : colors.muted} /></View>
                  <Text style={[styles.levelName, { color: colors.brand }]}>{item.label}</Text>
                  <Text style={[styles.levelUnlock, { color: colors.muted }]}>{item.minXp.toLocaleString()} XP · {item.level >= 3 ? "Premium" : item.unlock}</Text>
                </View>
              </View>
            );
          })}
        </ScrollView>

        <View>
          <Text style={[styles.sectionKicker, { color: colors.brand }]}>EMOTIONAL RANGE</Text>
          <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>A response that meets the moment</Text>
          <Text style={[styles.sectionBody, { color: colors.muted }]}>Preview how your companion responds without pressure or judgment.</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.moodRow}>
          {MOMENTS.map((item) => {
            const active = mood === item.mood;
            return (
              <Pressable
                key={item.mood}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setMood(item.mood)}
                style={({ pressed }) => [styles.moodChip, { backgroundColor: active ? colors.brand : colors.card, borderColor: active ? colors.brand : colors.border }, pressed && styles.pressed]}
              >
                <Ionicons name={item.icon} size={16} color={active ? colors.onBrand : colors.brand} />
                <Text style={[styles.moodLabel, { color: active ? colors.onBrand : colors.onSurface }]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={[styles.marketBanner, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.marketIcon, { backgroundColor: colors.surfaceTertiary }]}>
            <Ionicons name="shirt-outline" size={24} color={colors.brand} />
          </View>
          <View style={styles.marketCopy}>
            <Text style={[styles.marketTitle, { color: colors.onSurface }]}>Make Buddy yours</Text>
            <Text style={[styles.marketBody, { color: colors.muted }]}>Use earned coins for everyday styles. Premium cosmetics are always optional.</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Browse fox cosmetics" onPress={() => router.push("/marketplace" as Href)} style={[styles.marketButton, { backgroundColor: colors.brand }]}>
            <Ionicons name="arrow-forward" size={18} color={colors.onBrand} />
          </Pressable>
        </View>

        <View>
          <Text style={[styles.sectionKicker, { color: colors.brand }]}>YOUR SHARED STORY</Text>
          <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Evolution path</Text>
          <Text style={[styles.sectionBody, { color: colors.muted }]}>Milestones celebrate your progress. A difficult day never takes these moments away.</Text>
        </View>
        <View style={[styles.timeline, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {milestones.map((item, index) => {
            const reached = item.state === "completed";
            const current = item.state === "current";
            return (
            <View key={item.day} style={styles.milestoneRow}>
              <View style={styles.rail}>
                <View style={[styles.milestoneDot, { backgroundColor: reached ? colors.brand : current ? colors.brandSecondary : colors.surfaceTertiary, borderColor: reached ? colors.brand : current ? colors.brandSecondary : colors.border }]}> 
                  <Ionicons name={reached ? "checkmark" : current ? "sparkles" : "lock-closed-outline"} size={15} color={reached || current ? colors.onBrand : colors.muted} />
                </View>
                {index < milestones.length - 1 ? <View style={[styles.line, { backgroundColor: reached ? colors.brand : colors.border }]} /> : null}
              </View>
              <View style={styles.milestoneCopy}>
                <Text style={[styles.milestoneDay, { color: reached ? colors.brand : current ? colors.brandSecondary : colors.muted }]}>{item.label.toUpperCase()}</Text>
                <Text style={[styles.milestoneLabel, { color: colors.onSurface }]}>{item.title}</Text>
                {current ? <Text style={[styles.milestoneMeta, { color: colors.muted }]}>{item.daysRemaining} days to this evolution moment</Text> : null}
              </View>
              <Ionicons name={reached ? "checkmark-circle" : current ? "time-outline" : "lock-closed-outline"} size={18} color={reached ? colors.success : current ? colors.brandSecondary : colors.muted} />
            </View>
          );})}
        </View>

        <View style={[styles.note, { backgroundColor: colors.surfaceTertiary }]}>
          <Ionicons name="heart-outline" size={19} color={colors.brand} />
          <Text style={[styles.noteText, { color: colors.onSurfaceSecondary }]}>Buddy is here for encouragement, not judgment. Progress can be imperfect and still be real.</Text>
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
  content: { padding: spacing.lg, gap: spacing.lg, maxWidth: 760, width: "100%", alignSelf: "center" },
  sectionTitle: { fontFamily: fonts.regular, fontSize: 18, fontWeight: "800" },
  sectionKicker: { fontFamily: fonts.regular, fontSize: 9, fontWeight: "800", letterSpacing: 1, marginBottom: 5 },
  sectionBody: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, marginTop: spacing.xs },
  moodRow: { gap: spacing.sm, paddingRight: spacing.lg },
  levelRow: { gap: spacing.md, paddingRight: spacing.lg },
  levelCard: { width: 184, overflow: "hidden", borderWidth: 2, borderRadius: radius.lg, boxShadow: "0 8px 22px rgba(17,49,42,.08)", elevation: 3 },
  levelLocked: { opacity: 0.58 },
  levelImage: { width: "100%", height: 150, backgroundColor: "#FFFFFF" },
  levelBody: { padding: spacing.md },
  levelTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  levelTitle: { fontFamily: fonts.regular, fontSize: 12, fontWeight: "800" },
  levelName: { fontFamily: fonts.regular, fontSize: 16, fontWeight: "900", marginTop: 3 },
  levelUnlock: { fontFamily: fonts.regular, fontSize: 10, lineHeight: 15, marginTop: 4 },
  moodChip: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 7, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: spacing.lg, boxShadow: "0 5px 12px rgba(17,49,42,.06)", elevation: 2 },
  moodLabel: { fontFamily: fonts.regular, fontSize: 11, fontWeight: "800" },
  pressed: { transform: [{ translateY: 1 }], opacity: 0.92 },
  marketBanner: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, boxShadow: "0 10px 26px rgba(19,35,31,.08)", elevation: 3 },
  marketIcon: { width: 48, height: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  marketCopy: { flex: 1 },
  marketTitle: { fontFamily: fonts.regular, fontSize: 14, fontWeight: "800" },
  marketBody: { fontFamily: fonts.regular, fontSize: 10, lineHeight: 15, marginTop: 2 },
  marketButton: { width: 42, height: 42, borderRadius: radius.md, alignItems: "center", justifyContent: "center", borderBottomWidth: 3, borderColor: "rgba(0,0,0,0.12)" },
  evolutionCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg },
  evolutionIcon: { width: 46, height: 46, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  timeline: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, gap: 0, boxShadow: "0 8px 22px rgba(17,49,42,.06)", elevation: 2 },
  milestoneRow: { minHeight: 68, flexDirection: "row", alignItems: "flex-start" },
  rail: { width: 42, alignItems: "center", alignSelf: "stretch" },
  milestoneDot: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center", zIndex: 2 },
  line: { width: 2, flex: 1 },
  milestoneCopy: { flex: 1, paddingTop: 2 },
  milestoneDay: { fontFamily: fonts.regular, fontSize: 9, fontWeight: "800", letterSpacing: 0.7 },
  milestoneLabel: { fontFamily: fonts.regular, fontSize: 13, fontWeight: "700", marginTop: 3 },
  milestoneMeta: { fontFamily: fonts.regular, fontSize: 10, marginTop: 3 },
  note: { flexDirection: "row", gap: spacing.md, alignItems: "flex-start", borderRadius: radius.md, padding: spacing.lg },
  noteText: { flex: 1, fontFamily: fonts.regular, fontSize: 12, lineHeight: 18 },
});
