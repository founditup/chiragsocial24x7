import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { type Href, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Confetti from "@/src/components/Confetti";
import { FOXY_LEVEL_IMAGES } from "@/src/components/fox/foxyAssets";
import { Button, GlassSurface, IconBadge, SectionHeading } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { useProgression } from "@/src/context/ProgressionContext";
import { useTheme } from "@/src/context/ThemeContext";
import { ECONOMY_ACTIONS, getFoxyEvolution, getQuitDays } from "@/src/features/progression/model";
import { useFreemiumAccess } from "@/src/features/premium/entitlement";
import { elevation, fonts, radius, spacing } from "@/src/theme";
import { storage } from "@/src/utils/storage";

const REWARDS_KEY = "breakc_rewards";
const todayKey = () => new Date().toISOString().slice(0, 10);

const ACCESSORIES = [
  { name: "Clean start", icon: "leaf-outline" as const, requiredXp: 0 },
  { name: "Blue star cap", icon: "baseball-outline" as const, requiredXp: 100 },
  { name: "Teal hoodie", icon: "shirt-outline" as const, requiredXp: 500 },
  { name: "Chain and shades", icon: "glasses-outline" as const, requiredXp: 1500 },
  { name: "Golden cape and aura", icon: "diamond-outline" as const, requiredXp: 5000 },
];
export default function Rewards() {
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const progression = useProgression();
  const access = useFreemiumAccess(user?.id || "local", user?.created_at);
  const [challengeDate, setChallengeDate] = useState<string>();
  const [celebrate, setCelebrate] = useState(false);

  const load = useCallback(async () => {
    const raw = await storage.getItem<string>(REWARDS_KEY, "");
    if (raw) {
      try { setChallengeDate(JSON.parse(raw).challengeDate); } catch { setChallengeDate(undefined); }
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const evolution = getFoxyEvolution(access.hasAccess ? progression.xp : Math.min(progression.xp, 499));
  const level = evolution.level;
  const levelProgress = evolution.progress;
  const challengeComplete = challengeDate === todayKey();
  const unlocked = useMemo(() => ACCESSORIES.filter((item) => item.requiredXp <= progression.xp && (item.requiredXp < 500 || access.hasAccess)), [access.hasAccess, progression.xp]);
  const quitDays = getQuitDays(user?.streak_start || user?.quit_date);

  const claimChallenge = async () => {
    if (challengeComplete) return;
    await storage.setItem(REWARDS_KEY, JSON.stringify({ challengeDate: todayKey() }));
    progression.earn(100, 25);
    setChallengeDate(todayKey());
    setCelebrate(true);
    setTimeout(() => setCelebrate(false), 3200);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    toast.show("Daily challenge complete: +100 XP and +25 coins", "success");
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.surfaceSecondary }]} testID="rewards-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, borderBottomColor: colors.border, backgroundColor: colors.surfaceSecondary }]}>
        <Pressable accessibilityLabel="Go back" onPress={() => router.back()} style={styles.headerButton}><Ionicons name="arrow-back" size={22} color={colors.onSurface} /></Pressable>
        <Text style={[styles.headerTitle, { color: colors.onSurface }]}>Rewards</Text>
        <Pressable accessibilityLabel="Daily check-in" onPress={() => router.push("/daily-checkin" as Href)} style={styles.headerButton}><Ionicons name="calendar-outline" size={22} color={colors.brand} /></Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInDown.duration(380)}>
          <LinearGradient colors={["#146F60", "#245C91"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.levelHero, elevation.high]}>
            <View style={styles.heroTop}>
              <View>
                <Text style={styles.heroKicker}>{evolution.label.toUpperCase()}</Text>
                <Text style={styles.heroTitle}>Level {level}</Text>
              </View>
              <View style={styles.foxBadge}><Image source={FOXY_LEVEL_IMAGES[evolution.level]} style={styles.foxImage} contentFit="cover" contentPosition="top" accessibilityLabel={`Foxy level ${evolution.level}`} /></View>
            </View>
            <View style={styles.progressHeader}><Text style={styles.progressLabel}>{progression.xp.toLocaleString()} total XP</Text><Text style={styles.progressLabel}>{evolution.next ? `${evolution.xpRemaining.toLocaleString()} XP to ${evolution.next.label}` : "Legendary unlocked"}</Text></View>
            <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.max(4, levelProgress * 100)}%` }]} /></View>
            <Text style={styles.heroBody}>Day {quitDays}. {evolution.unlock}. Your fox grows through actions that support your goals, not simply by opening the app.</Text>
          </LinearGradient>
        </Animated.View>

        <View style={styles.balanceRow}>
          <GlassSurface style={styles.balanceCard}>
            <IconBadge name="flash" color={colors.brandSecondary} backgroundColor={colors.surfaceTertiary} />
            <View><Text style={[styles.balanceValue, { color: colors.onSurface }]}>{progression.xp}</Text><Text style={[styles.balanceLabel, { color: colors.muted }]}>Total XP</Text></View>
          </GlassSurface>
          <GlassSurface style={styles.balanceCard}>
            <IconBadge name="ellipse" color={colors.warning} backgroundColor="rgba(207,138,39,0.12)" />
            <View><Text style={[styles.balanceValue, { color: colors.onSurface }]}>{progression.coins}</Text><Text style={[styles.balanceLabel, { color: colors.muted }]}>Coins</Text></View>
          </GlassSurface>
        </View>

        <SectionHeading title="Today's challenge" caption="ONE MEANINGFUL STEP" />
        <GlassSurface style={[styles.challengeCard, { borderColor: challengeComplete ? colors.brand : colors.border }]} testID="daily-challenge-card">
          <View style={styles.challengeTop}>
            <View style={[styles.challengeIcon, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name={challengeComplete ? "checkmark" : "walk-outline"} size={25} color={colors.brand} /></View>
            <View style={styles.challengeCopy}>
              <Text style={[styles.challengeTitle, { color: colors.onSurface }]}>{challengeComplete ? "Challenge complete" : "Take a five-minute reset"}</Text>
              <Text style={[styles.challengeBody, { color: colors.muted }]}>{challengeComplete ? "You chose a supportive pause today. That effort counts." : "Step away from a usual trigger, drink water, and notice what changes."}</Text>
            </View>
          </View>
          <View style={styles.challengeReward}>
            <Text style={[styles.challengeRewardText, { color: colors.brand }]}>+100 XP</Text>
            <Text style={[styles.challengeRewardText, { color: colors.warning }]}>+25 coins</Text>
          </View>
          <Button label={challengeComplete ? "Completed today" : "I completed this"} disabled={challengeComplete} onPress={claimChallenge} />
        </GlassSurface>

        <SectionHeading title="Meaningful actions" caption={`${progression.checkInStreak} DAY STREAK`} />
        <GlassSurface style={styles.actionsCard}>
          {ECONOMY_ACTIONS.map((action, index) => (
            <View key={action.title} style={[styles.actionRow, index < ECONOMY_ACTIONS.length - 1 && { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth }]}> 
              <IconBadge name={action.icon} color={colors.brand} backgroundColor={colors.surfaceTertiary} />
              <View style={styles.actionCopy}><Text style={[styles.actionTitle, { color: colors.onSurface }]}>{action.title}</Text><Text style={[styles.actionDetail, { color: colors.muted }]}>+{action.xp} XP · +{action.coins} coins</Text></View>
            </View>
          ))}
        </GlassSurface>

        <SectionHeading title="Milestone accessories" caption={`${unlocked.length} UNLOCKED`} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.accessoryRail}>
          {ACCESSORIES.map((item) => {
            const isUnlocked = item.requiredXp <= progression.xp;
            return (
              <View key={item.name} style={[styles.accessoryCard, elevation.low, { backgroundColor: colors.card, borderColor: isUnlocked ? colors.brand : colors.border, opacity: isUnlocked ? 1 : 0.58 }]}>
                <View style={[styles.accessoryIcon, { backgroundColor: isUnlocked ? colors.surfaceTertiary : colors.surfaceSecondary }]}><Ionicons name={isUnlocked ? item.icon : "lock-closed-outline"} size={30} color={isUnlocked ? colors.brand : colors.muted} /></View>
                <Text style={[styles.accessoryTitle, { color: colors.onSurface }]} numberOfLines={2}>{item.name}</Text>
                <Text style={[styles.accessoryMeta, { color: isUnlocked ? colors.brand : colors.muted }]}>{isUnlocked ? "Unlocked" : `${item.requiredXp.toLocaleString()} XP`}</Text>
              </View>
            );
          })}
        </ScrollView>

        <Text style={[styles.disclaimer, { color: colors.muted }]}>Rewards celebrate engagement and supportive choices. They are not a measure of health status or a substitute for professional guidance.</Text>
      </ScrollView>
      {celebrate && <Confetti count={28} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { minHeight: 58, paddingHorizontal: spacing.md, paddingBottom: spacing.sm, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: StyleSheet.hairlineWidth },
  headerButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontFamily: fonts.regular, fontSize: 18, fontWeight: "800" },
  content: { width: "100%", maxWidth: 720, alignSelf: "center", padding: spacing.lg, paddingBottom: 80, gap: spacing.lg },
  levelHero: { borderRadius: radius.lg, padding: spacing.xl, overflow: "hidden" },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  heroKicker: { color: "#B7F1E4", fontFamily: fonts.regular, fontSize: 10, fontWeight: "800" },
  heroTitle: { color: "#FFFFFF", fontFamily: fonts.regular, fontSize: 32, lineHeight: 39, fontWeight: "800", marginTop: 2 },
  foxBadge: { width: 72, height: 72, borderRadius: radius.lg, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "rgba(255,255,255,0.28)", overflow: "hidden" },
  foxImage: { width: "100%", height: "100%" },
  progressHeader: { flexDirection: "row", justifyContent: "space-between", marginTop: spacing.xl, marginBottom: spacing.sm },
  progressLabel: { color: "rgba(255,255,255,0.82)", fontFamily: fonts.regular, fontSize: 10, fontWeight: "700" },
  progressTrack: { height: 12, borderRadius: radius.pill, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.20)" },
  progressFill: { height: "100%", borderRadius: radius.pill, backgroundColor: "#A7F3D0" },
  heroBody: { color: "rgba(255,255,255,0.76)", fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, marginTop: spacing.md },
  balanceRow: { flexDirection: "row", gap: spacing.md },
  balanceCard: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md },
  balanceValue: { fontFamily: fonts.regular, fontSize: 21, lineHeight: 25, fontWeight: "800" },
  balanceLabel: { fontFamily: fonts.regular, fontSize: 10, marginTop: 2 },
  challengeCard: { gap: spacing.md },
  challengeTop: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  challengeIcon: { width: 48, height: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  challengeCopy: { flex: 1 },
  challengeTitle: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22, fontWeight: "800" },
  challengeBody: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, marginTop: 3 },
  challengeReward: { flexDirection: "row", gap: spacing.md },
  challengeRewardText: { fontFamily: fonts.regular, fontSize: 12, fontWeight: "800" },
  actionsCard: { paddingVertical: 0 },
  actionRow: { minHeight: 72, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md },
  actionCopy: { flex: 1 },
  actionTitle: { fontFamily: fonts.regular, fontSize: 14, fontWeight: "800" },
  actionDetail: { fontFamily: fonts.regular, fontSize: 11, marginTop: 3 },
  accessoryRail: { gap: spacing.md, paddingBottom: spacing.sm },
  accessoryCard: { width: 132, minHeight: 150, borderWidth: 1, borderRadius: radius.md, padding: spacing.md },
  accessoryIcon: { width: 54, height: 54, borderRadius: radius.md, alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  accessoryTitle: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, fontWeight: "800", minHeight: 36 },
  accessoryMeta: { fontFamily: fonts.regular, fontSize: 10, fontWeight: "800", marginTop: spacing.xs },
  disclaimer: { fontFamily: fonts.regular, fontSize: 10, lineHeight: 15, textAlign: "center", paddingHorizontal: spacing.lg },
});
