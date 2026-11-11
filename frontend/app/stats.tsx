import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiGet } from "@/src/api/client";
import ProgressRing from "@/src/components/ProgressRing";
import { IllustrationStrip } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { journeyDays, loadJourneys } from "@/src/domain/journeys";
import { fonts, MOOD_EMOJIS, radius, spacing } from "@/src/theme";
import { formatCurrency } from "@/src/utils/currency";

export default function Stats() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<any>(null);
  const [localDays, setLocalDays] = useState(0);

  const load = useCallback(async () => {
    const journeys = await loadJourneys(user?.id || "local", user?.streak_start || user?.quit_date);
    setLocalDays(journeyDays(journeys.journeys.overall));
    try {
      setData(await apiGet("/stats"));
    } catch {
      // silent
    }
  }, [user?.id, user?.quit_date, user?.streak_start]);

  useEffect(() => { load(); }, [load]);

  const card = { backgroundColor: colors.card, borderColor: colors.border };
  const byHour: number[] = data?.cravings?.by_hour || [];
  const maxHour = Math.max(1, ...byHour);
  const topTriggers = data?.cravings?.top_triggers || [];
  const maxTrigger = Math.max(1, ...topTriggers.map((t: any) => t.count));
  const journalEntries = data?.journal?.entries || [];
  const currencyCode = user?.currency_code || "INR";
  const money = (value: number) => formatCurrency(value, currencyCode, user?.country_code);
  const streakDays = localDays;
  const moneySaved = data?.money_saved ?? (user?.cost_per_day || 0) * localDays;
  const weeklySaved = data?.week?.money ?? (user?.cost_per_day || 0) * Math.min(localDays, 7);

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} testID="stats-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.md, borderBottomColor: colors.border, backgroundColor: colors.surfaceSecondary }]}>
        <Pressable testID="stats-back-btn" onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
        </Pressable>
        <Text style={[styles.title, { color: colors.onSurface }]}>Statistics</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120, gap: spacing.md }} showsVerticalScrollIndicator={false}>
        <IllustrationStrip variant="calm" height={106} />
        <LinearGradient colors={["#0D8A74", "#2679A8"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.insightHero}>
          <View style={styles.insightTop}><Text style={styles.insightKicker}>Your recovery pulse</Text><Ionicons name="pulse" size={20} color="#BFF7E8" /></View>
          <Text style={styles.insightValue}>{streakDays} days of evidence</Text>
          <Text style={styles.insightBody}>Every check-in, craving resisted, and journal entry is shaping a stronger pattern.</Text>
        </LinearGradient>
        {/* Success rate + totals */}
        <View style={[styles.rowCard, card]}>
          <ProgressRing size={104} strokeWidth={10} progress={(data?.success_rate || 0) / 100} color={colors.brand} trackColor={colors.surfaceTertiary}>
            <View style={{ alignItems: "center" }}>
              <Text style={[styles.ringValue, { color: colors.onSurface }]} testID="stats-success-rate">{data?.success_rate ?? 100}%</Text>
              <Text style={[styles.ringLabel, { color: colors.muted }]}>success</Text>
            </View>
          </ProgressRing>
          <View style={{ flex: 1, gap: spacing.sm }}>
            <View style={styles.statLine}>
              <Ionicons name="flame" size={16} color={colors.streak} />
              <Text style={[styles.statText, { color: colors.onSurfaceSecondary }]}>{streakDays} day streak</Text>
            </View>
            <View style={styles.statLine}>
              <Ionicons name="shield-checkmark" size={16} color={colors.brand} />
              <Text style={[styles.statText, { color: colors.onSurfaceSecondary }]}>{data?.cravings?.resisted ?? 0}/{data?.cravings?.total ?? 0} cravings resisted</Text>
            </View>
            <View style={styles.statLine}>
              <Ionicons name="wallet" size={16} color={colors.brandSecondary} />
              <Text style={[styles.statText, { color: colors.onSurfaceSecondary }]}>{money(moneySaved)} saved</Text>
            </View>
          </View>
        </View>

        {/* Weekly report */}
        <Text style={[styles.sectionTitle, { color: colors.muted }]}>THIS WEEK</Text>
        <View style={[styles.weekCard, card]} testID="stats-week-card">
          <View style={styles.weekItem}>
            <Text style={[styles.weekValue, { color: colors.streak }]}>{data?.week?.resisted ?? 0}</Text>
            <Text style={[styles.weekLabel, { color: colors.muted }]}>cravings beaten</Text>
          </View>
          <View style={[styles.weekDivider, { backgroundColor: colors.border }]} />
          <View style={styles.weekItem}>
            <Text style={[styles.weekValue, { color: colors.brand }]}>{money(weeklySaved)}</Text>
            <Text style={[styles.weekLabel, { color: colors.muted }]}>saved</Text>
          </View>
          <View style={[styles.weekDivider, { backgroundColor: colors.border }]} />
          <View style={styles.weekItem}>
            <Text style={[styles.weekValue, { color: colors.brandSecondary }]}>{data?.week?.journal_entries ?? 0}</Text>
            <Text style={[styles.weekLabel, { color: colors.muted }]}>journal entries</Text>
          </View>
        </View>

        <Text style={[styles.sectionTitle, { color: colors.muted }]}>LAST 365 DAYS</Text>
        <View style={[styles.weekCard, card]} testID="stats-year-card">
          <View style={styles.weekItem}>
            <Text style={[styles.weekValue, { color: colors.brand }]}>{data?.year?.days_tracked ?? Math.min(localDays, 365)}</Text>
            <Text style={[styles.weekLabel, { color: colors.muted }]}>days tracked</Text>
          </View>
          <View style={[styles.weekDivider, { backgroundColor: colors.border }]} />
          <View style={styles.weekItem}>
            <Text style={[styles.weekValue, { color: colors.brandSecondary }]}>{data?.year?.journal_entries ?? 0}</Text>
            <Text style={[styles.weekLabel, { color: colors.muted }]}>journal entries</Text>
          </View>
          <View style={[styles.weekDivider, { backgroundColor: colors.border }]} />
          <View style={styles.weekItem}>
            <Text style={[styles.weekValue, { color: colors.streak }]}>{data?.year?.cravings_resisted ?? 0}</Text>
            <Text style={[styles.weekLabel, { color: colors.muted }]}>cravings beaten</Text>
          </View>
        </View>

        {/* Cravings by hour */}
        <Text style={[styles.sectionTitle, { color: colors.muted }]}>CRAVINGS BY TIME OF DAY</Text>
        <View style={[styles.chartCard, card]} testID="stats-hour-chart">
          {byHour.some((v) => v > 0) ? (
            <>
              <View style={styles.hourChart}>
                {byHour.map((v, h) => (
                  <View key={h} style={styles.hourCol}>
                    <View style={[styles.hourBar, { height: `${Math.max(4, (v / maxHour) * 100)}%` as any, backgroundColor: v > 0 ? colors.streak : colors.surfaceTertiary }]} />
                  </View>
                ))}
              </View>
              <View style={styles.hourLabels}>
                {["12am", "6am", "12pm", "6pm", "11pm"].map((l) => (
                  <Text key={l} style={[styles.hourLabel, { color: colors.muted }]}>{l}</Text>
                ))}
              </View>
              <Text style={[styles.hint, { color: colors.muted }]}>
                Your risky hours — plan a distraction ahead of them 🦊
              </Text>
            </>
          ) : (
            <Text style={[styles.emptyText, { color: colors.muted }]}>No cravings logged yet — that itself is a win! 🎉</Text>
          )}
        </View>

        {/* Top triggers */}
        <Text style={[styles.sectionTitle, { color: colors.muted }]}>TOP TRIGGERS</Text>
        <View style={[styles.chartCard, card]} testID="stats-triggers">
          {topTriggers.length === 0 && <Text style={[styles.emptyText, { color: colors.muted }]}>Log cravings to discover your triggers</Text>}
          {topTriggers.map((t: any) => (
            <View key={t.name} style={{ gap: 4, marginBottom: spacing.sm }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={[styles.triggerName, { color: colors.onSurface }]}>{t.name}</Text>
                <Text style={[styles.triggerCount, { color: colors.muted }]}>{t.count}x</Text>
              </View>
              <View style={[styles.triggerTrack, { backgroundColor: colors.surfaceTertiary }]}>
                <View style={[styles.triggerFill, { backgroundColor: colors.brandSecondary, width: `${(t.count / maxTrigger) * 100}%` }]} />
              </View>
            </View>
          ))}
        </View>

        {/* Mood & wellness */}
        <Text style={[styles.sectionTitle, { color: colors.muted }]}>MOOD & WELLNESS</Text>
        <View style={[styles.chartCard, card]} testID="stats-wellness">
          <View style={styles.avgRow}>
            <View style={styles.avgItem}>
              <Text style={{ fontSize: 22 }}>{data?.journal?.avg_mood ? MOOD_EMOJIS[Math.round(data.journal.avg_mood) - 1] : "—"}</Text>
              <Text style={[styles.weekLabel, { color: colors.muted }]}>avg mood</Text>
            </View>
            <View style={styles.avgItem}>
              <Text style={[styles.avgValue, { color: colors.streak }]}>{data?.journal?.avg_stress ?? "—"}</Text>
              <Text style={[styles.weekLabel, { color: colors.muted }]}>avg stress</Text>
            </View>
            <View style={styles.avgItem}>
              <Text style={[styles.avgValue, { color: colors.brandSecondary }]}>{data?.journal?.avg_energy ?? "—"}</Text>
              <Text style={[styles.weekLabel, { color: colors.muted }]}>avg energy</Text>
            </View>
            <View style={styles.avgItem}>
              <Text style={[styles.avgValue, { color: colors.brand }]}>{data?.journal?.avg_sleep ?? "—"}h</Text>
              <Text style={[styles.weekLabel, { color: colors.muted }]}>avg sleep</Text>
            </View>
          </View>
          {journalEntries.length > 1 && (
            <>
              <View style={[styles.moodChart]}>
                {journalEntries.map((e: any, i: number) => (
                  <View key={i} style={styles.hourCol}>
                    <View style={[styles.moodBar, { height: `${(e.mood / 5) * 100}%` as any, backgroundColor: e.mood >= 4 ? colors.brand : e.mood >= 3 ? colors.brandSecondary : colors.streak }]} />
                  </View>
                ))}
              </View>
              <Text style={[styles.hint, { color: colors.muted }]}>Mood — last {journalEntries.length} entries</Text>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  backBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, fontWeight: "800", fontFamily: fonts.regular },
  insightHero: { minHeight: 168, borderRadius: radius.lg, padding: spacing.xl, justifyContent: "flex-end", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  insightTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md },
  insightKicker: { color: "#BFF7E8", fontSize: 11, fontWeight: "800", textTransform: "uppercase", fontFamily: fonts.regular },
  insightValue: { color: "#FFFFFF", fontSize: 24, lineHeight: 30, fontWeight: "800", fontFamily: fonts.regular },
  insightBody: { color: "rgba(255,255,255,0.78)", fontSize: 12, lineHeight: 18, fontFamily: fonts.regular, marginTop: spacing.sm },
  rowCard: { flexDirection: "row", alignItems: "center", gap: spacing.xl, borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  ringValue: { fontSize: 20, fontWeight: "800", fontFamily: fonts.regular },
  ringLabel: { fontSize: 10, fontWeight: "600", fontFamily: fonts.regular },
  statLine: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  statText: { fontSize: 13, fontWeight: "600", fontFamily: fonts.regular },
  sectionTitle: { fontSize: 11, fontWeight: "800", letterSpacing: 1, fontFamily: fonts.regular, marginTop: spacing.sm },
  weekCard: { flexDirection: "row", alignItems: "center", borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  weekItem: { flex: 1, alignItems: "center", gap: 2 },
  weekValue: { fontSize: 18, fontWeight: "800", fontFamily: fonts.regular },
  weekLabel: { fontSize: 10, fontWeight: "600", fontFamily: fonts.regular },
  weekDivider: { width: StyleSheet.hairlineWidth, height: 34 },
  chartCard: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  hourChart: { flexDirection: "row", height: 80, alignItems: "flex-end", gap: 2 },
  hourCol: { flex: 1, height: "100%", justifyContent: "flex-end" },
  hourBar: { borderRadius: 2 },
  hourLabels: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
  hourLabel: { fontSize: 9, fontFamily: fonts.regular },
  hint: { fontSize: 11, fontFamily: fonts.regular, marginTop: spacing.sm },
  emptyText: { fontSize: 13, fontFamily: fonts.regular, textAlign: "center", paddingVertical: spacing.md },
  triggerName: { fontSize: 13, fontWeight: "600", fontFamily: fonts.regular },
  triggerCount: { fontSize: 12, fontFamily: fonts.regular },
  triggerTrack: { height: 8, borderRadius: radius.pill, overflow: "hidden" },
  triggerFill: { height: 8, borderRadius: radius.pill },
  avgRow: { flexDirection: "row" },
  avgItem: { flex: 1, alignItems: "center", gap: 2 },
  avgValue: { fontSize: 18, fontWeight: "800", fontFamily: fonts.regular },
  moodChart: { flexDirection: "row", height: 70, alignItems: "flex-end", gap: 3, marginTop: spacing.lg },
  moodBar: { borderRadius: 3, minHeight: 6 },
});
