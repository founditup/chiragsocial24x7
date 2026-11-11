import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiDelete, apiGet, apiPost } from "@/src/api/client";
import { useToast } from "@/src/components/Toast";
import { IllustrationStrip } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { journeyDays, loadJourneys } from "@/src/domain/journeys";
import { fonts, radius, spacing } from "@/src/theme";
import { currencySymbol, formatCurrency } from "@/src/utils/currency";

const PRESETS = [
  { title: "New Phone", cost: 50000, icon: "phone-portrait" },
  { title: "Vacation", cost: 100000, icon: "airplane" },
  { title: "Bike", cost: 80000, icon: "bicycle" },
  { title: "Laptop", cost: 60000, icon: "laptop" },
];

export default function Money() {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [data, setData] = useState<any>(null);
  const [title, setTitle] = useState("");
  const [cost, setCost] = useState("");
  const [localDays, setLocalDays] = useState(0);

  const load = useCallback(async () => {
    const journeys = await loadJourneys(user?.id || "local", user?.streak_start || user?.quit_date);
    setLocalDays(journeyDays(journeys.journeys.overall));
    try {
      setData(await apiGet("/goals"));
    } catch {
      // silent
    }
  }, [user?.id, user?.quit_date, user?.streak_start]);

  useEffect(() => { load(); }, [load]);

  const addGoal = async (t: string, c: number, icon = "gift") => {
    if (!t.trim() || !c) return toast.show("Give your goal a name and cost", "error");
    try {
      await apiPost("/goals", { title: t.trim(), cost: c, icon });
      setTitle(""); setCost("");
      toast.show("Goal added! Every rupee saved gets you closer 💰", "success");
      load();
    } catch (e: any) {
      toast.show(e.message, "error");
    }
  };

  const removeGoal = async (id: string) => {
    try {
      await apiDelete(`/goals/${id}`);
      load();
    } catch {
      // silent
    }
  };

  const card = { backgroundColor: colors.card, borderColor: colors.border };
  const currencyCode = user?.currency_code || "INR";
  const countryCode = user?.country_code;
  const money = (value: number) => formatCurrency(value, currencyCode, countryCode);
  const saved = data?.money_saved ?? (user?.cost_per_day || 0) * localDays;
  const monthly = data?.monthly ?? (user?.cost_per_day || 0) * 30;
  const yearly = data?.yearly ?? (user?.cost_per_day || 0) * 365;

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} testID="money-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.md, borderBottomColor: colors.border, backgroundColor: colors.surfaceSecondary }]}>
        <Pressable testID="money-back-btn" onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
        </Pressable>
        <Text style={[styles.title, { color: colors.onSurface }]}>Money Saved</Text>
        <View style={styles.backBtn} />
      </View>

      <KeyboardAwareScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120, gap: spacing.md }} bottomOffset={24} showsVerticalScrollIndicator={false}>
        <IllustrationStrip variant="recovery" height={106} />
        {/* Hero */}
        <LinearGradient colors={isDark ? ["#14532D", "#166534"] : ["#22C55E", "#16A34A"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <Text style={styles.heroLabel}>TOTAL SAVED</Text>
          <Text style={styles.heroValue} testID="money-total-saved">{money(saved)}</Text>
          <View style={styles.heroRow}>
            <View style={styles.heroStat}>
              <Text style={styles.heroStatValue}>{money(monthly)}</Text>
              <Text style={styles.heroStatLabel}>per month</Text>
            </View>
            <View style={styles.heroDivider} />
            <View style={styles.heroStat}>
              <Text style={styles.heroStatValue}>{money(yearly)}</Text>
              <Text style={styles.heroStatLabel}>per year</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Goals */}
        <Text style={[styles.sectionTitle, { color: colors.muted }]}>MY REWARD GOALS</Text>
        {(data?.items || []).length === 0 && (
          <Text style={[styles.emptyText, { color: colors.muted }]}>Set your first reward goal — turn savings into something real!</Text>
        )}
        {(data?.items || []).map((g: any) => (
          <View key={g.id} style={[styles.goalCard, card]} testID={`goal-${g.id}`}>
            <View style={styles.goalHeader}>
              <View style={[styles.goalIcon, { backgroundColor: "rgba(34,197,94,0.12)" }]}>
                <Ionicons name={g.icon as any} size={20} color={colors.brand} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.goalTitle, { color: colors.onSurface }]}>{g.title}</Text>
                <Text style={[styles.goalMeta, { color: colors.muted }]}>
                  {money(saved)} of {money(g.cost)}
                  {g.days_to_go != null && g.progress < 1 ? ` · ~${g.days_to_go} days to go` : ""}
                  {g.progress >= 1 ? " · Achieved! 🎉" : ""}
                </Text>
              </View>
              <Pressable testID={`goal-delete-${g.id}`} onPress={() => removeGoal(g.id)} hitSlop={8}>
                <Ionicons name="trash-outline" size={18} color={colors.muted} />
              </Pressable>
            </View>
            <View style={[styles.progressTrack, { backgroundColor: colors.surfaceTertiary }]}>
              <View style={[styles.progressFill, { backgroundColor: g.progress >= 1 ? colors.streak : colors.brand, width: `${Math.round(g.progress * 100)}%` }]} />
            </View>
          </View>
        ))}

        {/* Add custom */}
        <View style={[styles.addCard, card]}>
          <Text style={[styles.addTitle, { color: colors.onSurface }]}>Add a goal</Text>
          <TextInput
            testID="goal-title-input"
            style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.onSurface, borderColor: colors.border }]}
            placeholder="Goal name (e.g. New Phone)"
            placeholderTextColor={colors.muted}
            value={title}
            onChangeText={setTitle}
          />
          <TextInput
            testID="goal-cost-input"
            style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.onSurface, borderColor: colors.border }]}
            placeholder={`Cost (${currencySymbol(currencyCode, countryCode)})`}
            placeholderTextColor={colors.muted}
            keyboardType="number-pad"
            value={cost}
            onChangeText={setCost}
          />
          <Pressable testID="goal-add-btn" style={[styles.addBtn, { backgroundColor: colors.brand }]} onPress={() => addGoal(title, parseFloat(cost) || 0)}>
            <Text style={styles.addBtnText}>Add Goal</Text>
          </Pressable>
          <View style={styles.presetWrap}>
            {PRESETS.map((p) => (
              <Pressable key={p.title} testID={`preset-${p.title}`} style={[styles.presetChip, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]} onPress={() => addGoal(p.title, p.cost, p.icon)}>
                <Ionicons name={p.icon as any} size={14} color={colors.brand} />
                <Text style={[styles.presetText, { color: colors.onSurface }]}>{p.title}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  backBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, fontWeight: "800", fontFamily: fonts.regular },
  hero: { borderRadius: radius.lg, padding: spacing.xl, alignItems: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.30)", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  heroLabel: { color: "rgba(255,255,255,0.8)", fontSize: 11, fontWeight: "800", letterSpacing: 1.5, fontFamily: fonts.regular },
  heroValue: { color: "#fff", fontSize: 44, fontWeight: "800", fontFamily: fonts.regular, marginVertical: spacing.sm },
  heroRow: { flexDirection: "row", alignItems: "center", gap: spacing.xl, marginTop: spacing.sm },
  heroStat: { alignItems: "center" },
  heroStatValue: { color: "#fff", fontSize: 17, fontWeight: "700", fontFamily: fonts.regular },
  heroStatLabel: { color: "rgba(255,255,255,0.75)", fontSize: 11, fontFamily: fonts.regular },
  heroDivider: { width: 1, height: 28, backgroundColor: "rgba(255,255,255,0.3)" },
  sectionTitle: { fontSize: 11, fontWeight: "800", letterSpacing: 1, fontFamily: fonts.regular, marginTop: spacing.sm },
  emptyText: { fontSize: 13, fontFamily: fonts.regular, textAlign: "center", paddingVertical: spacing.md },
  goalCard: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, gap: spacing.md, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  goalHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  goalIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  goalTitle: { fontSize: 15, fontWeight: "700", fontFamily: fonts.regular },
  goalMeta: { fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
  progressTrack: { height: 8, borderRadius: radius.pill, overflow: "hidden" },
  progressFill: { height: 8, borderRadius: radius.pill },
  addCard: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, gap: spacing.md, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  addTitle: { fontSize: 15, fontWeight: "800", fontFamily: fonts.regular },
  input: { height: 48, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.lg, fontSize: 14, fontFamily: fonts.regular },
  addBtn: { height: 50, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.25)", alignItems: "center", justifyContent: "center", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  addBtnText: { color: "#fff", fontSize: 14, fontWeight: "700", fontFamily: fonts.regular },
  presetWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  presetChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: spacing.md, height: 34, borderRadius: radius.pill, borderWidth: 1 },
  presetText: { fontSize: 12, fontWeight: "600", fontFamily: fonts.regular },
});
