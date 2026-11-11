import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { type Href, useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Confetti from "@/src/components/Confetti";
import { Button, GlassSurface } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { useProgression } from "@/src/context/ProgressionContext";
import { useTheme } from "@/src/context/ThemeContext";
import { elevation, fonts, radius, spacing } from "@/src/theme";
import { storage } from "@/src/utils/storage";

const CHECKIN_KEY = "breakc_daily_checkin";
const MOODS = [
  { value: 1, icon: "rainy-outline" as const, label: "Heavy" },
  { value: 2, icon: "cloud-outline" as const, label: "Low" },
  { value: 3, icon: "partly-sunny-outline" as const, label: "Steady" },
  { value: 4, icon: "sunny-outline" as const, label: "Good" },
  { value: 5, icon: "sparkles-outline" as const, label: "Bright" },
];
const TRIGGERS = ["Stress", "Coffee", "After a meal", "Boredom", "Social setting", "Tiredness", "No clear trigger"];

type StoredCheckin = {
  date: string;
  mood: number;
  craving: number;
  trigger: string;
  pledge: string;
};

const todayKey = () => new Date().toISOString().slice(0, 10);

function parseStored<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}

export default function DailyCheckin() {
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { completeCheckIn } = useProgression();
  const [mood, setMood] = useState(0);
  const [craving, setCraving] = useState(0);
  const [trigger, setTrigger] = useState("");
  const [pledge, setPledge] = useState("I will pause, breathe, and choose what supports me today.");
  const [completed, setCompleted] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      const raw = await storage.getItem<string>(CHECKIN_KEY, "");
      const saved = parseStored<StoredCheckin | null>(raw, null);
      if (saved?.date === todayKey()) {
        setMood(saved.mood);
        setCraving(saved.craving);
        setTrigger(saved.trigger);
        setPledge(saved.pledge);
        setCompleted(true);
      }
      setLoading(false);
    })();
  }, []);

  const foxMessage = useMemo(() => {
    if (completed) return "You showed up for yourself today. I am proud to walk beside you.";
    if (craving >= 7) return "That sounds intense. Let us focus only on the next few minutes together.";
    if (mood > 0 && mood <= 2) return "A difficult day does not erase your progress. Small choices still count.";
    if (mood >= 4) return "There is some light here today. Let us carry it into your next choice.";
    return "No perfect answers needed. A quick, honest check-in is enough.";
  }, [completed, craving, mood]);

  const canComplete = mood > 0 && craving > 0 && trigger.length > 0 && pledge.trim().length > 0;

  const completeCheckin = async () => {
    if (!canComplete || completed) return;
    const entry: StoredCheckin = { date: todayKey(), mood, craving, trigger, pledge: pledge.trim() };
    await storage.setItem(CHECKIN_KEY, JSON.stringify(entry));
    completeCheckIn();
    setCompleted(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    toast.show("Check-in complete: +30 XP and +10 coins", "success");
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.surfaceSecondary }]} testID="daily-checkin-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, borderBottomColor: colors.border, backgroundColor: colors.surfaceSecondary }]}>
        <Pressable accessibilityLabel="Go back" onPress={() => router.back()} style={styles.headerButton}>
          <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.onSurface }]}>Daily check-in</Text>
        <Pressable accessibilityLabel="View rewards" onPress={() => router.push("/rewards" as Href)} style={styles.headerButton}>
          <Ionicons name="gift-outline" size={22} color={colors.brand} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInDown.duration(380)} style={[styles.foxHero, elevation.medium, { backgroundColor: colors.surfaceTertiary, borderColor: colors.border }]}>
          <View style={[styles.foxBadge, { backgroundColor: colors.card }]}><Ionicons name="sparkles" size={28} color={colors.brand} /></View>
          <View style={styles.foxCopy}>
            <Text style={[styles.kicker, { color: colors.brand }]}>A MINUTE WITH FINN</Text>
            <Text style={[styles.foxMessage, { color: colors.onSurface }]}>{foxMessage}</Text>
          </View>
        </Animated.View>

        {completed ? (
          <Animated.View entering={FadeInDown.duration(350)}>
            <GlassSurface style={styles.completeCard} testID="checkin-complete-card">
              <View style={[styles.rewardIcon, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name="sparkles" size={28} color={colors.brand} /></View>
              <Text style={[styles.completeTitle, { color: colors.onSurface }]}>Today is checked in</Text>
              <Text style={[styles.completeBody, { color: colors.muted }]}>Your reflection is saved on this device. Come back tomorrow for a fresh check-in.</Text>
              <View style={styles.rewardRow}>
                <View style={[styles.rewardPill, { backgroundColor: colors.surfaceTertiary }]}><Text style={[styles.rewardText, { color: colors.brand }]}>+30 XP</Text></View>
                <View style={[styles.rewardPill, { backgroundColor: "rgba(207,138,39,0.12)" }]}><Text style={[styles.rewardText, { color: colors.warning }]}>+10 coins</Text></View>
              </View>
              <Button label="See my rewards" onPress={() => router.push("/rewards" as Href)} />
            </GlassSurface>
            <Confetti count={22} />
          </Animated.View>
        ) : (
          <>
            <GlassSurface style={styles.section}>
              <Text style={[styles.step, { color: colors.brand }]}>01</Text>
              <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>How are you feeling?</Text>
              <Text style={[styles.sectionHint, { color: colors.muted }]}>Choose the closest match. This is just for reflection.</Text>
              <View style={styles.moodRow} accessibilityRole="radiogroup">
                {MOODS.map((item) => {
                  const selected = mood === item.value;
                  return (
                    <Pressable key={item.value} onPress={() => { setMood(item.value); void Haptics.selectionAsync().catch(() => undefined); }} accessibilityRole="radio" accessibilityState={{ selected }} style={[styles.moodButton, { backgroundColor: selected ? colors.brand : colors.surfaceSecondary, borderColor: selected ? colors.brand : colors.border }]}>
                      <Ionicons name={item.icon} size={22} color={selected ? colors.onBrand : colors.onSurfaceSecondary} />
                      <Text style={[styles.moodLabel, { color: selected ? colors.onBrand : colors.muted }]}>{item.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </GlassSurface>

            <GlassSurface style={styles.section}>
              <Text style={[styles.step, { color: colors.brand }]}>02</Text>
              <View style={styles.titleLine}>
                <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Craving right now</Text>
                <Text style={[styles.cravingValue, { color: craving >= 7 ? colors.streak : colors.brand }]}>{craving || "-"}/10</Text>
              </View>
              <View style={styles.scaleRow}>
                {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
                  <Pressable key={value} accessibilityLabel={`Craving level ${value}`} onPress={() => setCraving(value)} style={[styles.scaleDot, { backgroundColor: craving >= value ? (craving >= 7 ? colors.streak : colors.brand) : colors.surfaceTertiary, borderColor: colors.border }]} />
                ))}
              </View>
              <View style={styles.scaleLabels}><Text style={[styles.scaleLabel, { color: colors.muted }]}>Quiet</Text><Text style={[styles.scaleLabel, { color: colors.muted }]}>Intense</Text></View>
            </GlassSurface>

            <GlassSurface style={styles.section}>
              <Text style={[styles.step, { color: colors.brand }]}>03</Text>
              <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>What is around this feeling?</Text>
              <View style={styles.chips}>
                {TRIGGERS.map((item) => {
                  const selected = trigger === item;
                  return <Pressable key={item} onPress={() => setTrigger(item)} style={[styles.chip, { backgroundColor: selected ? colors.brand : colors.surfaceSecondary, borderColor: selected ? colors.brand : colors.border }]}><Text style={[styles.chipText, { color: selected ? colors.onBrand : colors.onSurfaceSecondary }]}>{item}</Text></Pressable>;
                })}
              </View>
            </GlassSurface>

            <GlassSurface style={styles.section}>
              <Text style={[styles.step, { color: colors.brand }]}>04</Text>
              <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>A gentle pledge</Text>
              <TextInput value={pledge} onChangeText={setPledge} multiline maxLength={180} placeholder="One supportive choice I can make today..." placeholderTextColor={colors.muted} style={[styles.pledgeInput, { color: colors.onSurface, backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]} />
              <Button label={loading ? "Loading..." : "Complete check-in"} disabled={!canComplete || loading} onPress={completeCheckin} />
            </GlassSurface>
          </>
        )}

        <View style={styles.safetyRow}>
          <Ionicons name="information-circle-outline" size={17} color={colors.muted} />
          <Text style={[styles.safetyText, { color: colors.muted }]}>This check-in offers behavioral support, not medical care. If you feel unsafe or have severe withdrawal symptoms, contact a qualified professional or emergency service.</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { minHeight: 58, paddingHorizontal: spacing.md, paddingBottom: spacing.sm, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: StyleSheet.hairlineWidth },
  headerButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontFamily: fonts.regular, fontSize: 18, fontWeight: "800" },
  content: { width: "100%", maxWidth: 720, alignSelf: "center", padding: spacing.lg, paddingBottom: 80, gap: spacing.md },
  foxHero: { minHeight: 132, padding: spacing.lg, borderWidth: 1, borderRadius: radius.lg, flexDirection: "row", alignItems: "center", gap: spacing.lg },
  foxBadge: { width: 82, height: 82, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", borderBottomWidth: 4, borderColor: "rgba(19,35,31,0.10)" },
  fox: { fontSize: 47 },
  foxCopy: { flex: 1 },
  kicker: { fontFamily: fonts.regular, fontSize: 10, lineHeight: 15, fontWeight: "800" },
  foxMessage: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 24, fontWeight: "800", marginTop: spacing.xs },
  section: { gap: spacing.md },
  step: { position: "absolute", right: spacing.lg, top: 8, fontFamily: fonts.regular, fontSize: 11, fontWeight: "800" },
  sectionTitle: { fontFamily: fonts.regular, fontSize: 18, lineHeight: 24, fontWeight: "800", paddingRight: 34 },
  sectionHint: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18 },
  moodRow: { flexDirection: "row", gap: spacing.sm },
  moodButton: { flex: 1, minWidth: 50, height: 64, borderWidth: 1, borderBottomWidth: 3, borderRadius: radius.md, alignItems: "center", justifyContent: "center", gap: 3 },
  moodLabel: { fontFamily: fonts.regular, fontSize: 9, fontWeight: "700" },
  titleLine: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cravingValue: { fontFamily: fonts.regular, fontSize: 15, fontWeight: "800" },
  scaleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 5 },
  scaleDot: { flex: 1, maxWidth: 48, height: 24, borderRadius: radius.sm, borderWidth: 1 },
  scaleLabels: { flexDirection: "row", justifyContent: "space-between" },
  scaleLabel: { fontFamily: fonts.regular, fontSize: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: { borderWidth: 1, borderBottomWidth: 3, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 10 },
  chipText: { fontFamily: fonts.regular, fontSize: 12, fontWeight: "700" },
  pledgeInput: { minHeight: 92, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, textAlignVertical: "top" },
  completeCard: { alignItems: "center", gap: spacing.md, paddingVertical: spacing.xxl },
  rewardIcon: { width: 62, height: 62, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  completeTitle: { fontFamily: fonts.regular, fontSize: 24, fontWeight: "800", textAlign: "center" },
  completeBody: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, textAlign: "center", maxWidth: 420 },
  rewardRow: { flexDirection: "row", gap: spacing.sm },
  rewardPill: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill },
  rewardText: { fontFamily: fonts.regular, fontSize: 13, fontWeight: "800" },
  safetyRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, paddingHorizontal: spacing.sm, paddingTop: spacing.sm },
  safetyText: { flex: 1, fontFamily: fonts.regular, fontSize: 10, lineHeight: 15 },
});
