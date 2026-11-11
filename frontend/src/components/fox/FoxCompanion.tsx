import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, ImageSourcePropType, StyleSheet, Text, View, ViewStyle } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { useAuth } from "@/src/context/AuthContext";
import { useFreemiumAccess } from "@/src/features/premium/entitlement";
import { getFoxyEvolution } from "@/src/features/progression/model";
import { fonts, radius, spacing } from "@/src/theme";
import { FOXY_LEVEL_IMAGES } from "./foxyAssets";

export type FoxMood = "welcome" | "happy" | "excited" | "supportive" | "gentle" | "empathetic";
export type FoxAccessory = "cap" | "backpack" | "sunglasses" | "jacket" | "headphones" | "watch" | "tee" | "calm-cove";

type FoxCompanionProps = { totalXp: number; coins: number; days?: number; mood?: FoxMood; accessories?: FoxAccessory[]; compact?: boolean; portraitSource?: ImageSourcePropType; style?: ViewStyle };

const MESSAGES: Record<FoxMood, { eyebrow: string; title: string; message: string; icon: keyof typeof Ionicons.glyphMap }> = {
  welcome: { eyebrow: "READY WHEN YOU ARE", title: "Let’s do this together.", message: "One gentle choice at a time. I’ll grow right alongside you.", icon: "leaf" },
  happy: { eyebrow: "CHECK-IN COMPLETE", title: "You showed up today.", message: "That meaningful action moved us both forward.", icon: "checkmark-circle" },
  excited: { eyebrow: "MILESTONE MOMENT", title: "Look how far we’ve come!", message: "A new chapter and a fresh reward are waiting for you.", icon: "sparkles" },
  supportive: { eyebrow: "CRAVING SUPPORT", title: "I’ve got you.", message: "We only need to handle this moment. Let’s take one calm breath.", icon: "heart" },
  gentle: { eyebrow: "A QUIET CHECK-IN", title: "Your pace is still progress.", message: "There’s no pressure here. Come back whenever you feel ready.", icon: "moon" },
  empathetic: { eyebrow: "STILL ON YOUR TEAM", title: "We learned something today.", message: "Nothing good you built is erased. We can begin again together.", icon: "heart-circle" },
};

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => subscription.remove();
  }, []);
  return reduced;
}

function FoxPortrait({ source, level }: { source?: ImageSourcePropType; level: 1 | 2 | 3 | 4 | 5 }) {
  return (
    <Image
      accessibilityIgnoresInvertColors
      source={source || FOXY_LEVEL_IMAGES[level]}
      resizeMode="cover"
      style={styles.foxImage}
      testID={`foxy-level-${level}`}
    />
  );
}

export function FoxCompanion({ totalXp, coins, days = 1, mood = "welcome", accessories = [], compact = false, portraitSource, style }: FoxCompanionProps) {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const access = useFreemiumAccess(user?.id || "local", user?.created_at);
  const copy = MESSAGES[mood];
  const foxy = getFoxyEvolution(access.hasAccess ? totalXp : Math.min(totalXp, 499));
  const progress = foxy.progress * 100;
  const reducedMotion = useReducedMotion();
  const float = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reducedMotion) { float.stopAnimation(); float.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: 1, duration: 2100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(float, { toValue: 0, duration: 2100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [float, reducedMotion]);
  const motionStyle = useMemo(() => ({ transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) }, { rotate: float.interpolate({ inputRange: [0, 1], outputRange: ["0deg", mood === "excited" ? "1.2deg" : ".35deg"] }) }] }), [float, mood]);
  return (
    <View accessibilityLabel={`Foxy level ${foxy.level}, ${foxy.label}. ${copy.title} ${copy.message}`} style={[styles.shell, compact && styles.shellCompact, { backgroundColor: colors.card, borderColor: colors.border }, style]}>
      <View style={[styles.scene, compact && styles.sceneCompact, { backgroundColor: accessories.includes("calm-cove") ? (isDark ? "#102D36" : "#BFE5E4") : isDark ? "#181A1D" : "#FFFFFF" }]}>
        <View style={[styles.imageWash, accessories.includes("calm-cove") && styles.coveWash]} />
        <Animated.View style={[styles.premiumPortrait, motionStyle]}>
          <View style={[styles.portrait, compact && styles.portraitCompact]}><FoxPortrait source={portraitSource} level={foxy.level} /></View>
        </Animated.View>
        <View style={styles.cinematicShade} />
        <View style={[styles.dayPill, { backgroundColor: "rgba(255,255,255,.91)", borderColor: "rgba(255,255,255,.65)" }]}><Ionicons name="calendar-clear-outline" size={13} color="#126E5B" /><Text style={[styles.dayText, { color: "#17332D" }]}>Day {days}</Text></View>
        <View style={styles.evolutionPill}><Ionicons name={foxy.level === 5 ? "diamond" : foxy.level >= 3 ? "ribbon" : foxy.level === 2 ? "baseball" : "leaf"} size={12} color="#FFFFFF" /><Text style={styles.evolutionText}>L{foxy.level} · {foxy.label}</Text></View>
        <View style={styles.moodMark}><Ionicons name={copy.icon} size={15} color="#FFFFFF" /><Text style={styles.moodMarkText}>{mood === "excited" ? "Celebrating" : mood === "supportive" ? "Here with you" : mood === "empathetic" ? "No judgment" : mood === "gentle" ? "Taking it softly" : "By your side"}</Text></View>
        {accessories.length ? <View style={styles.accessoryRail}>{accessories.slice(0, 3).map((item) => <View key={item} style={styles.accessoryDot}><Ionicons name={item === "cap" ? "baseball-outline" : item === "backpack" ? "bag-handle-outline" : item === "sunglasses" ? "glasses-outline" : item === "headphones" ? "headset-outline" : item === "watch" ? "watch-outline" : "shirt-outline"} size={16} color="#FFFFFF" /></View>)}</View> : null}
      </View>
      <View style={[styles.content, compact && styles.contentCompact]}>
        <View style={styles.eyebrowRow}><View style={[styles.eyebrowIcon, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name={copy.icon} size={13} color={colors.brand} /></View><Text style={[styles.eyebrow, { color: colors.brand }]}>{copy.eyebrow}</Text></View>
        <Text style={[styles.title, compact && styles.titleCompact, { color: colors.onSurface }]}>{copy.title}</Text><Text style={[styles.message, { color: colors.onSurfaceSecondary }]}>{copy.message}</Text>
        <View style={styles.statsRow}><View style={[styles.levelBadge, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name="sparkles" size={14} color={colors.brandSecondary} /><Text style={[styles.badgeText, { color: colors.onSurface }]}>Foxy Level {foxy.level}</Text></View><View style={[styles.coinBadge, { backgroundColor: isDark ? "rgba(251,191,36,.11)" : "#FFF6D8" }]}><View style={styles.coinMark} /><Text style={[styles.badgeText, { color: colors.onSurface }]}>{coins.toLocaleString()} coins</Text></View></View>
        <View style={styles.progressHeader}><Text style={[styles.progressLabel, { color: colors.onSurface }]}>{foxy.label} · {foxy.unlock}</Text><Text style={[styles.progressValue, { color: colors.muted }]}>{totalXp.toLocaleString()} XP</Text></View>
        <View style={[styles.progressTrack, { backgroundColor: colors.surfaceTertiary }]}><View style={[styles.progressFill, { width: `${progress}%`, backgroundColor: colors.brandSecondary }]}><View style={styles.progressShine} /></View></View>
        <Text style={[styles.progressHint, { color: colors.muted }]}>{foxy.next ? `${foxy.xpRemaining.toLocaleString()} XP to ${foxy.next.label} and ${foxy.next.unlock.toLowerCase()}` : "Legendary Foxy fully unlocked"}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { borderWidth: 1, borderRadius: radius.lg, overflow: "hidden", boxShadow: "0 14px 36px rgba(17,49,42,.12)", elevation: 5 }, shellCompact: { flexDirection: "row", minHeight: 260 },
  scene: { height: 320, overflow: "hidden", alignItems: "center", justifyContent: "flex-end" }, sceneCompact: { width: "43%", height: "auto", minHeight: 260 },
  premiumPortrait: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "flex-end" }, imageWash: { ...StyleSheet.absoluteFillObject, backgroundColor: "#26160E" }, cinematicShade: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(8,5,3,.02)", borderBottomWidth: 48, borderBottomColor: "rgba(8,5,3,.40)" },
  coveWash: { backgroundColor: "rgba(55,155,164,.26)", borderBottomWidth: 62, borderBottomColor: "rgba(34,108,104,.24)" },
  dayPill: { position: "absolute", zIndex: 3, top: spacing.md, left: spacing.md, minHeight: 32, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: spacing.md }, dayText: { fontFamily: fonts.regular, fontSize: 11, fontWeight: "800" },
  evolutionPill: { position: "absolute", zIndex: 3, top: spacing.md, right: spacing.md, minHeight: 30, flexDirection: "row", alignItems: "center", gap: 5, borderRadius: radius.pill, backgroundColor: "rgba(18,110,91,.88)", paddingHorizontal: spacing.sm }, evolutionText: { color: "#FFFFFF", fontFamily: fonts.regular, fontSize: 9, fontWeight: "800", textTransform: "uppercase" },
  moodMark: { position: "absolute", left: spacing.md, bottom: spacing.md, zIndex: 4, flexDirection: "row", alignItems: "center", gap: 7, borderRadius: radius.pill, backgroundColor: "rgba(17,15,13,.66)", paddingHorizontal: 11, minHeight: 32, borderWidth: 1, borderColor: "rgba(255,255,255,.2)" }, moodMarkText: { color: "#FFFFFF", fontFamily: fonts.regular, fontSize: 10, fontWeight: "800" }, accessoryRail: { position: "absolute", right: spacing.md, bottom: spacing.md, zIndex: 4, flexDirection: "row", gap: 6 }, accessoryDot: { width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(18,110,91,.86)", borderWidth: 1, borderColor: "rgba(255,255,255,.36)", alignItems: "center", justifyContent: "center" },
  portrait: { width: "100%", height: "100%" }, portraitCompact: { width: "100%", height: "100%", marginBottom: 0 }, foxImage: { width: "100%", height: "100%" }, content: { padding: spacing.lg, gap: spacing.sm }, contentCompact: { flex: 1, justifyContent: "center", paddingVertical: spacing.md },
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: 8 }, eyebrowIcon: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" }, eyebrow: { fontFamily: fonts.regular, fontSize: 10, fontWeight: "800", letterSpacing: .7 },
  title: { fontFamily: fonts.regular, fontSize: 22, lineHeight: 28, fontWeight: "800" }, titleCompact: { fontSize: 18, lineHeight: 23 }, message: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 }, statsRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs },
  levelBadge: { minHeight: 32, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, paddingHorizontal: spacing.md }, coinBadge: { minHeight: 32, flexDirection: "row", alignItems: "center", gap: 7, borderRadius: radius.pill, paddingHorizontal: spacing.md }, coinMark: { width: 13, height: 13, borderRadius: 7, backgroundColor: "#E3A527", borderWidth: 2, borderColor: "#FFD870" }, badgeText: { fontFamily: fonts.regular, fontSize: 11, fontWeight: "800" },
  progressHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.xs }, progressLabel: { fontFamily: fonts.regular, fontSize: 11, fontWeight: "800" }, progressValue: { fontFamily: fonts.regular, fontSize: 10, fontWeight: "700" }, progressTrack: { height: 9, borderRadius: radius.pill, overflow: "hidden" }, progressFill: { height: "100%", borderRadius: radius.pill, overflow: "hidden" }, progressShine: { height: 3, marginTop: 1, marginHorizontal: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,.48)" }, progressHint: { fontFamily: fonts.regular, fontSize: 10, lineHeight: 15 },
});
