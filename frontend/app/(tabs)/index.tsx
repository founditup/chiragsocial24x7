import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiGet } from "@/src/api/client";
import Confetti from "@/src/components/Confetti";
import { FoxCompanion } from "@/src/components/fox/FoxCompanion";
import ProgressRing from "@/src/components/ProgressRing";
import { useToast } from "@/src/components/Toast";
import { ScreenHeading, SectionHeading } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { useProgression } from "@/src/context/ProgressionContext";
import { useTheme } from "@/src/context/ThemeContext";
import { journeyDays, loadJourneys } from "@/src/domain/journeys";
import { recoveryContent, recoveryTrack } from "@/src/domain/recovery-track";
import { buildProgressMilestones, getFoxyEvolution } from "@/src/features/progression/model";
import { useFreemiumAccess } from "@/src/features/premium/entitlement";
import { supabase } from "@/src/lib/supabase";
import { fonts, radius, spacing } from "@/src/theme";
import { formatCurrency } from "@/src/utils/currency";
import { storage } from "@/src/utils/storage";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

function safeIconName(value: unknown, fallback: IoniconName): IoniconName {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(Ionicons.glyphMap, value)
    ? value as IoniconName
    : fallback;
}

const MOOD_ICONS: IoniconName[] = ["rainy-outline", "cloud-outline", "partly-sunny-outline", "sunny-outline", "sparkles-outline"];

export default function Home() {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const progression = useProgression();
  const access = useFreemiumAccess(user?.id || "local", user?.created_at);

  const [dash, setDash] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [celebrate, setCelebrate] = useState(false);
  const [foxyLevelUp, setFoxyLevelUp] = useState(false);
  const [unread, setUnread] = useState(0);
  const [currentGoal, setCurrentGoal] = useState<any>(null);
  const [activeStart, setActiveStart] = useState<string | null>(null);
  const activeTrack = recoveryTrack(user?.quit_types);
  const trackContent = recoveryContent(user?.quit_types);

  const load = useCallback(async () => {
    const journeys = await loadJourneys(user?.id || "local", user?.streak_start || user?.quit_date);
    setActiveStart(journeys.journeys[activeTrack].startedAt);
    try {
      const [d, n, goals] = await Promise.all([
        apiGet("/dashboard"),
        apiGet("/notifications").catch(() => ({ unread: 0 })),
        apiGet("/goals").catch(() => ({ items: [] })),
      ]);
      setDash(d);
      setUnread(n.unread || 0);
      setCurrentGoal(goals.items?.[0] || null);
      const cm = d.current_milestone;
      if (cm) {
        const last = await storage.getItem<number>("qb_last_milestone_days", 0);
        if ((last ?? 0) < cm.days) {
          await storage.setItem("qb_last_milestone_days", cm.days);
          setCelebrate(true);
          toast.show(`Milestone unlocked: ${cm.title}!`, "success");
          setTimeout(() => setCelebrate(false), 3800);
        }
      }
    } catch {
      // silent
    }
  }, [activeTrack, toast, user?.id, user?.quit_date, user?.streak_start]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useFocusEffect(useCallback(() => {
    if (!user?.id || access.loading || access.isPremium || access.day < 8) return;
    let active = true;
    const key = `breaksy.premium-intro.v1:${user.id}`;
    void (async () => {
      const shown = await storage.getItem<boolean>(key, false);
      if (!active || shown) return;
      await storage.setItem(key, true);
      if (active) router.push("/premium");
    })().catch(() => undefined);
    return () => { active = false; };
  }, [access.day, access.isPremium, access.loading, router, user?.id]));

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const refreshUnread = async () => {
      try {
        const notifications = await apiGet("/notifications");
        if (active) setUnread(notifications.unread || 0);
      } catch {
        // The focus refresh and polling fallback will retry transient failures.
      }
    };
    const channel = supabase
      .channel(`home-notifications:${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "qb_notifications", filter: `user_id=eq.${user.id}` },
        () => { void refreshUnread(); },
      )
      .subscribe();
    const fallback = setInterval(() => { void refreshUnread(); }, 15000);
    return () => {
      active = false;
      clearInterval(fallback);
      void supabase.removeChannel(channel);
    };
  }, [user?.id]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const visibleFoxyXp = access.hasAccess ? progression.xp : Math.min(progression.xp, 499);
  const foxy = useMemo(() => getFoxyEvolution(visibleFoxyXp), [visibleFoxyXp]);
  useEffect(() => {
    if (!progression.ready || !user?.id) return;
    let active = true;
    const key = `breaksy.foxy-level:${user.id}`;
    void storage.getItem<number>(key, foxy.level).then(async (previous) => {
      if (!active) return;
      await storage.setItem(key, foxy.level);
      if ((previous ?? foxy.level) >= foxy.level) return;
      setFoxyLevelUp(true);
      setCelebrate(true);
      toast.show(`FOXY LEVELED UP! Level ${foxy.level} ${foxy.label} unlocked.`, "success");
      setTimeout(() => { if (active) { setFoxyLevelUp(false); setCelebrate(false); } }, 4200);
    });
    return () => { active = false; };
  }, [foxy.label, foxy.level, progression.ready, toast, user?.id]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const streakStart = activeStart ? new Date(activeStart).getTime() : null;
  const totalSec = streakStart ? Math.max(0, Math.floor((now - streakStart) / 1000)) : 0;
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  const lifeHours = Math.floor((dash?.life_regained_minutes || 0) / 60);
  const panicLabel = trackContent.urgeAction;
  const localMilestones = useMemo(() => buildProgressMilestones(days), [days]);
  const localNext = localMilestones.find((item) => item.state === "current");
  const nm = localNext ? { title: localNext.title, days_left: localNext.daysRemaining, progress: localNext.progress, icon: "trophy" } : dash?.next_milestone;
  const moneySaved = dash?.money_saved ?? Math.max(0, (user?.cost_per_day || 0) * journeyDays(activeStart ? { kind: activeTrack, startedAt: activeStart, history: [] } : null));
  const moneyLabel = formatCurrency(moneySaved, user?.currency_code || "INR", user?.country_code);

  const card = { backgroundColor: colors.card, borderColor: colors.border };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} testID="home-dashboard">
      <ScrollView
        accessibilityLabel="Recovery dashboard"
        contentContainerStyle={{ paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.lg, paddingBottom: 200 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.brandBar}>
            <View style={styles.brandIdentity}>
              <Image source={require("../../assets/images/icon.png")} style={styles.brandLogo} contentFit="cover" accessibilityLabel="Breaksy logo" />
              <Text style={[styles.brandName, { color: colors.onSurface }]}>Breaksy</Text>
            </View>
            <View style={styles.headerActions}>
              <Pressable testID="home-notifications-btn" onPress={() => router.push("/notifications")} style={styles.iconButton} accessibilityRole="button" accessibilityLabel={unread ? `${unread} unread notifications` : "Notifications"} accessibilityHint="Opens your notifications">
                <Ionicons name="notifications-outline" size={22} color={colors.onSurface} />
                {unread > 0 && <View style={[styles.bellBadge, { backgroundColor: colors.error }]}><Text style={styles.bellBadgeText}>{unread > 9 ? "9+" : unread}</Text></View>}
              </Pressable>
              <Pressable testID="home-avatar-btn" onPress={() => router.push("/(tabs)/profile")} style={styles.avatarButton} accessibilityRole="button" accessibilityLabel="Open your profile">
                {user?.avatar ? <Image source={{ uri: user.avatar }} style={styles.avatar} /> : <View style={[styles.avatar, { backgroundColor: colors.surfaceTertiary, alignItems: "center", justifyContent: "center" }]}><Ionicons name="person" size={21} color={colors.brand} /></View>}
              </Pressable>
            </View>
          </View>
          <ScreenHeading
            eyebrow={`${trackContent.label} recovery today`}
            title={user?.display_name || "Friend"}
            subtitle={days > 0 ? `${days} ${days === 1 ? "day" : "days"} stronger` : "Your fresh start is underway"}
          />
        </View>

        {!access.loading && !access.isPremium && (access.day === 3 || access.day === 6 || access.day >= 8) && (
          <Pressable accessibilityRole="button" onPress={() => router.push("/premium")} style={[styles.milestoneCard, card]} testID="home-trial-notice">
            <Ionicons name="sparkles-outline" size={20} color={colors.brand} />
            <Text style={[styles.milestoneText, { color: colors.onSurface }]}>{access.day >= 8 ? "Your free week has ended. See what Premium unlocks." : access.day === 3 ? "4 days of free Foxy left" : "Tomorrow Foxy goes to sleep... Keep him awake?"}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.brand} />
          </Pressable>
        )}

        {/* Streak hero */}
        <Animated.View entering={FadeInDown.duration(400)}>
          <View style={styles.heroCard}>
            <Image source={require("../../assets/images/illustrations/recovery-buddies.jpg")} contentFit="cover" contentPosition="center" style={[StyleSheet.absoluteFill, styles.heroImage]} />
            <LinearGradient colors={["rgba(4,25,28,0.62)", "rgba(4,25,28,0.92)"]} start={{ x: 0.2, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
            <Pressable
              testID="panic-button"
              style={styles.panicBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                router.push("/panic");
              }}
              accessibilityRole="button"
              accessibilityLabel={panicLabel}
              accessibilityHint="Opens immediate craving support"
            >
              <Ionicons name="hand-left" size={19} color="#fff" />
            </Pressable>
            <Pressable testID="share-streak-btn" style={styles.heroShareBtn} onPress={() => router.push("/share")} accessibilityRole="button" accessibilityLabel="Share your streak">
              <Ionicons name="share-social" size={16} color="rgba(255,255,255,0.9)" />
            </Pressable>
            <View style={{ flex: 1 }}>
              <View style={styles.streakBadge}>
                <Ionicons name="flame" size={16} color="#FB923C" />
                <Text style={styles.streakBadgeText}>CURRENT STREAK</Text>
              </View>
              <Text style={styles.heroDays} testID="home-streak-days">{days}</Text>
              <Text style={styles.heroDaysLabel}>{days === 1 ? "day" : "days"} {trackContent.freedomLabel}</Text>
              <Text style={styles.heroTimer} testID="home-streak-timer">
                {pad(hours)}h : {pad(mins)}m : {pad(secs)}s
              </Text>
            </View>
            <ProgressRing size={110} strokeWidth={10} progress={nm?.progress || 0} color="#FB923C" trackColor="rgba(255,255,255,0.15)">
              <View style={{ alignItems: "center" }}>
                <Ionicons name={safeIconName(nm?.icon, "trophy")} size={22} color="#FB923C" />
                <Text style={styles.ringLabel}>{nm ? `${Math.ceil(nm.days_left)}d left` : ""}</Text>
              </View>
            </ProgressRing>
          </View>
        </Animated.View>

        {/* Next milestone */}
        {nm && (
          <Animated.View entering={FadeInDown.delay(80).duration(400)} style={[styles.milestoneCard, card]}>
            <Ionicons name="rocket-outline" size={18} color={colors.brandSecondary} />
            <Text style={[styles.milestoneText, { color: colors.onSurfaceSecondary }]} testID="home-next-milestone">
              Next milestone: <Text style={{ fontWeight: "800", color: colors.onSurface }}>{nm.title}</Text>
            </Text>
          </Animated.View>
        )}

        <View style={styles.sectionGap}><SectionHeading title="Meet your companion" caption="Grows with meaningful actions" /></View>
        <Pressable testID="home-fox-card" onPress={() => router.push("/fox")} accessibilityRole="button" accessibilityLabel="Open your fox companion">
          <FoxCompanion
            compact
            totalXp={visibleFoxyXp}
            coins={progression.coins}
            days={Math.max(1, days)}
            mood="happy"
            accessories={[progression.equippedAccessory as any]}
          />
        </Pressable>

        <View style={styles.sectionGap}><SectionHeading title="Today with Breaksy" caption="Small actions, steady momentum" /></View>
        <View style={styles.dailyGrid}>
          {[
            { route: "/daily-checkin", icon: "checkbox-outline", title: "Check in", tint: colors.brand },
            { route: "/selfies", icon: "camera-outline", title: "Private selfie", tint: colors.brandSecondary },
            { route: "/games", icon: "game-controller-outline", title: "Play a reset", tint: colors.streak },
            { route: "/rewards", icon: "gift-outline", title: "Rewards", tint: colors.success },
          ].map((item) => (
            <Pressable key={item.route} testID={`home-${item.route.slice(1)}`} style={[styles.dailyAction, card]} onPress={() => router.push(item.route as any)} accessibilityRole="button" accessibilityLabel={item.title}>
              <View style={[styles.dailyIcon, { backgroundColor: `${item.tint}18` }]}><Ionicons name={item.icon as any} size={22} color={item.tint} /></View>
              <Text style={[styles.dailyTitle, { color: colors.onSurface }]}>{item.title}</Text>
              <Ionicons name="arrow-forward" size={15} color={colors.muted} />
            </Pressable>
          ))}
        </View>

        <View style={styles.sectionGap}><SectionHeading title="Your progress" caption="Live from your journey" /></View>
        {/* Bento grid */}
        <Animated.View entering={FadeInDown.delay(140).duration(400)} style={styles.grid}>
          <Pressable testID="home-money-tile" style={[styles.tile, card]} onPress={() => router.push("/money")} accessibilityRole="button" accessibilityLabel={`Money saved: ${moneyLabel}`} accessibilityHint="Opens money goals">
            <View style={[styles.tileIcon, { backgroundColor: "rgba(34,197,94,0.12)" }]}>
              <Ionicons name="wallet" size={20} color={colors.brand} />
            </View>
            <Text style={[styles.tileValue, { color: colors.onSurface }]}>{moneyLabel}</Text>
            <Text style={[styles.tileLabel, { color: colors.muted }]}>Money Saved</Text>
          </Pressable>
          <View style={[styles.tile, card]} testID="home-life-tile" accessibilityLabel={`${lifeHours} hours of life regained`}>
            <View style={[styles.tileIcon, { backgroundColor: "rgba(56,189,248,0.12)" }]}>
              <Ionicons name="heart" size={20} color={colors.brandSecondary} />
            </View>
            <Text style={[styles.tileValue, { color: colors.onSurface }]}>{lifeHours}h</Text>
            <Text style={[styles.tileLabel, { color: colors.muted }]}>Life Regained</Text>
          </View>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(200).duration(400)} style={styles.grid}>
          <Pressable testID="home-cravings-tile" style={[styles.tile, card]} onPress={() => router.push("/craving")} accessibilityRole="button" accessibilityLabel={`${dash?.cravings_defeated ?? 0} cravings defeated`} accessibilityHint="Opens craving support">
            <View style={[styles.tileIcon, { backgroundColor: "rgba(249,115,22,0.12)" }]}>
              <Ionicons name="shield-checkmark" size={20} color={colors.streak} />
            </View>
            <Text style={[styles.tileValue, { color: colors.onSurface }]}>{dash?.cravings_defeated ?? 0}</Text>
            <Text style={[styles.tileLabel, { color: colors.muted }]}>Cravings Defeated</Text>
          </Pressable>
          <Pressable testID="home-mood-tile" style={[styles.tile, card]} onPress={() => router.push("/journal")} accessibilityRole="button" accessibilityLabel={`Today's mood: ${dash?.mood ? "recorded" : "not recorded"}`} accessibilityHint="Opens your journal">
            <View style={[styles.tileIcon, { backgroundColor: "rgba(16,185,129,0.12)" }]}>
              <Ionicons name="happy" size={20} color={colors.success} />
            </View>
            <View style={styles.moodValue}>
              <Ionicons name={dash?.mood ? MOOD_ICONS[Math.max(0, Math.min(4, dash.mood - 1))] : "remove-circle-outline"} size={30} color={dash?.mood ? colors.success : colors.muted} />
            </View>
            <Text style={[styles.tileLabel, { color: colors.muted }]}>{"Today's Mood"}</Text>
          </Pressable>
        </Animated.View>

        {/* Health status */}
        {dash?.current_health && (
          <Animated.View entering={FadeInDown.delay(260).duration(400)} style={[styles.healthCard, card]}>
            <View style={[styles.tileIcon, { backgroundColor: "rgba(34,197,94,0.12)" }]}>
              <Ionicons name="pulse" size={20} color={colors.brand} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.healthTitle, { color: colors.onSurface }]} testID="home-health-status">{dash.current_health.title}</Text>
              <Text style={[styles.healthDesc, { color: colors.muted }]} numberOfLines={2}>
                {dash.upcoming_health ? `Next: ${dash.upcoming_health.title} (${dash.upcoming_health.label})` : dash.current_health.desc}
              </Text>
            </View>
            <Pressable testID="home-timeline-link" onPress={() => router.push("/(tabs)/journey")} style={styles.timelineButton} accessibilityRole="button" accessibilityLabel="Open health timeline">
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </Pressable>
          </Animated.View>
        )}

        {currentGoal && (
          <Pressable
            testID="home-current-goal"
            style={[styles.goalCard, card]}
            onPress={() => router.push("/money")}
            accessibilityRole="button"
            accessibilityLabel={`${currentGoal.title}, ${Math.round((currentGoal.progress || 0) * 100)} percent funded`}
          >
            <View style={[styles.tileIcon, { backgroundColor: "rgba(245,158,11,0.14)" }]}> 
              <Ionicons name={safeIconName(currentGoal.icon, "flag")} size={20} color="#D97706" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.goalEyebrow, { color: colors.muted }]}>CURRENT SAVINGS GOAL</Text>
              <Text style={[styles.healthTitle, { color: colors.onSurface }]}>{currentGoal.title}</Text>
              <View style={[styles.goalTrack, { backgroundColor: colors.surfaceTertiary }]}>
                <View style={[styles.goalFill, { width: `${Math.max(3, Math.round((currentGoal.progress || 0) * 100))}%`, backgroundColor: colors.brand }]} />
              </View>
            </View>
            <Text style={[styles.goalPercent, { color: colors.brand }]}>{Math.round((currentGoal.progress || 0) * 100)}%</Text>
          </Pressable>
        )}

        {/* Quote */}
        <Animated.View entering={FadeInDown.delay(320).duration(400)}>
          <LinearGradient
            colors={isDark ? ["#134E4A", "#0C4A6E"] : ["#DCFCE7", "#E0F2FE"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.quoteCard}
          >
            <Ionicons name="sparkles" size={18} color={isDark ? "#5EEAD4" : "#0D9488"} />
            <Text style={[styles.quoteText, { color: isDark ? "#F0FDFA" : "#134E4A" }]} testID="home-daily-quote">
              {`“${dash?.quote || "Every day you don't quit yourself, you quit the addiction."}”`}
            </Text>
          </LinearGradient>
        </Animated.View>

        <View style={styles.sectionGap}><SectionHeading title="Support tools" caption="Here when you need them" /></View>
        <Pressable
          testID="quick-action-coach"
          style={[styles.coachCard, { backgroundColor: isDark ? "#102F2B" : "#E9F8F3", borderColor: colors.border }]}
          onPress={() => router.push("/coach")}
          accessibilityRole="button"
          accessibilityLabel="Talk with your quit coach"
        >
          <View style={[styles.coachIcon, { backgroundColor: colors.brand }]}>
            <Ionicons name="chatbubbles" size={22} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.coachTitle, { color: colors.onSurface }]}>Talk it through with your coach</Text>
            <Text style={[styles.coachCaption, { color: colors.muted }]}>Private, supportive guidance shaped by your journey</Text>
          </View>
          <Ionicons name="arrow-forward" size={19} color={colors.brand} />
        </Pressable>
        {/* Quick actions */}
        <Animated.View entering={FadeInDown.delay(380).duration(400)} style={styles.actionsRow}>
          <Pressable testID="quick-action-craving" style={[styles.actionBtn, card]} onPress={() => router.push("/craving")} accessibilityRole="button" accessibilityLabel="Log a craving">
            <Ionicons name="add-circle" size={22} color={colors.streak} />
            <Text style={[styles.actionText, { color: colors.onSurface }]}>Log Craving</Text>
          </Pressable>
          <Pressable testID="quick-action-journal" style={[styles.actionBtn, card]} onPress={() => router.push("/journal")} accessibilityRole="button" accessibilityLabel="Open journal">
            <Ionicons name="book" size={22} color={colors.brandSecondary} />
            <Text style={[styles.actionText, { color: colors.onSurface }]}>Journal</Text>
          </Pressable>
          <Pressable testID="quick-action-meditate" style={[styles.actionBtn, card]} onPress={() => router.push({ pathname: "/panic", params: { mode: "meditate" } })} accessibilityRole="button" accessibilityLabel="Start a meditation">
            <Ionicons name="flower" size={22} color={colors.brand} />
            <Text style={[styles.actionText, { color: colors.onSurface }]}>Meditate</Text>
          </Pressable>
          <Pressable testID="quick-action-stats" style={[styles.actionBtn, card]} onPress={() => router.push("/stats")} accessibilityRole="button" accessibilityLabel="Open recovery statistics">
            <Ionicons name="stats-chart" size={22} color={colors.success} />
            <Text style={[styles.actionText, { color: colors.onSurface }]}>Stats</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>

      {foxyLevelUp && (
        <Animated.View entering={FadeInDown.duration(320)} style={[styles.levelUpBanner, { top: insets.top + spacing.md }]}>
          <Ionicons name="sparkles" size={20} color="#7C5200" />
          <View style={{ flex: 1 }}><Text style={styles.levelUpTitle}>FOXY LEVELED UP!</Text><Text style={styles.levelUpCopy}>Level {foxy.level} · {foxy.label} · {foxy.unlock}</Text></View>
        </Animated.View>
      )}
      {celebrate && <Confetti />}

    </View>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: spacing.lg },
  brandBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.md },
  brandIdentity: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  brandLogo: { width: 38, height: 38, borderRadius: 11 },
  brandName: { fontFamily: fonts.regular, fontSize: 18, fontWeight: "900" },
  headerActions: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  levelUpBanner: { position: "absolute", left: spacing.lg, right: spacing.lg, zIndex: 20, flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: "#FFF1B8", borderWidth: 1, borderColor: "#F3C654", boxShadow: "0 12px 28px rgba(82,53,0,.18)", elevation: 8 },
  levelUpTitle: { color: "#5D3C00", fontFamily: fonts.regular, fontSize: 13, fontWeight: "900" },
  levelUpCopy: { color: "#7C5200", fontFamily: fonts.regular, fontSize: 10, fontWeight: "700", marginTop: 2 },
  sectionGap: { marginTop: spacing.xl, marginBottom: -spacing.xs },
  greeting: { fontSize: 13, fontFamily: fonts.regular, fontWeight: "600" },
  name: { fontSize: 24, fontWeight: "800", fontFamily: fonts.regular },
  iconButton: { width: 42, height: 42, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.86)", borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(80,120,115,0.18)", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  bellBadge: { position: "absolute", right: 1, top: 1, minWidth: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  bellBadgeText: { color: "#fff", fontSize: 10, fontWeight: "800", fontFamily: fonts.regular },
  avatarButton: { borderRadius: radius.md, overflow: "hidden" },
  avatar: { width: 42, height: 42, borderRadius: radius.md },
  heroCard: { borderRadius: radius.lg, padding: spacing.xl, minHeight: 238, flexDirection: "row", alignItems: "flex-end", gap: spacing.lg, overflow: "hidden", backgroundColor: "rgba(3,24,38,0.54)", borderWidth: 1, borderColor: "rgba(255,255,255,0.38)", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  heroImage: { opacity: 0.92 },
  heroShareBtn: { position: "absolute", right: spacing.sm, top: spacing.sm, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.12)", zIndex: 2 },
  streakBadge: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: spacing.sm },
  streakBadgeText: { color: "#FB923C", fontSize: 11, fontWeight: "800", letterSpacing: 1, fontFamily: fonts.regular },
  heroDays: { color: "#fff", fontSize: 56, fontWeight: "800", fontFamily: fonts.regular, lineHeight: 60 },
  heroDaysLabel: { color: "rgba(255,255,255,0.7)", fontSize: 14, fontFamily: fonts.regular, marginBottom: spacing.sm },
  heroTimer: { color: "#FB923C", fontSize: 16, fontWeight: "700", fontFamily: fonts.regular, fontVariant: ["tabular-nums"] },
  ringLabel: { color: "rgba(255,255,255,0.8)", fontSize: 11, fontWeight: "700", fontFamily: fonts.regular, marginTop: 2 },
  milestoneCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  milestoneText: { fontSize: 13, fontFamily: fonts.regular, flex: 1 },
  grid: { flexDirection: "row", gap: spacing.md, marginTop: spacing.md },
  tile: { flex: 1, minHeight: 132, borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, gap: 6, justifyContent: "center", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  tileIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  tileValue: { fontSize: 22, fontWeight: "800", fontFamily: fonts.regular },
  moodValue: { minHeight: 30, justifyContent: "center" },
  tileLabel: { fontSize: 12, fontFamily: fonts.regular, fontWeight: "600" },
  healthCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.md, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  timelineButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  healthTitle: { fontSize: 14, fontWeight: "700", fontFamily: fonts.regular },
  healthDesc: { fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
  goalCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.md, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3 },
  goalEyebrow: { fontSize: 9, fontWeight: "800", fontFamily: fonts.regular, letterSpacing: 0.8, marginBottom: 3 },
  goalTrack: { height: 6, borderRadius: 3, overflow: "hidden", marginTop: spacing.sm },
  goalFill: { height: 6, borderRadius: 3 },
  goalPercent: { fontSize: 14, fontWeight: "800", fontFamily: fonts.regular },
  quoteCard: { marginTop: spacing.md, padding: spacing.xl, borderRadius: radius.lg, gap: spacing.sm },
  quoteText: { fontSize: 15, fontWeight: "600", fontFamily: fonts.regular, lineHeight: 22, fontStyle: "italic" },
  actionsRow: { flexDirection: "row", gap: spacing.md, marginTop: spacing.md },
  coachCard: { minHeight: 88, flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.md, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3 },
  coachIcon: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  coachTitle: { fontSize: 14, fontWeight: "800", fontFamily: fonts.regular },
  coachCaption: { fontSize: 11, lineHeight: 16, fontFamily: fonts.regular, marginTop: 2 },
  dailyGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, marginTop: spacing.md },
  dailyAction: { width: "48%", minHeight: 72, flexGrow: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3 },
  dailyIcon: { width: 38, height: 38, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  dailyTitle: { flex: 1, fontSize: 12, fontWeight: "800", fontFamily: fonts.regular },
  actionBtn: { flex: 1, minHeight: 94, alignItems: "center", justifyContent: "center", gap: 6, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  actionText: { fontSize: 11, fontWeight: "700", fontFamily: fonts.regular },
  panicBtn: {
    position: "absolute", left: spacing.sm, top: spacing.sm, zIndex: 2,
    width: 40, height: 40, alignItems: "center", justifyContent: "center",
    backgroundColor: "#E94F55", borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.82)",
    boxShadow: "0 6px 13px rgba(197,48,58,0.22)", elevation: 4,
  },
});
