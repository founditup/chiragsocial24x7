import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useToast } from "@/src/components/Toast";
import { Button, Card, IconButton, ScreenHeading, SectionHeading } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { buildSevenDayPlan } from "@/src/features/progression/model";
import { useFreemiumAccess } from "@/src/features/premium/entitlement";
import { fonts, QUIT_TYPES, radius, spacing, TRIGGERS } from "@/src/theme";
import { storage } from "@/src/utils/storage";

type QuitPlan = {
  goal: string;
  quitDate: string;
  triggers: string[];
  highRiskTimes: string[];
  copingActions: string[];
  dailyActions: string[];
  weeklyReview: string;
};

type ListEditorProps = {
  title: string;
  caption: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  items: string[];
  placeholder: string;
  onChange: (items: string[]) => void;
};

function parsePlan(value: unknown): QuitPlan | null {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value || "null") : value;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      goal: typeof parsed.goal === "string" ? parsed.goal : "",
      quitDate: typeof parsed.quitDate === "string" ? parsed.quitDate.slice(0, 10) : "",
      triggers: Array.isArray(parsed.triggers) ? parsed.triggers.filter((item: unknown) => typeof item === "string") : [],
      highRiskTimes: Array.isArray(parsed.highRiskTimes)
        ? parsed.highRiskTimes.filter((item: unknown) => typeof item === "string")
        : typeof parsed.highRiskTime === "string" && parsed.highRiskTime ? [parsed.highRiskTime] : [],
      copingActions: Array.isArray(parsed.copingActions) ? parsed.copingActions.filter((item: unknown) => typeof item === "string") : [],
      dailyActions: Array.isArray(parsed.dailyActions) ? parsed.dailyActions.filter((item: unknown) => typeof item === "string") : [],
      weeklyReview: typeof parsed.weeklyReview === "string" ? parsed.weeklyReview : "",
    };
  } catch {
    return null;
  }
}

function ListEditor({ title, caption, icon, items, placeholder, onChange }: ListEditorProps) {
  const { colors } = useTheme();
  const [draft, setDraft] = useState("");

  const add = () => {
    const value = draft.trim();
    if (!value || items.some((item) => item.toLowerCase() === value.toLowerCase())) return;
    onChange([...items, value]);
    setDraft("");
    void Haptics.selectionAsync().catch(() => undefined);
  };

  return (
    <Card style={styles.sectionCard}>
      <View style={styles.sectionHeader}>
        <View style={[styles.iconWell, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name={icon} size={20} color={colors.brand} /></View>
        <View style={styles.flex}>
          <Text style={[styles.cardTitle, { color: colors.onSurface }]}>{title}</Text>
          <Text style={[styles.cardCaption, { color: colors.muted }]}>{caption}</Text>
        </View>
      </View>
      <View style={styles.chipWrap}>
        {items.map((item) => (
          <View key={item} style={[styles.chip, { backgroundColor: colors.surfaceTertiary, borderColor: colors.border }]}>
            <Text style={[styles.chipText, { color: colors.onSurface }]}>{item}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item}`} hitSlop={8} onPress={() => onChange(items.filter((value) => value !== item))}>
              <Ionicons name="close" size={16} color={colors.muted} />
            </Pressable>
          </View>
        ))}
      </View>
      <View style={styles.addRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={add}
          returnKeyType="done"
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          maxLength={90}
          style={[styles.addInput, { color: colors.onSurface, backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={`Add ${title.toLowerCase()}`} onPress={add} style={[styles.addButton, { backgroundColor: colors.brand }]}>
          <Ionicons name="add" size={22} color={colors.onBrand} />
        </Pressable>
      </View>
    </Card>
  );
}

function defaultPlan(user: ReturnType<typeof useAuth>["user"]): QuitPlan {
  const habits = user?.quit_types?.length
    ? user.quit_types.map((key) => QUIT_TYPES.find((type) => type.key === key)?.label || key).join(" and ")
    : "smoking";
  const reason = user?.reasons?.[0];
  return {
    goal: `Quit ${habits.toLowerCase()}${reason ? ` for ${reason.toLowerCase()}` : ""}`,
    quitDate: user?.quit_date?.slice(0, 10) || new Date().toISOString().slice(0, 10),
    triggers: ["Stress", "Coffee", "After meal"],
    highRiskTimes: ["5:00 PM - 8:00 PM", "Social situations"],
    copingActions: ["Delay the decision for 5 minutes", "Take 10 slow breaths", "Drink water and change location"],
    dailyActions: ["Morning reason reminder", "Evening check-in", "Record cravings without judgment"],
    weeklyReview: "Every Sunday, review what worked, notice new triggers, and adjust one action for the week ahead.",
  };
}

const ROADMAP = [
  { days: 1, title: "Start with one day", action: "Keep your reason close and notice the first trigger without judgment." },
  { days: 7, title: "Build your first routine", action: "Review what helped during cravings and choose one action to repeat." },
  { days: 30, title: "Strengthen the pattern", action: "Adjust your plan for the situations that still feel difficult." },
  { days: 90, title: "Prepare for surprises", action: "Make a small plan for social events, stress, and unexpected urges." },
  { days: 180, title: "Keep what works", action: "Check in on your routines and reconnect with your support people." },
  { days: 365, title: "One year of choices", action: "Reflect on progress and set a fresh, realistic goal for the year ahead." },
  { days: 540, title: "Stay flexible", action: "Update your coping actions as your life and triggers change." },
  { days: 730, title: "Two-year reflection", action: "Look back at your growth and decide what support you want next." },
] as const;

export default function QuitPlanScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const storageKey = `breaksy.quit-plan.v2:${user?.id || "local"}`;
  const legacyStorageKey = `breakc.quit-plan.v1:${user?.id || "local"}`;
  const initialPlan = useMemo(() => defaultPlan(user), [user]);
  const access = useFreemiumAccess(user?.id || "local", user?.created_at);

  const [plan, setPlan] = useState<QuitPlan>(initialPlan);
  const [savedPlan, setSavedPlan] = useState<QuitPlan>(initialPlan);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([storage.getItem(storageKey, ""), storage.getItem(legacyStorageKey, "")]).then(([value, legacy]) => {
      if (!active) return;
      const stored = parsePlan(value) || parsePlan(legacy);
      const next = stored ? {
        ...initialPlan,
        ...stored,
        goal: stored.goal || initialPlan.goal,
        quitDate: stored.quitDate || initialPlan.quitDate,
        triggers: stored.triggers.length ? stored.triggers : initialPlan.triggers,
        highRiskTimes: stored.highRiskTimes.length ? stored.highRiskTimes : initialPlan.highRiskTimes,
        copingActions: stored.copingActions.length ? stored.copingActions : initialPlan.copingActions,
        dailyActions: stored.dailyActions.length ? stored.dailyActions : initialPlan.dailyActions,
        weeklyReview: stored.weeklyReview || initialPlan.weeklyReview,
      } : initialPlan;
      setPlan(next);
      setSavedPlan(next);
    });
    return () => { active = false; };
  }, [initialPlan, legacyStorageKey, storageKey]);

  const update = <K extends keyof QuitPlan>(key: K, value: QuitPlan[K]) => {
    setPlan((current) => ({ ...current, [key]: value }));
  };

  const save = async () => {
    if (!plan.goal.trim()) return toast.show("Add a personal quit goal first", "error");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(plan.quitDate) || Number.isNaN(new Date(`${plan.quitDate}T00:00:00`).getTime())) {
      return toast.show("Use YYYY-MM-DD for your quit date", "error");
    }
    setSaving(true);
    try {
      const normalized = { ...plan, goal: plan.goal.trim(), weeklyReview: plan.weeklyReview.trim() };
      const saved = await storage.setItem(storageKey, JSON.stringify(normalized));
      if (!saved) throw new Error("Plan could not be saved");
      setPlan(normalized);
      setSavedPlan(normalized);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      toast.show("Your personal quit plan is saved on this device", "success");
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "Plan could not be saved", "error");
    } finally {
      setSaving(false);
    }
  };

  const changed = JSON.stringify(plan) !== JSON.stringify(savedPlan);
  const readiness = [plan.goal, plan.quitDate, plan.triggers.length, plan.highRiskTimes.length]
    .filter((value) => Boolean(value)).length;
  const sevenDayPlan = useMemo(() => buildSevenDayPlan({
    triggers: plan.triggers,
    highRiskTimes: plan.highRiskTimes,
    reasons: user?.reasons || [],
    copingActions: plan.copingActions,
  }), [plan.triggers, plan.highRiskTimes, plan.copingActions, user?.reasons]);

  return (
    <View style={[styles.root, { backgroundColor: colors.surfaceSecondary }]} testID="quit-plan-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, backgroundColor: colors.surfaceSecondary, borderBottomColor: colors.border }]}>
        <IconButton icon="arrow-back" label="Go back" variant="subtle" onPress={() => router.back()} />
        <Text style={[styles.headerTitle, { color: colors.onSurface }]}>My quit plan</Text>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAwareScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) + 120 }]} bottomOffset={Math.max(insets.bottom, 24)} showsVerticalScrollIndicator={false}>
        <ScreenHeading eyebrow="Personal behavioral support" title="A plan built around your real life." subtitle="Answer the questions now. Your personalized plan unlocks with Premium." />

        {!access.isPremium && access.day === 3 && !access.loading ? <Text style={[styles.notice, { color: colors.onSurface, backgroundColor: colors.surfaceTertiary }]}>Day 3 of your free week. Your answers stay here; personalized results are part of Premium.</Text> : null}
        {!access.isPremium && access.day === 6 && !access.loading ? <Text style={[styles.notice, { color: colors.onSurface, backgroundColor: colors.surfaceTertiary }]}>Day 6 of your free week. Your trial ends after day 7. Your saved answers will remain available.</Text> : null}
        <View style={[styles.progressCard, { backgroundColor: colors.surfaceTertiary, borderColor: colors.border }]}>
          <View style={[styles.progressIcon, { backgroundColor: colors.brand }]}><Ionicons name="compass" size={24} color={colors.onBrand} /></View>
          <View style={styles.flex}>
            <Text style={[styles.progressTitle, { color: colors.onSurface }]}>{readiness}/4 questions ready</Text>
            <Text style={[styles.progressCopy, { color: colors.muted }]}>This is behavioral support, not medical advice. Seek professional help when you need it.</Text>
          </View>
        </View>

        <SectionHeading title="Direction" caption="Your goal and date" />
        <Card style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.iconWell, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name="flag" size={20} color={colors.brand} /></View>
            <View style={styles.flex}>
              <Text style={[styles.cardTitle, { color: colors.onSurface }]}>Personal goal</Text>
              <Text style={[styles.cardCaption, { color: colors.muted }]}>Say what you are changing and why it matters to you.</Text>
            </View>
          </View>
          <TextInput
            value={plan.goal}
            onChangeText={(value) => update("goal", value)}
            placeholder="My goal is..."
            placeholderTextColor={colors.muted}
            maxLength={160}
            multiline
            style={[styles.textArea, { color: colors.onSurface, backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
            testID="quit-plan-goal"
          />
          <Text style={[styles.fieldLabel, { color: colors.onSurface }]}>Target quit date</Text>
          <View style={[styles.dateField, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
            <Ionicons name="calendar-outline" size={19} color={colors.brand} />
            <TextInput
              value={plan.quitDate}
              onChangeText={(value) => update("quitDate", value)}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.muted}
              maxLength={10}
              keyboardType="numbers-and-punctuation"
              style={[styles.dateInput, { color: colors.onSurface }]}
              testID="quit-plan-date"
            />
          </View>
        </Card>

        <SectionHeading title="Know the pattern" caption="Notice, do not judge" />
        <Card style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.iconWell, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name="flash-outline" size={20} color={colors.brand} /></View>
            <View style={styles.flex}>
              <Text style={[styles.cardTitle, { color: colors.onSurface }]}>Known triggers</Text>
              <Text style={[styles.cardCaption, { color: colors.muted }]}>Tap useful suggestions, then add anything personal.</Text>
            </View>
          </View>
          <View style={styles.chipWrap}>
            {TRIGGERS.map((trigger) => {
              const selected = plan.triggers.includes(trigger);
              return (
                <Pressable key={trigger} onPress={() => update("triggers", selected ? plan.triggers.filter((item) => item !== trigger) : [...plan.triggers, trigger])} style={[styles.choiceChip, { backgroundColor: selected ? colors.brand : colors.surfaceSecondary, borderColor: selected ? colors.brand : colors.border }]} accessibilityRole="checkbox" accessibilityState={{ checked: selected }}>
                  <Text style={[styles.choiceText, { color: selected ? colors.onBrand : colors.onSurface }]}>{trigger}</Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <ListEditor title="High-risk times" caption="Times, places or situations where cravings are strongest." icon="time-outline" items={plan.highRiskTimes} placeholder="e.g. commute home" onChange={(items) => update("highRiskTimes", items)} />
        {access.isPremium && <>
        <ListEditor title="Coping actions" caption="Short actions you can use in the moment." icon="shield-checkmark-outline" items={plan.copingActions} placeholder="e.g. call my support person" onChange={(items) => update("copingActions", items)} />
        <ListEditor title="Daily actions" caption="Small repeatable actions that keep the plan active." icon="checkbox-outline" items={plan.dailyActions} placeholder="e.g. 8 PM check-in" onChange={(items) => update("dailyActions", items)} />

        <SectionHeading title="Weekly review" caption="Adapt, do not punish" />
        <Card style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={[styles.iconWell, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name="refresh" size={20} color={colors.brand} /></View>
            <View style={styles.flex}>
              <Text style={[styles.cardTitle, { color: colors.onSurface }]}>Review rhythm</Text>
              <Text style={[styles.cardCaption, { color: colors.muted }]}>Decide when you will reflect and what you will adjust.</Text>
            </View>
          </View>
          <TextInput
            value={plan.weeklyReview}
            onChangeText={(value) => update("weeklyReview", value)}
            placeholder="Every week I will..."
            placeholderTextColor={colors.muted}
            maxLength={300}
            multiline
            style={[styles.reviewInput, { color: colors.onSurface, backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
            testID="quit-plan-review"
          />
        </Card>

        <View style={[styles.summary, { borderColor: colors.border }]}> 
          <Ionicons name="sparkles" size={20} color={colors.brandSecondary} />
          <Text style={[styles.summaryText, { color: colors.onSurfaceSecondary }]}>Your plan includes {plan.triggers.length} triggers, {plan.copingActions.length} coping actions and {plan.dailyActions.length} daily actions. Review after difficult days as well as successful ones.</Text>
        </View>
        </>}

        <SectionHeading title="Your personalized first week" caption="Generated from your triggers and difficult times" />
        {access.isPremium ? <View style={styles.planGrid} testID="personalized-seven-day-plan">
          {sevenDayPlan.map((step) => (
            <Card key={step.day} style={styles.dayCard}>
              <View style={styles.dayHeader}>
                <View style={[styles.dayNumber, { backgroundColor: colors.brand }]}><Text style={[styles.dayNumberText, { color: colors.onBrand }]}>{step.day}</Text></View>
                <View style={styles.flex}>
                  <Text style={[styles.cardTitle, { color: colors.onSurface }]}>Day {step.day}: {step.title}</Text>
                  <Text style={[styles.cardCaption, { color: colors.brand }]}>{step.focus}</Text>
                </View>
              </View>
              <View style={[styles.actionBox, { backgroundColor: colors.surfaceSecondary }]}>
                <Ionicons name="navigate-circle-outline" size={18} color={colors.brand} />
                <Text style={[styles.actionText, { color: colors.onSurfaceSecondary }]}>{step.action}</Text>
              </View>
              <View style={styles.fallbackRow}>
                <Ionicons name="shield-checkmark-outline" size={16} color={colors.muted} />
                <Text style={[styles.fallbackText, { color: colors.muted }]}>If the urge spikes: {step.fallback}</Text>
              </View>
            </Card>
          ))}
        </View> : <Card style={styles.sectionCard}>
          <Ionicons name="lock-closed-outline" size={22} color={colors.brand} />
          <Text style={[styles.cardTitle, { color: colors.onSurface }]}>Your answers are saved. Your results are in Premium.</Text>
          <Text style={[styles.cardCaption, { color: colors.muted }]}>You can keep editing your answers. Upgrade to see your actions, weekly review, and personalized first week.</Text>
          <Button label="See Premium" onPress={() => router.push("/premium")} testID="quit-plan-premium" />
        </Card>}

        {access.isPremium && <>
          <SectionHeading title="Your two-year roadmap" caption="Milestones to revisit, not deadlines to meet" />
          <View style={styles.planGrid} testID="personalized-two-year-roadmap">
            {ROADMAP.map((milestone) => {
              const date = new Date(`${plan.quitDate}T12:00:00`);
              date.setDate(date.getDate() + milestone.days - 1);
              const dateLabel = Number.isNaN(date.getTime()) ? "Set a quit date" : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
              return <Card key={milestone.days} style={styles.dayCard}>
                <Text style={[styles.cardCaption, { color: colors.brand }]}>DAY {milestone.days} · {dateLabel}</Text>
                <Text style={[styles.cardTitle, { color: colors.onSurface }]}>{milestone.title}</Text>
                <Text style={[styles.cardCaption, { color: colors.onSurfaceSecondary }]}>{milestone.action} {milestone.days > 1 && plan.copingActions[0] ? `Your chosen tool: ${plan.copingActions[0]}.` : ""}</Text>
              </Card>;
            })}
          </View>
        </>}

        <Button label={changed ? "Save updated plan" : "Plan saved"} loading={saving} disabled={!changed} onPress={save} testID="quit-plan-save" />
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.md, paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  headerTitle: { fontFamily: fonts.regular, fontSize: 18, fontWeight: "800" },
  headerSpacer: { width: 46, height: 46 },
  content: { padding: spacing.lg, paddingBottom: 120, gap: spacing.lg },
  progressCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderWidth: 1, borderRadius: radius.md, padding: spacing.lg },
  progressIcon: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.md },
  progressTitle: { fontFamily: fonts.regular, fontSize: 15, fontWeight: "800" },
  progressCopy: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16, marginTop: 3 },
  sectionCard: { gap: spacing.md },
  sectionHeader: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  iconWell: { width: 42, height: 42, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontFamily: fonts.regular, fontSize: 15, fontWeight: "800" },
  cardCaption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, marginTop: 2 },
  textArea: { minHeight: 82, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, textAlignVertical: "top" },
  fieldLabel: { fontFamily: fonts.regular, fontSize: 13, fontWeight: "700" },
  dateField: { minHeight: 52, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  dateInput: { flex: 1, minHeight: 50, fontFamily: fonts.regular, fontSize: 15 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.pill, borderWidth: 1, paddingLeft: spacing.md, paddingRight: spacing.sm },
  chipText: { fontFamily: fonts.regular, fontSize: 12, fontWeight: "700", maxWidth: 250 },
  choiceChip: { minHeight: 38, justifyContent: "center", borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: spacing.md },
  choiceText: { fontFamily: fonts.regular, fontSize: 12, fontWeight: "700" },
  addRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  addInput: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, fontFamily: fonts.regular, fontSize: 13 },
  addButton: { width: 48, height: 48, borderRadius: radius.md, borderBottomWidth: 3, borderBottomColor: "rgba(0,0,0,0.15)", alignItems: "center", justifyContent: "center" },
  reviewInput: { minHeight: 112, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, textAlignVertical: "top" },
  summary: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: spacing.lg },
  summaryText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  planGrid: { gap: spacing.md },
  notice: { padding: spacing.md, borderRadius: radius.md, fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  dayCard: { gap: spacing.md },
  dayHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  dayNumber: { width: 38, height: 38, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", borderBottomWidth: 3, borderBottomColor: "rgba(0,0,0,0.14)" },
  dayNumberText: { fontFamily: fonts.regular, fontSize: 14, fontWeight: "800" },
  actionBox: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, borderRadius: radius.md, padding: spacing.md },
  actionText: { flex: 1, fontFamily: fonts.regular, fontSize: 12, lineHeight: 18 },
  fallbackRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  fallbackText: { flex: 1, fontFamily: fonts.regular, fontSize: 11, lineHeight: 17 },
});
