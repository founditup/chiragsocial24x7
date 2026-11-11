import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, ScrollView, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IllustrationStrip } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { useProgression } from "@/src/context/ProgressionContext";
import { useTheme } from "@/src/context/ThemeContext";
import { type JourneyKind, type JourneyStore, journeyDays, loadJourneys, resetJourney } from "@/src/domain/journeys";
import { RECOVERY_TRACKS, recoveryContent, recoveryTrack, type RecoveryTrack } from "@/src/domain/recovery-track";
import { buildProgressMilestones, getQuitDays } from "@/src/features/progression/model";
import { fonts, radius, spacing } from "@/src/theme";
import { storage } from "@/src/utils/storage";

type HealthMarker = { label: string; title: string; desc: string; day: number };
const COMMON_MARKERS: HealthMarker[] = [
  { day: 1, label: "Day 1", title: "A new pattern begins", desc: "Your body and routines are beginning to adapt to your decision." },
  { day: 3, label: "3 days", title: "Early adjustment", desc: "The first intense adjustment window is moving behind you." },
  { day: 7, label: "1 week", title: "Recovery gains momentum", desc: "A full week gives your body and habits meaningful space to recover." },
  { day: 30, label: "1 month", title: "A stronger baseline", desc: "Your new routines have had time to become more familiar." },
  { day: 90, label: "3 months", title: "Lasting progress", desc: "Three months of repeated choices can create durable change." },
  { day: 180, label: "6 months", title: "A deeper foundation", desc: "Half a year gives new routines time to become familiar and dependable." },
  { day: 270, label: "9 months", title: "Long-term skills", desc: "You have had months to learn from triggers, setbacks, and the strategies that help you." },
  { day: 365, label: "1 year", title: "A full year recorded", desc: "One year of choices, reflections, and recovery progress is now part of your health record." },
];
const HEALTH_TIMELINES: Record<JourneyKind, HealthMarker[]> = {
  overall: COMMON_MARKERS,
  smoking: [
    { day: 1, label: "20 minutes", title: "Heart rate settles", desc: "Your pulse and blood pressure begin returning toward normal." },
    { day: 1, label: "12 hours", title: "Oxygen recovers", desc: "Carbon monoxide falls and oxygen levels can improve." },
    { day: 3, label: "3 days", title: "Nicotine clears", desc: "Nicotine has left the body and breathing may start to feel easier." },
    { day: 14, label: "2 weeks", title: "Circulation improves", desc: "Movement can feel easier as circulation strengthens." },
    { day: 30, label: "1 month", title: "Breathing can improve", desc: "Coughing and shortness of breath may begin to decrease over the following months." },
    { day: 90, label: "3 months", title: "Lung function builds", desc: "Circulation and lung function can continue improving during the first several months." },
    { day: 180, label: "6 months", title: "Respiratory recovery continues", desc: "Coughing, wheezing, and breathing symptoms may continue to ease." },
    { day: 270, label: "9 months", title: "A sustained smoke-free pattern", desc: "Nine months of practice strengthens the routines that support staying smoke-free." },
    { day: 365, label: "1 year", title: "Heart risk falls substantially", desc: "At one year, heart-attack risk is about half that of someone who continues smoking." },
  ],
  alcohol: [
    { day: 1, label: "24 hours", title: "Hydration begins to recover", desc: "Sleep and hydration can begin finding a steadier rhythm." },
    { day: 3, label: "3 days", title: "Early adjustment", desc: "Sleep, mood, and physical symptoms vary. Medical support is important if withdrawal is possible." },
    { day: 7, label: "1 week", title: "Notice your baseline", desc: "Record sleep, mood, energy, and urges so you can discuss meaningful changes with a clinician." },
    { day: 30, label: "1 month", title: "A month of evidence", desc: "Your check-ins can reveal which situations, supports, and routines protect your goal." },
    { day: 90, label: "3 months", title: "Early recovery", desc: "Three months marks the beginning of what clinicians describe as early recovery from alcohol use disorder." },
    { day: 180, label: "6 months", title: "Recovery skills deepen", desc: "Continued support, follow-up, and practiced coping skills can help sustain progress." },
    { day: 270, label: "9 months", title: "Protect what works", desc: "Review triggers and support plans while continuing any care recommended by your clinician." },
    { day: 365, label: "1 year", title: "One year of recovery history", desc: "A full year provides a meaningful record of wellbeing, patterns, supports, and progress." },
  ],
  vaping: [
    { day: 1, label: "Day 1", title: "Airways get a break", desc: "Your lungs are no longer receiving vapor and irritants." },
    { day: 3, label: "3 days", title: "Nicotine clears", desc: "Nicotine has left the body and urges can start changing." },
    { day: 7, label: "1 week", title: "Breathing steadies", desc: "Airway irritation may begin settling." },
    { day: 30, label: "1 month", title: "Cardio feels different", desc: "Breathing and exercise can become more comfortable." },
    { day: 90, label: "3 months", title: "A cleaner routine", desc: "Daily cues have had time to weaken and change." },
    { day: 180, label: "6 months", title: "Vape-free habits strengthen", desc: "Repeated coping choices can make device-free routines feel more automatic." },
    { day: 270, label: "9 months", title: "Long-term pattern change", desc: "Your record shows which triggers remain and which strategies consistently help." },
    { day: 365, label: "1 year", title: "A full vape-free year", desc: "One year without vaping is a major long-term behavior and nicotine-recovery milestone." },
  ],
};

export default function Journey() {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const { earn } = useProgression();
  const insets = useSafeAreaInsets();
  const [journeyStore, setJourneyStore] = useState<JourneyStore | null>(null);
  const activeTrack = recoveryTrack(user?.quit_types);
  const [selectedType, setSelectedType] = useState<RecoveryTrack>(activeTrack);
  const trackContent = recoveryContent(selectedType);

  const load = useCallback(async () => {
    setJourneyStore(await loadJourneys(user?.id || "local", user?.streak_start || user?.quit_date));
  }, [user?.id, user?.quit_date, user?.streak_start]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const types = useMemo<RecoveryTrack[]>(() => {
    const selected = (user?.quit_types || []).filter((item): item is RecoveryTrack => RECOVERY_TRACKS.includes(item as RecoveryTrack));
    return selected.length ? [...new Set(selected)] : [activeTrack];
  }, [activeTrack, user?.quit_types]);
  const activeJourney = journeyStore?.journeys[selectedType];
  const quitDays = activeJourney ? journeyDays(activeJourney) : getQuitDays(user?.streak_start || user?.quit_date);
  const items = HEALTH_TIMELINES[selectedType].map((item, index, source) => {
    const previousDay = index === 0 ? 0 : source[index - 1].day;
    return {
      ...item,
      achieved: quitDays >= item.day,
      progress: Math.max(0, Math.min(1, (quitDays - previousDay) / Math.max(1, item.day - previousDay))),
    };
  });
  const milestones = useMemo(() => buildProgressMilestones(quitDays), [quitDays]);
  const completedMilestones = useMemo(() => milestones.filter((item) => item.state === "completed"), [milestones]);
  const nextMilestone = milestones.find((item) => item.state === "current");
  const currentHealthIdx = items.findIndex((i: any) => !i.achieved);
  const achievedHealthCount = items.filter((item: any) => item.achieved).length;
  const completion = nextMilestone ? nextMilestone.progress : 1;
  const yearProgress = Math.max(0, Math.min(1, quitDays / 365));

  useEffect(() => setSelectedType(activeTrack), [activeTrack]);

  useEffect(() => {
    let active = true;
    const key = `breaksy.progression.milestones.v1:${user?.id || "local"}:${selectedType}`;
    void storage.getItem<string>(key, "[]").then(async (raw) => {
      if (!active) return;
      let claimed: number[] = [];
      try { claimed = JSON.parse(raw || "[]") as number[]; } catch { claimed = []; }
      const newlyReached = completedMilestones.filter((item) => !claimed.includes(item.day));
      if (!newlyReached.length) return;
      const saved = await storage.setItem(key, JSON.stringify([...claimed, ...newlyReached.map((item) => item.day)]));
      if (!active || !saved) return;
      earn(
        newlyReached.reduce((total, item) => total + item.xpReward, 0),
        newlyReached.reduce((total, item) => total + item.coinReward, 0),
      );
    });
    return () => { active = false; };
  }, [completedMilestones, earn, selectedType, user?.id]);

  const confirmReset = () => {
    const label = selectedType;
    Alert.alert(
      `Reset ${label} journey?`,
      "Your current run will be saved in history before a new streak begins.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Reset journey", style: "destructive", onPress: async () => setJourneyStore(await resetJourney(user?.id || "local", selectedType)) },
      ],
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} testID="journey-screen">
      {/* Sticky header */}
      <View style={[styles.header, { paddingTop: insets.top + spacing.md, backgroundColor: colors.surfaceSecondary, borderBottomColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.onSurface }]}>{trackContent.label} Recovery</Text>
        <Text style={[styles.subtitle, { color: colors.muted }]}>Your {trackContent.freedomLabel} progress, one day at a time</Text>
        {types.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ height: 56 }} contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.sm, alignItems: "center" }}>
            {types.map((t) => {
              const sel = selectedType === t;
              return (
                <Pressable
                  key={t}
                  testID={`journey-type-${t}`}
                  style={[styles.chip, { backgroundColor: sel ? colors.brand : colors.card, borderColor: sel ? colors.brand : colors.border }]}
                    onPress={() => setSelectedType(t)}
                >
                  <Text style={[styles.chipText, { color: sel ? "#fff" : colors.onSurface }]}>{recoveryContent(t).label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        <IllustrationStrip variant="recovery" height={108} style={{ marginBottom: spacing.lg }} />
        <View
          style={[
            styles.summary,
            {
              backgroundColor: isDark ? colors.card : colors.onSurface,
              borderColor: isDark ? "rgba(64,199,165,0.24)" : "transparent",
            },
          ]}
        >
          <View style={styles.summaryCopy}>
            <Text style={styles.summaryKicker}>YOUR {trackContent.label.toUpperCase()} JOURNEY</Text>
            <Text style={styles.summaryValue}>Day {quitDays}</Text>
            <Text style={styles.summaryLabel}>{completedMilestones.length} milestones completed</Text>
          </View>
          <View style={styles.summaryProgress}>
            <View style={styles.summaryTrack}>
              <View style={[styles.summaryFill, { width: `${Math.max(6, completion * 100)}%` }]} />
            </View>
            <Text style={styles.summaryPercent}>{Math.round(completion * 100)}%</Text>
          </View>
          <Text style={styles.nextLabel}>{nextMilestone ? `${nextMilestone.daysRemaining} days to ${nextMilestone.label}` : "Every day adds to your story"}</Text>
          <Pressable testID={`journey-reset-${selectedType}`} style={styles.resetButton} onPress={confirmReset} accessibilityRole="button" accessibilityLabel={`Reset ${selectedType} journey`}>
            <Ionicons name="refresh" size={15} color="#FFFFFF" />
            <Text style={styles.resetText}>Reset this journey</Text>
          </Pressable>
        </View>

        {!!activeJourney?.history.length && (
          <View style={[styles.historyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionLabel, { color: colors.muted }]}>JOURNEY HISTORY</Text>
            {activeJourney.history.slice(0, 3).map((entry) => (
              <View key={entry.endedAt} style={styles.historyRow}>
                <Ionicons name="time-outline" size={16} color={colors.brandSecondary} />
                <Text style={[styles.historyText, { color: colors.onSurfaceSecondary }]}>{entry.days} day run · ended {new Date(entry.endedAt).toLocaleDateString()}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.sectionHeadingRow}>
          <View>
            <Text style={[styles.sectionLabel, { color: colors.muted }]}>PROGRESS BADGES</Text>
            <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Milestones earned from your quit date</Text>
          </View>
          <View style={[styles.countBadge, { backgroundColor: colors.surfaceTertiary }]}><Text style={[styles.countText, { color: colors.brand }]}>{completedMilestones.length}/{milestones.length}</Text></View>
        </View>
        {milestones.map((item, idx) => {
          const achieved = item.state === "completed";
          const isCurrent = item.state === "current";
          return (
            <Animated.View key={item.day} entering={FadeInDown.delay(Math.min(idx * 45, 450)).duration(320)} style={styles.row}>
              <View style={styles.rail}>
                <View style={[styles.badgeDot, { backgroundColor: achieved ? colors.brand : isCurrent ? colors.brandSecondary : colors.surfaceTertiary, borderColor: achieved ? colors.brand : isCurrent ? colors.brandSecondary : colors.border }]}>
                  <Ionicons name={achieved ? "checkmark" : isCurrent ? "flag" : "lock-closed"} size={15} color={achieved || isCurrent ? "#fff" : colors.muted} />
                </View>
                {idx < milestones.length - 1 && <View style={[styles.line, { backgroundColor: achieved ? colors.brand : colors.border }]} />}
              </View>
              <View style={[styles.card, isCurrent && styles.currentCard, { backgroundColor: colors.card, borderColor: achieved ? colors.brand : isCurrent ? colors.brandSecondary : colors.border, opacity: item.state === "upcoming" ? 0.68 : 1 }]} testID={`journey-milestone-${item.day}`}>
                <View style={styles.cardHeader}>
                  <Text style={[styles.timeLabel, { color: achieved ? colors.brand : isCurrent ? colors.brandSecondary : colors.muted }]}>{item.label}</Text>
                  <View style={[styles.statusBadge, { backgroundColor: achieved ? "rgba(34,197,94,0.12)" : colors.surfaceTertiary }]}>
                    <Text style={[styles.achievedText, { color: achieved ? colors.success : isCurrent ? colors.brandSecondary : colors.muted }]}>{achieved ? "Completed" : isCurrent ? "In progress" : "Upcoming"}</Text>
                  </View>
                </View>
                <Text style={[styles.cardTitle, { color: colors.onSurface }]}>{item.title}</Text>
                <Text style={[styles.cardDesc, { color: colors.muted }]}>{item.description}</Text>
                <Text style={[styles.rewardText, { color: achieved ? colors.success : colors.muted }]}>+{item.xpReward} XP · +{item.coinReward} coins</Text>
                {isCurrent && <><View style={[styles.progressTrack, { backgroundColor: colors.surfaceTertiary }]}><View style={[styles.progressFill, { backgroundColor: colors.brandSecondary, width: `${Math.round(item.progress * 100)}%` }]} /></View><Text style={[styles.remaining, { color: colors.muted }]}>{item.daysRemaining} days remaining</Text></>}
              </View>
            </Animated.View>
          );
        })}

        <View style={[styles.healthHeader, { borderTopColor: colors.border }]}>
          <Text style={[styles.sectionLabel, { color: colors.muted }]}>HEALTH RECOVERY</Text>
          <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>{achievedHealthCount} of {items.length} recovery markers reached</Text>
        </View>
        <View style={[styles.yearRecord, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.yearRecordTop}>
            <View>
              <Text style={[styles.yearRecordLabel, { color: colors.brand }]}>365-DAY HEALTH RECORD</Text>
              <Text style={[styles.yearRecordTitle, { color: colors.onSurface }]}>{Math.min(quitDays, 365)} of 365 days recorded</Text>
            </View>
            <Text style={[styles.yearRecordPercent, { color: colors.brand }]}>{Math.round(yearProgress * 100)}%</Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: colors.surfaceTertiary }]}>
            <View style={[styles.progressFill, { backgroundColor: colors.brand, width: `${Math.max(2, Math.round(yearProgress * 100))}%` }]} />
          </View>
          <Text style={[styles.yearRecordCopy, { color: colors.muted }]}>Your {trackContent.freedomLabel} timeline remains available after Day 365; the first year is the minimum complete journey shown here.</Text>
        </View>
        {selectedType === "alcohol" && trackContent.safetyNote ? (
          <View style={[styles.safetyCard, { backgroundColor: colors.surfaceTertiary, borderColor: colors.border }]}>
            <Ionicons name="medical" size={19} color={colors.brandSecondary} />
            <Text style={[styles.safetyText, { color: colors.onSurfaceSecondary }]}>{trackContent.safetyNote}</Text>
          </View>
        ) : null}
        {items.map((item: any, idx: number) => {
          const isCurrent = idx === currentHealthIdx;
          const achieved = item.achieved;
          const dotColor = achieved ? colors.brand : isCurrent ? colors.brandSecondary : colors.border;
          return (
            <Animated.View key={item.label} entering={FadeInDown.delay(Math.min(idx * 60, 500)).duration(350)} style={styles.row}>
              {/* Timeline rail */}
              <View style={styles.rail}>
                <View style={[styles.dot, { backgroundColor: dotColor }]}>
                  {achieved && <Ionicons name="checkmark" size={12} color="#fff" />}
                </View>
                {idx < items.length - 1 && <View style={[styles.line, { backgroundColor: achieved ? colors.brand : colors.border }]} />}
              </View>
              {/* Card */}
              <View
                style={[
                  styles.card,
                  isCurrent && styles.currentCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: isCurrent ? colors.brandSecondary : colors.border,
                    opacity: achieved || isCurrent ? 1 : 0.55,
                  },
                ]}
                testID={`timeline-item-${idx}`}
              >
                <View style={styles.cardHeader}>
                  <Text style={[styles.timeLabel, { color: achieved ? colors.brand : isCurrent ? colors.brandSecondary : colors.muted }]}>
                    {item.label}
                  </Text>
                  {achieved && (
                    <View style={[styles.statusBadge, { backgroundColor: "rgba(34,197,94,0.12)" }]}> 
                      <Text style={[styles.achievedText, { color: colors.brand }]}>Achieved</Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.cardTitle, { color: colors.onSurface }]}>{item.title}</Text>
                <Text style={[styles.cardDesc, { color: colors.muted }]}>{item.desc}</Text>
                {isCurrent && (
                  <View style={[styles.progressTrack, { backgroundColor: colors.surfaceTertiary }]}> 
                    <View style={[styles.progressFill, { backgroundColor: colors.brandSecondary, width: `${Math.round(item.progress * 100)}%` }]} />
                  </View>
                )}
              </View>
            </Animated.View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 24, fontWeight: "800", fontFamily: fonts.regular },
  subtitle: { fontSize: 13, fontFamily: fonts.regular, marginTop: 2, marginBottom: spacing.sm },
  chip: { paddingHorizontal: spacing.lg, height: 36, borderRadius: radius.pill, borderWidth: 1, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  chipText: { fontSize: 13, fontWeight: "600", fontFamily: fonts.regular },
  summary: { minHeight: 152, borderRadius: radius.lg, borderWidth: 1, padding: spacing.xl, marginBottom: spacing.xl, justifyContent: "space-between", boxShadow: "0 14px 30px rgba(19,35,31,0.16)", elevation: 5 },
  summaryCopy: { gap: 2 },
  summaryKicker: { color: "#80D9C2", fontSize: 10, fontWeight: "800", fontFamily: fonts.regular },
  summaryValue: { color: "#FFFFFF", fontSize: 34, lineHeight: 40, fontWeight: "800", fontFamily: fonts.regular },
  summaryLabel: { color: "rgba(255,255,255,0.66)", fontSize: 12, fontFamily: fonts.regular },
  summaryProgress: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  summaryTrack: { flex: 1, height: 8, borderRadius: radius.pill, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.13)" },
  summaryFill: { height: 8, borderRadius: radius.pill, backgroundColor: "#72D8BC" },
  summaryPercent: { color: "#FFFFFF", width: 36, fontSize: 12, fontWeight: "800", fontFamily: fonts.regular },
  nextLabel: { color: "rgba(255,255,255,0.72)", fontSize: 11, fontWeight: "700", fontFamily: fonts.regular },
  resetButton: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, minHeight: 34, paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.14)" },
  resetText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800", fontFamily: fonts.regular },
  historyCard: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, marginBottom: spacing.xl, gap: spacing.sm },
  historyRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  historyText: { fontSize: 12, fontFamily: fonts.regular },
  sectionLabel: { fontSize: 10, fontWeight: "800", letterSpacing: 1, fontFamily: fonts.regular, marginBottom: spacing.md },
  sectionHeadingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md, marginBottom: spacing.md },
  sectionTitle: { flexShrink: 1, fontSize: 18, lineHeight: 24, fontWeight: "800", fontFamily: fonts.regular },
  countBadge: { minWidth: 52, height: 34, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.sm },
  countText: { fontSize: 11, fontWeight: "800", fontFamily: fonts.regular },
  healthHeader: { borderTopWidth: 1, paddingTop: spacing.xl, marginTop: spacing.lg, marginBottom: spacing.md },
  yearRecord: { borderWidth: 1, borderRadius: radius.md, padding: spacing.lg, gap: spacing.md, marginBottom: spacing.lg },
  yearRecordTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: spacing.md },
  yearRecordLabel: { fontSize: 9, fontWeight: "800", letterSpacing: 1, fontFamily: fonts.regular },
  yearRecordTitle: { fontSize: 16, fontWeight: "800", fontFamily: fonts.regular, marginTop: 4 },
  yearRecordPercent: { fontSize: 20, fontWeight: "800", fontFamily: fonts.regular },
  yearRecordCopy: { fontSize: 12, lineHeight: 18, fontFamily: fonts.regular },
  safetyCard: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg },
  safetyText: { flex: 1, fontSize: 12, lineHeight: 18, fontFamily: fonts.regular },
  row: { flexDirection: "row", gap: spacing.md },
  rail: { alignItems: "center", width: 24 },
  dot: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", marginTop: spacing.lg },
  badgeDot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: "center", justifyContent: "center", marginTop: spacing.lg },
  line: { width: 2, flex: 1 },
  card: { flex: 1, borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, marginBottom: spacing.md, gap: 4, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  currentCard: { borderLeftWidth: 4, boxShadow: "0 8px 22px rgba(60,111,181,0.11)", elevation: 3 },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  timeLabel: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5, fontFamily: fonts.regular, textTransform: "uppercase" },
  statusBadge: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.pill },
  achievedText: { fontSize: 10, fontWeight: "700", fontFamily: fonts.regular },
  cardTitle: { fontSize: 16, fontWeight: "700", fontFamily: fonts.regular },
  cardDesc: { fontSize: 13, fontFamily: fonts.regular, lineHeight: 18 },
  progressTrack: { height: 6, borderRadius: radius.pill, marginTop: spacing.sm, overflow: "hidden" },
  progressFill: { height: 6, borderRadius: radius.pill },
  remaining: { fontSize: 10, fontWeight: "700", fontFamily: fonts.regular, marginTop: 2 },
  rewardText: { fontSize: 10, fontWeight: "800", fontFamily: fonts.regular, marginTop: spacing.xs },
});
