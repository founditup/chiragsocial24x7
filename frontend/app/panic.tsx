import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ImageBackground, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiGet, apiPost } from "@/src/api/client";
import Confetti from "@/src/components/Confetti";
import { useAuth } from "@/src/context/AuthContext";
import { useProgression } from "@/src/context/ProgressionContext";
import { recoveryContent } from "@/src/domain/recovery-track";
import { fonts, radius, spacing } from "@/src/theme";
import { formatCurrency } from "@/src/utils/currency";

// Breathing cycle: inhale 4s → hold 2s → exhale 4s
const PHASES = [
  { label: "Breathe In", duration: 4000, scale: 1.35 },
  { label: "Hold", duration: 2000, scale: 1.35 },
  { label: "Breathe Out", duration: 4000, scale: 1.0 },
];

const MEDITATE_OPTIONS = [
  { label: "2 min", seconds: 120 },
  { label: "5 min", seconds: 300 },
  { label: "10 min", seconds: 600 },
];

export default function Panic() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isMeditate = mode === "meditate";
  const { user } = useAuth();
  const track = recoveryContent(user?.quit_types);
  const { earn } = useProgression();

  const [stage, setStage] = useState<"trigger" | "pick" | "breathe" | "done">(isMeditate ? "pick" : "trigger");
  const [trigger, setTrigger] = useState("");
  const [remaining, setRemaining] = useState(60);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [context, setContext] = useState<any>(null);

  const scale = useSharedValue(1);
  const phaseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completedRef = useRef(false);

  useEffect(() => {
    apiGet("/panic/context").then(setContext).catch(() => {});
  }, []);

  // Breathing phase loop
  useEffect(() => {
    if (stage !== "breathe") return;
    const phase = PHASES[phaseIdx];
    scale.value = withTiming(phase.scale, { duration: phase.duration, easing: Easing.inOut(Easing.ease) });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    phaseTimer.current = setTimeout(() => setPhaseIdx((p) => (p + 1) % PHASES.length), phase.duration);
    return () => { if (phaseTimer.current) clearTimeout(phaseTimer.current); };
  }, [phaseIdx, stage]); // eslint-disable-line react-hooks/exhaustive-deps

  // Countdown
  useEffect(() => {
    if (stage !== "breathe") return;
    const t = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          clearInterval(t);
          finish();
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [stage]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = useCallback(async () => {
    if (completedRef.current) return;
    completedRef.current = true;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setStage("done");
    if (!isMeditate) {
      earn(100, 25);
      try {
        await apiPost("/panic/complete");
      } catch {
        // silent
      }
    }
  }, [earn, isMeditate]);

  const startBreathing = (secs: number) => {
    setRemaining(secs);
    setPhaseIdx(0);
    completedRef.current = false;
    setStage("breathe");
  };

  const circleStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;

  return (
    <ImageBackground source={require("../assets/images/illustrations/calm-coach.jpg")} resizeMode="cover" imageStyle={styles.backgroundImage} style={styles.container} testID="panic-screen">
      <View style={styles.scrim} pointerEvents="none" />
      {/* Close */}
      <Pressable testID="panic-close-btn" style={[styles.closeBtn, { top: insets.top + spacing.md }]} onPress={() => router.back()}>
        <Ionicons name="close" size={26} color="rgba(255,255,255,0.7)" />
      </Pressable>

      {stage === "trigger" && (
        <Animated.View entering={FadeIn} style={styles.center}>
          <Ionicons name="heart-circle" size={58} color="#FFFFFF" style={styles.emoji} />
          <Text style={styles.title}>{track.panicTitle}</Text>
          <Text style={styles.subtitle}>{track.panicBody}</Text>
          <View style={styles.triggerGrid}>
            {[...track.triggers.slice(0, 5), "Not sure"].map((item) => (
              <Pressable key={item} onPress={() => setTrigger(item)} style={[styles.triggerChip, trigger === item && styles.triggerChipSelected]} accessibilityRole="radio" accessibilityState={{ selected: trigger === item }}>
                <Text style={styles.triggerText}>{item}</Text>
              </Pressable>
            ))}
          </View>
          {!!track.safetyNote && <Text style={styles.safetyNote}>{track.safetyNote}</Text>}
          <Pressable disabled={!trigger} style={[styles.pickBtn, { marginTop: spacing.xl, width: "100%", opacity: trigger ? 1 : 0.5 }]} onPress={() => startBreathing(60)}>
            <Text style={styles.pickText}>Start a 60-second reset</Text>
          </Pressable>
        </Animated.View>
      )}

      {stage === "pick" && (
        <Animated.View entering={FadeIn} style={styles.center}>
          <Ionicons name="leaf" size={58} color="#FFFFFF" style={styles.emoji} />
          <Text style={styles.title}>Meditation</Text>
          <Text style={styles.subtitle}>Pick a session length and follow the breath</Text>
          <View style={{ gap: spacing.md, marginTop: spacing.xl, width: "100%" }}>
            {MEDITATE_OPTIONS.map((o) => (
              <Pressable key={o.seconds} testID={`meditate-${o.seconds}`} style={styles.pickBtn} onPress={() => startBreathing(o.seconds)}>
                <Text style={styles.pickText}>{o.label}</Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>
      )}

      {stage === "breathe" && (
        <View style={styles.center}>
          <Text style={styles.timerText} testID="panic-timer">{mins}:{String(secs).padStart(2, "0")}</Text>
          <View style={styles.circleWrap}>
            <Animated.View style={[styles.breathCircleOuter, circleStyle]}>
              <View style={styles.breathCircleInner} />
            </Animated.View>
            <Text style={styles.phaseText} testID="panic-phase">{PHASES[phaseIdx].label}</Text>
          </View>
          {!isMeditate && context && (
            <View style={styles.contextBox}>
              <Text style={styles.contextLine}>{"You've already saved "}<Text style={styles.contextStrong}>{formatCurrency(context.money_saved, user?.currency_code || "INR", user?.country_code)}</Text></Text>
              <Text style={styles.contextLine}>{"You've already survived "}<Text style={styles.contextStrong}>{context.cravings_defeated} cravings</Text></Text>
              {context.reasons?.length > 0 && (
                <Text style={styles.reasonText}>Remember: {context.reasons.slice(0, 2).join(" · ")}</Text>
              )}
            </View>
          )}
          {isMeditate && <Text style={styles.contextLine}>Let each breath soften the tension</Text>}
        </View>
      )}

      {stage === "done" && (
        <Animated.View entering={FadeIn} style={styles.center}>
          <Ionicons name="checkmark-circle" size={58} color="#FFFFFF" style={styles.emoji} />
          <Text style={styles.title} testID="panic-done-title">{isMeditate ? "Session complete" : "You moved through it"}</Text>
          <Text style={styles.subtitle}>
            {isMeditate
              ? "Well done. Carry this calm with you."
              : `This moment passed, and you stayed with your goal. +100 XP and +25 coins.`}
          </Text>
          {!isMeditate && (
            <View style={{ gap: spacing.md, marginTop: spacing.xl, width: "100%" }}>
              <Text style={styles.distractTitle}>Keep the momentum:</Text>
              <View style={styles.distractRow}>
                <View style={styles.distractItem}><Ionicons name="walk" size={27} color="#FFFFFF" /><Text style={styles.distractText}>Walk</Text></View>
                <View style={styles.distractItem}><Ionicons name="water" size={27} color="#FFFFFF" /><Text style={styles.distractText}>Water</Text></View>
                <Pressable testID="panic-journal-btn" style={styles.distractItem} onPress={() => router.replace("/journal")}>
                  <Ionicons name="book" size={27} color="#FFFFFF" /><Text style={styles.distractText}>Journal</Text>
                </Pressable>
                <Pressable testID="panic-coach-btn" style={styles.distractItem} onPress={() => router.replace("/(tabs)/coach")}>
                  <Ionicons name="chatbubbles" size={27} color="#FFFFFF" /><Text style={styles.distractText}>Buddy</Text>
                </Pressable>
                <Pressable testID="panic-games-btn" style={styles.distractItem} onPress={() => router.replace("/games")}>
                  <Ionicons name="game-controller" size={27} color="#FFFFFF" /><Text style={styles.distractText}>Game</Text>
                </Pressable>
              </View>
            </View>
          )}
          <Pressable testID="panic-finish-btn" style={[styles.pickBtn, { marginTop: spacing.xl, width: "100%" }]} onPress={() => router.back()}>
            <Text style={styles.pickText}>Back to Home</Text>
          </Pressable>
        </Animated.View>
      )}
      {stage === "done" && <Confetti />}
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#061625" },
  backgroundImage: { opacity: 0.46 },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(3,20,29,0.54)" },
  closeBtn: { position: "absolute", right: spacing.lg, zIndex: 10, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(4,24,39,0.68)", borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.20)", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.xxl },
  emoji: { fontSize: 56, marginBottom: spacing.md },
  title: { color: "#F8FAFC", fontSize: 28, fontWeight: "800", fontFamily: fonts.regular, textAlign: "center" },
  subtitle: { color: "#94A3B8", fontSize: 15, fontFamily: fonts.regular, textAlign: "center", marginTop: spacing.sm, lineHeight: 22 },
  timerText: { color: "#38BDF8", fontSize: 20, fontWeight: "700", fontFamily: fonts.regular, fontVariant: ["tabular-nums"], marginBottom: spacing.xl },
  circleWrap: { width: 260, height: 260, alignItems: "center", justifyContent: "center" },
  breathCircleOuter: {
    position: "absolute", width: 180, height: 180, borderRadius: 90,
    backgroundColor: "rgba(56,189,248,0.24)", borderWidth: 2, borderColor: "rgba(163,231,255,0.55)", alignItems: "center", justifyContent: "center", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1,
  },
  breathCircleInner: { width: 120, height: 120, borderRadius: 60, backgroundColor: "rgba(34,197,94,0.35)" },
  phaseText: { color: "#F8FAFC", fontSize: 18, fontWeight: "700", fontFamily: fonts.regular },
  contextBox: { marginTop: spacing.xxl, alignItems: "center", gap: 6 },
  contextLine: { color: "#CBD5E1", fontSize: 14, fontFamily: fonts.regular, marginTop: spacing.md },
  contextStrong: { color: "#22C55E", fontWeight: "800" },
  reasonText: { color: "#FB923C", fontSize: 13, fontWeight: "600", fontFamily: fonts.regular, marginTop: 4, textAlign: "center" },
  safetyNote: { color: "#FDE68A", fontSize: 11, lineHeight: 16, fontFamily: fonts.regular, marginTop: spacing.md, textAlign: "center" },
  pickBtn: { backgroundColor: "#149FCE", height: 56, borderRadius: radius.lg, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.28)", alignItems: "center", justifyContent: "center", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  pickText: { color: "#fff", fontSize: 16, fontWeight: "800", fontFamily: fonts.regular },
  triggerGrid: { width: "100%", flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xl },
  triggerChip: { width: "48%", flexGrow: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.20)", backgroundColor: "rgba(14,42,62,0.84)" },
  triggerChipSelected: { borderColor: "#86EFAC", backgroundColor: "rgba(20,159,206,0.84)" },
  triggerText: { color: "#F8FAFC", fontSize: 13, fontWeight: "700", fontFamily: fonts.regular },
  distractTitle: { color: "#94A3B8", fontSize: 13, fontWeight: "600", fontFamily: fonts.regular, textAlign: "center" },
  distractRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, justifyContent: "center" },
  distractItem: { alignItems: "center", gap: 4, backgroundColor: "rgba(14,42,62,0.84)", borderRadius: radius.md, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", padding: spacing.md, minWidth: 68, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  distractEmoji: { fontSize: 24 },
  distractText: { color: "#CBD5E1", fontSize: 11, fontWeight: "600", fontFamily: fonts.regular },
});
