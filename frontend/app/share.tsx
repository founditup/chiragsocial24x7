import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import React, { useEffect, useRef, useState } from "react";
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ViewShot from "react-native-view-shot";

import { apiGet } from "@/src/api/client";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { fonts, radius, spacing } from "@/src/theme";
import { formatCurrency } from "@/src/utils/currency";

export default function Share() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [dash, setDash] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const shotRef = useRef<ViewShot>(null);
  const webCardRef = useRef<any>(null);

  useEffect(() => {
    apiGet("/dashboard").then(setDash).catch(() => {});
  }, []);

  const share = async () => {
    setBusy(true);
    try {
      if (Platform.OS === "web") {
        if (!webCardRef.current || typeof document === "undefined") throw new Error("Could not create image");
        const { default: html2canvas } = await import("html2canvas");
        const canvas = await html2canvas(webCardRef.current, {
          backgroundColor: null,
          scale: Math.max(2, globalThis.devicePixelRatio || 1),
          useCORS: true,
        });
        const link = document.createElement("a");
        link.href = canvas.toDataURL("image/png");
        link.download = "breaksy-streak.png";
        document.body.appendChild(link);
        link.click();
        link.remove();
        toast.show("Card downloaded! Share it anywhere 🎉", "success");
      } else {
        const uri = await shotRef.current?.capture?.();
        if (!uri) throw new Error("Could not create image");
        const available = await Sharing.isAvailableAsync();
        if (available) {
          await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Share your streak" });
        } else {
          toast.show("Sharing isn't available on this device", "error");
        }
      }
    } catch (e: any) {
      toast.show(e.message || "Sharing failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const days = dash?.streak_days ?? 0;
  const money = formatCurrency(dash?.money_saved || 0, user?.currency_code || "INR", user?.country_code);
  const cravings = dash?.cravings_defeated ?? 0;

  const streakCard = (
    <LinearGradient
      colors={["#0F172A", "#134E4A", "#166534"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
      testID="streak-card"
    >
      <View style={styles.cardLogoFrame}>
        <Image source={require("../assets/images/breaksy-logo.png")} style={styles.cardLogo} resizeMode="cover" accessibilityLabel="Breaksy logo" />
      </View>
      <Text style={styles.cardStreakBadge}>🔥 MY STREAK</Text>
      <Text style={styles.cardDays}>{days}</Text>
      <Text style={styles.cardDaysLabel}>{days === 1 ? "DAY" : "DAYS"} FREE</Text>

      <View style={styles.cardStatsRow}>
        <View style={styles.cardStat}>
          <Text style={styles.cardStatValue}>{money}</Text>
          <Text style={styles.cardStatLabel}>saved</Text>
        </View>
        <View style={styles.cardStatDivider} />
        <View style={styles.cardStat}>
          <Text style={styles.cardStatValue}>{cravings}</Text>
          <Text style={styles.cardStatLabel}>cravings beaten</Text>
        </View>
      </View>

      <Text style={styles.cardTagline}>
        {"\u201C"}Every day you don{"'"}t quit yourself,{"\n"}you quit the addiction.{"\u201D"}
      </Text>

      <View style={styles.cardFooter}>
        <Text style={styles.cardBrand}>Breaksy</Text>
        <Text style={styles.cardUser}>@{user?.username}</Text>
      </View>
    </LinearGradient>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} testID="share-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.md, borderBottomColor: colors.border, backgroundColor: colors.surfaceSecondary }]}>
        <Pressable testID="share-back-btn" onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="close" size={24} color={colors.onSurface} />
        </Pressable>
        <Text style={[styles.title, { color: colors.onSurface }]}>Share Your Streak</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120, alignItems: "center" }} showsVerticalScrollIndicator={false}>
        {Platform.OS === "web" ? (
          <View ref={webCardRef} collapsable={false}>{streakCard}</View>
        ) : (
          <ViewShot ref={shotRef} options={{ format: "png", quality: 1, result: "tmpfile" }}>
            {streakCard}
          </ViewShot>
        )}

        <Text style={[styles.hint, { color: colors.muted }]}>
          Post it on WhatsApp, Instagram, or anywhere — inspire someone to start their own streak 💚
        </Text>

        <Pressable
          testID="share-card-btn"
          style={[styles.shareBtn, { backgroundColor: colors.brand, opacity: busy ? 0.7 : 1 }]}
          onPress={share}
          disabled={busy || !dash}
        >
          <Ionicons name="share-social" size={18} color="#fff" />
          <Text style={styles.shareText}>{Platform.OS === "web" ? "Download Card" : "Share Card"}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const CARD_W = 320;

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  backBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, fontWeight: "800", fontFamily: fonts.regular },
  card: { width: CARD_W, borderRadius: radius.lg, padding: spacing.xl, alignItems: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.28)", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  cardLogoFrame: { width: 80, height: 80, borderRadius: 40, padding: 5, borderWidth: 1, borderColor: "rgba(255,255,255,0.48)", backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" },
  cardLogo: { width: 68, height: 68, borderRadius: 34, overflow: "hidden" },
  cardStreakBadge: { color: "#FB923C", fontSize: 11, fontWeight: "800", letterSpacing: 2, fontFamily: fonts.regular, marginTop: spacing.md },
  cardDays: { color: "#FFFFFF", fontSize: 88, fontWeight: "800", fontFamily: fonts.regular, lineHeight: 96 },
  cardDaysLabel: { color: "#FB923C", fontSize: 16, fontWeight: "800", letterSpacing: 4, fontFamily: fonts.regular },
  cardStatsRow: { flexDirection: "row", alignItems: "center", gap: spacing.xl, marginTop: spacing.xl },
  cardStat: { alignItems: "center" },
  cardStatValue: { color: "#FFFFFF", fontSize: 20, fontWeight: "800", fontFamily: fonts.regular },
  cardStatLabel: { color: "rgba(255,255,255,0.7)", fontSize: 11, fontFamily: fonts.regular },
  cardStatDivider: { width: 1, height: 30, backgroundColor: "rgba(255,255,255,0.25)" },
  cardTagline: { color: "rgba(255,255,255,0.85)", fontSize: 12, fontStyle: "italic", textAlign: "center", lineHeight: 18, fontFamily: fonts.regular, marginTop: spacing.xl },
  cardFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", width: "100%", marginTop: spacing.xl },
  cardBrand: { color: "#22C55E", fontSize: 14, fontWeight: "800", fontFamily: fonts.regular },
  cardUser: { color: "rgba(255,255,255,0.6)", fontSize: 12, fontFamily: fonts.regular },
  hint: { fontSize: 12, textAlign: "center", lineHeight: 18, fontFamily: fonts.regular, marginTop: spacing.lg, paddingHorizontal: spacing.xl },
  shareBtn: { flexDirection: "row", alignItems: "center", gap: spacing.sm, height: 54, borderRadius: radius.lg, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.24)", paddingHorizontal: spacing.xxl, marginTop: spacing.lg, justifyContent: "center", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  shareText: { color: "#fff", fontSize: 15, fontWeight: "700", fontFamily: fonts.regular },
});
