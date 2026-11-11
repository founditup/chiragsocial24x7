import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { ActivityIndicator, ImageBackground, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useToast } from "@/src/components/Toast";
import { ChoiceRow } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { COUNTRIES, DEFAULT_COUNTRY } from "@/src/domain/country";
import { initializeJourneys } from "@/src/domain/journeys";
import { recoveryContent } from "@/src/domain/recovery-track";
import { supabase } from "@/src/lib/supabase";
import { fonts, QUIT_REASONS, QUIT_TYPES, radius, spacing } from "@/src/theme";
import { currencySymbol } from "@/src/utils/currency";

const GENDERS = ["Male", "Female", "Other", "Prefer not to say"];
const QUIT_WHEN = [
  { label: "Today", days: 0 },
  { label: "Yesterday", days: 1 },
  { label: "3 days ago", days: 3 },
  { label: "A week ago", days: 7 },
  { label: "A month ago", days: 30 },
];
const HIGH_RISK_TIMES = ["Morning", "Midday", "Afternoon", "Evening", "Late night"];

export default function Onboarding() {
  const { colors, isDark } = useTheme();
  const { user, setUser } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [step, setStep] = useState(0);
  const [quitTypes, setQuitTypes] = useState<string[]>([]);
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const [countryCode, setCountryCode] = useState(user?.country_code || DEFAULT_COUNTRY.countryCode);
  const [dailyCount, setDailyCount] = useState("");
  const [costPerDay, setCostPerDay] = useState("");
  const [yearsAddicted, setYearsAddicted] = useState("");
  const [reasons, setReasons] = useState<string[]>([]);
  const [customReason, setCustomReason] = useState("");
  const [quitDays, setQuitDays] = useState(0);
  const [triggers, setTriggers] = useState<string[]>([]);
  const [highRiskTime, setHighRiskTime] = useState("");
  const [previousAttempt, setPreviousAttempt] = useState("");
  const [busy, setBusy] = useState(false);

  const totalSteps = 6;
  const selectedCountry = COUNTRIES.find((item) => item.countryCode === countryCode) || DEFAULT_COUNTRY;

  const track = useMemo(() => recoveryContent(quitTypes), [quitTypes]);

  const toggle = (arr: string[], setArr: (v: string[]) => void, value: string) => {
    Haptics.selectionAsync();
    setArr(arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value]);
  };

  const chooseTrack = (value: string) => {
    Haptics.selectionAsync();
    setQuitTypes([value]);
    setTriggers([]);
  };

  const canNext = () => {
    if (step === 0) return quitTypes.length > 0;
    if (step === 3) return reasons.length > 0 || customReason.trim().length > 0;
    return true;
  };

  const next = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (step < totalSteps - 1) {
      setStep(step + 1);
      return;
    }
    // submit
    setBusy(true);
    try {
      const allReasons = [...reasons];
      if (customReason.trim()) allReasons.push(customReason.trim());
      const quitDate = new Date(Date.now() - quitDays * 86400000).toISOString();
      const plan = {
        quitTypes,
        triggers,
        highRiskTime,
        previousAttempt: previousAttempt.trim(),
        reasons: allReasons,
        quitDate,
      };
      await AsyncStorage.setItem(`breaksy.quit-plan.v2:${user?.id || "local"}`, JSON.stringify(plan));
      const payload = {
        quit_types: quitTypes,
        age: age ? parseInt(age, 10) : null,
        gender,
        country: selectedCountry.name,
        daily_count: dailyCount ? parseInt(dailyCount, 10) : 0,
        cost_per_day: costPerDay ? parseFloat(costPerDay) : 0,
        years_addicted: yearsAddicted ? parseInt(yearsAddicted, 10) : 0,
        reasons: allReasons,
        triggers,
        high_risk_time: highRiskTime,
        previous_attempt: previousAttempt.trim(),
        quit_date: quitDate,
      };
      if (!user?.id) throw new Error("Sign in again to save your recovery plan.");
      const [{ data: savedProfile, error: profileError }, { error: planError }] = await Promise.all([
        supabase
          .from("qb_profiles")
          .update({
            quit_types: payload.quit_types,
            age: payload.age,
            gender: payload.gender,
            country: payload.country,
            daily_count: payload.daily_count,
            cost_per_day: payload.cost_per_day,
            years_addicted: payload.years_addicted,
            reasons: payload.reasons,
            quit_date: payload.quit_date,
            streak_start: payload.quit_date,
            onboarded: true,
          })
          .eq("id", user.id)
          .select("*")
          .single(),
        supabase.from("qb_quit_plans").upsert({
          user_id: user.id,
          target_quit_date: payload.quit_date.slice(0, 10),
          quit_types: payload.quit_types,
          triggers: payload.triggers,
          high_risk_times: payload.high_risk_time ? [payload.high_risk_time] : [],
          previous_attempt_notes: payload.previous_attempt,
          reasons: payload.reasons,
          age: payload.age,
          gender: payload.gender,
          country: payload.country,
          daily_count: payload.daily_count,
          cost_per_day: payload.cost_per_day,
          years_addicted: payload.years_addicted,
        }, { onConflict: "user_id" }),
      ]);
      if (profileError) throw profileError;
      if (planError) throw planError;
      const nextUser = {
        ...user,
        ...savedProfile,
        avatar: savedProfile.avatar_path ?? user.avatar,
        country_code: selectedCountry.countryCode,
        currency_code: selectedCountry.currencyCode,
      };
      await initializeJourneys(nextUser.id, quitDate);
      setUser(nextUser);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace("/(tabs)");
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const chip = (selected: boolean) => [
    styles.chip,
    {
      backgroundColor: selected ? colors.brand : colors.surfaceSecondary,
      borderColor: selected ? colors.brand : colors.border,
    },
  ];
  const chipText = (selected: boolean) => [styles.chipText, { color: selected ? "#fff" : colors.onSurface }];
  const inputStyle = [styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.onSurface, borderColor: colors.border }];

  return (
    <ImageBackground source={require("../assets/images/illustrations/recovery-buddies.jpg")} resizeMode="cover" style={styles.root} imageStyle={styles.backgroundImage}>
      <LinearGradient
        colors={isDark ? ["rgba(7,31,34,0.18)", "rgba(7,31,34,0.76)"] : ["rgba(255,255,255,0.30)", "rgba(255,255,255,0.92)"]}
        locations={[0.1, 0.72]}
        style={StyleSheet.absoluteFill}
      />
      {/* Progress */}
      <View style={[styles.progressShell, { paddingTop: insets.top + spacing.sm, backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.progressRow}>
          {step > 0 ? (
            <Pressable testID="onboarding-back-btn" onPress={() => setStep(step - 1)} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Go back to the previous step">
              <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
            </Pressable>
          ) : <View style={styles.backBtn} />}
          <View style={[styles.progressTrack, { backgroundColor: colors.surfaceTertiary }]}>
            <View style={[styles.progressFill, { backgroundColor: colors.brand, width: `${((step + 1) / totalSteps) * 100}%` }]} />
          </View>
            <Text style={[styles.stepText, { color: colors.muted }]} accessibilityLabel={`Step ${step + 1} of ${totalSteps}`}>{step + 1}/{totalSteps}</Text>
        </View>
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: 140 }}
        bottomOffset={90}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.contentSheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {step === 0 && (
          <View>
            <Text style={[styles.kicker, { color: colors.brandSecondary }]}>Your recovery plan</Text>
            <Text style={[styles.question, { color: colors.onSurface }]}>What would you like to leave behind?</Text>
            <Text style={[styles.hint, { color: colors.muted }]}>Choose one focus. Your full plan will adapt to it.</Text>
            <View style={{ gap: spacing.md, marginTop: spacing.xl }}>
              {QUIT_TYPES.map((t) => {
                const selected = quitTypes.includes(t.key);
                return (
                  <ChoiceRow
                    key={t.key}
                    testID={`quit-type-${t.key}`}
                    title={`${t.emoji}  ${t.label}`}
                    subtitle={recoveryContent(t.key).onboardingSubtitle}
                    selected={selected}
                    onPress={() => chooseTrack(t.key)}
                  />
                );
              })}
            </View>
          </View>
        )}

        {step === 1 && (
          <View>
            <Text style={[styles.kicker, { color: colors.brandSecondary }]}>A little context</Text>
            <Text style={[styles.question, { color: colors.onSurface }]}>Tell us about yourself</Text>
            <Text style={[styles.hint, { color: colors.muted }]}>This helps personalize your journey</Text>
            <View style={{ gap: spacing.lg, marginTop: spacing.xl }}>
              <TextInput
                testID="onboarding-age-input"
                style={inputStyle}
                placeholder="Age"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                value={age}
                onChangeText={setAge}
                accessibilityLabel="Your age"
              />
              <View style={styles.chipWrap}>
                {GENDERS.map((g) => (
                  <Pressable key={g} testID={`gender-${g}`} style={chip(gender === g)} onPress={() => setGender(g)} accessibilityRole="radio" accessibilityLabel={g} accessibilityState={{ selected: gender === g }}>
                    <Text style={chipText(gender === g)}>{g}</Text>
                  </Pressable>
                ))}
              </View>
              <View>
                <Text style={[styles.label, { color: colors.onSurfaceSecondary }]}>Country and currency</Text>
                <View style={styles.countryGrid}>
                  {COUNTRIES.map((item) => {
                    const selected = item.countryCode === countryCode;
                    return (
                      <Pressable
                        key={item.countryCode}
                        testID={`country-${item.countryCode}`}
                        style={[styles.countryOption, { backgroundColor: selected ? colors.brand : colors.surfaceSecondary, borderColor: selected ? colors.brand : colors.border }]}
                        onPress={() => setCountryCode(item.countryCode)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`${item.name}, ${item.currencyCode}`}
                      >
                        <Text style={styles.countryFlag}>{item.flag}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.countryName, { color: selected ? "#fff" : colors.onSurface }]}>{item.name}</Text>
                          <Text style={[styles.countryCurrency, { color: selected ? "rgba(255,255,255,0.76)" : colors.muted }]}>{item.currencyCode}</Text>
                        </View>
                        {selected && <Ionicons name="checkmark-circle" size={18} color="#fff" />}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          </View>
        )}

        {step === 2 && (
          <View>
            <Text style={[styles.kicker, { color: colors.brandSecondary }]}>Personalize your plan</Text>
            <Text style={[styles.question, { color: colors.onSurface }]}>Your habit, by the numbers</Text>
            <Text style={[styles.hint, { color: colors.muted }]}>Rough estimates are fine — no judgment 💚</Text>
            <View style={{ gap: spacing.lg, marginTop: spacing.xl }}>
              <View>
                <Text style={[styles.label, { color: colors.onSurfaceSecondary }]}>How many {track.unit} per day?</Text>
                <TextInput
                  testID="onboarding-daily-count-input"
                  style={inputStyle}
                  placeholder="e.g. 10"
                  placeholderTextColor={colors.muted}
                  keyboardType="number-pad"
                  value={dailyCount}
                  onChangeText={setDailyCount}
                  accessibilityLabel={`Number of ${track.unit} each day`}
                />
              </View>
              <View>
                <Text style={[styles.label, { color: colors.onSurfaceSecondary }]}>Money spent daily ({currencySymbol(selectedCountry.currencyCode, selectedCountry.countryCode)})</Text>
                <TextInput
                  testID="onboarding-cost-input"
                  style={inputStyle}
                  placeholder="e.g. 150"
                  placeholderTextColor={colors.muted}
                  keyboardType="number-pad"
                  value={costPerDay}
                  onChangeText={setCostPerDay}
                  accessibilityLabel={`Money spent each day in ${selectedCountry.currencyCode}`}
                />
              </View>
              <View>
                <Text style={[styles.label, { color: colors.onSurfaceSecondary }]}>Years with this habit</Text>
                <TextInput
                  testID="onboarding-years-input"
                  style={inputStyle}
                  placeholder="e.g. 5"
                  placeholderTextColor={colors.muted}
                  keyboardType="number-pad"
                  value={yearsAddicted}
                  onChangeText={setYearsAddicted}
                  accessibilityLabel="Years with this habit"
                />
              </View>
            </View>
          </View>
        )}

        {step === 3 && (
          <View>
            <Text style={[styles.kicker, { color: colors.brandSecondary }]}>Your motivation</Text>
            <Text style={[styles.question, { color: colors.onSurface }]}>Why are you quitting?</Text>
            <Text style={[styles.hint, { color: colors.muted }]}>{"We'll remind you when things get hard"}</Text>
            <View style={[styles.chipWrap, { marginTop: spacing.xl }]}>
              {QUIT_REASONS.map((r) => (
                <Pressable key={r} testID={`reason-${r}`} style={chip(reasons.includes(r))} onPress={() => toggle(reasons, setReasons, r)} accessibilityRole="checkbox" accessibilityLabel={r} accessibilityState={{ checked: reasons.includes(r) }}>
                  <Text style={chipText(reasons.includes(r))}>{r}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              testID="onboarding-custom-reason-input"
              style={[inputStyle, { marginTop: spacing.lg }]}
              placeholder="Your own reason (optional)"
              placeholderTextColor={colors.muted}
              value={customReason}
              onChangeText={setCustomReason}
              accessibilityLabel="Your own reason for quitting"
            />
          </View>
        )}

        {step === 4 && (
          <View>
            <Text style={[styles.kicker, { color: colors.brandSecondary }]}>Prepare for real moments</Text>
            <Text style={[styles.question, { color: colors.onSurface }]}>When is the habit hardest to resist?</Text>
            <Text style={[styles.hint, { color: colors.muted }]}>Choose the patterns you recognize. You can change these later.</Text>
            <Text style={[styles.label, { color: colors.onSurfaceSecondary, marginTop: spacing.xl }]}>Common triggers</Text>
            <View style={styles.chipWrap}>
              {track.triggers.map((trigger) => (
                <Pressable key={trigger} testID={`trigger-${trigger}`} style={chip(triggers.includes(trigger))} onPress={() => toggle(triggers, setTriggers, trigger)} accessibilityRole="checkbox" accessibilityState={{ checked: triggers.includes(trigger) }}>
                  <Text style={chipText(triggers.includes(trigger))}>{trigger}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={[styles.label, { color: colors.onSurfaceSecondary, marginTop: spacing.xl }]}>High-risk time</Text>
            <View style={styles.chipWrap}>
              {HIGH_RISK_TIMES.map((time) => (
                <Pressable key={time} testID={`risk-time-${time}`} style={chip(highRiskTime === time)} onPress={() => setHighRiskTime(time)} accessibilityRole="radio" accessibilityState={{ selected: highRiskTime === time }}>
                  <Text style={chipText(highRiskTime === time)}>{time}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              testID="previous-attempt-input"
              style={[inputStyle, { marginTop: spacing.xl }]}
              placeholder="What made a previous attempt difficult? (optional)"
              placeholderTextColor={colors.muted}
              value={previousAttempt}
              onChangeText={setPreviousAttempt}
              accessibilityLabel="What made a previous quit attempt difficult"
            />
          </View>
        )}

        {step === 5 && (
          <View>
            <Text style={[styles.kicker, { color: colors.brandSecondary }]}>Set your start date</Text>
            <Text style={[styles.question, { color: colors.onSurface }]}>When did your quit begin?</Text>
            <Text style={[styles.hint, { color: colors.muted }]}>Your streak starts counting from here 🔥</Text>
            <View style={{ gap: spacing.md, marginTop: spacing.xl }}>
              {QUIT_WHEN.map((q) => {
                const selected = quitDays === q.days;
                return (
                  <ChoiceRow
                    key={q.label}
                    testID={`quit-when-${q.days}`}
                    icon={q.days === 0 ? "sunny" : q.days <= 7 ? "calendar" : "flag"}
                    title={q.label}
                    subtitle={q.days === 0 ? "Start fresh from this moment" : `${q.days} days already reclaimed`}
                    selected={selected}
                    onPress={() => { Haptics.selectionAsync(); setQuitDays(q.days); }}
                  />
                );
              })}
            </View>
          </View>
        )}
        </View>
      </KeyboardAwareScrollView>

      {/* Sticky Next */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg, backgroundColor: colors.card, borderTopColor: colors.border }]}> 
        <Pressable
          testID="onboarding-next-btn"
          style={[styles.nextBtn, { backgroundColor: canNext() ? colors.brand : colors.surfaceTertiary }]}
          onPress={next}
          disabled={!canNext() || busy}
          accessibilityRole="button"
          accessibilityLabel={step === totalSteps - 1 ? "Start my journey" : "Go to the next step"}
          accessibilityState={{ disabled: !canNext() || busy, busy }}
        >
          {busy ? <ActivityIndicator color="#fff" /> : (
            <Text style={[styles.nextText, { color: canNext() ? "#fff" : colors.muted }]}>
              {step === totalSteps - 1 ? "Start My Journey 🦊" : "Next"}
            </Text>
          )}
        </Pressable>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#FFFFFF" },
  backgroundImage: { opacity: 0.96 },
  progressShell: { marginHorizontal: spacing.lg, marginTop: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.sm, borderWidth: 1, borderRadius: radius.md, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  contentSheet: { padding: spacing.xl, borderWidth: 1, borderRadius: radius.lg, minHeight: 470, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  progressRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, height: 44 },
  backBtn: { width: 32, height: 44, justifyContent: "center" },
  progressTrack: { flex: 1, height: 8, borderRadius: radius.pill, overflow: "hidden" },
  progressFill: { height: 8, borderRadius: radius.pill },
  stepText: { fontSize: 12, fontWeight: "600", fontFamily: fonts.regular, width: 28, textAlign: "right" },
  kicker: { fontSize: 12, lineHeight: 18, fontWeight: "800", letterSpacing: 0.4, fontFamily: fonts.regular, marginTop: spacing.md, textTransform: "uppercase" },
  question: { fontSize: 28, lineHeight: 36, fontWeight: "800", fontFamily: fonts.regular, marginTop: spacing.xs },
  hint: { fontSize: 14, lineHeight: 21, marginTop: spacing.sm, fontFamily: fonts.regular },
  label: { fontSize: 13, fontWeight: "600", marginBottom: spacing.sm, fontFamily: fonts.regular },
  bigCard: { flexDirection: "row", alignItems: "center", gap: spacing.lg, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, minHeight: 74, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  bigCardText: { fontSize: 17, fontWeight: "700", fontFamily: fonts.regular },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: { paddingHorizontal: spacing.lg, minHeight: 42, borderRadius: radius.pill, borderWidth: 1, alignItems: "center", justifyContent: "center", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  chipText: { fontSize: 13, fontWeight: "600", fontFamily: fonts.regular },
  countryGrid: { gap: spacing.sm },
  countryOption: { minHeight: 58, flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.md },
  countryFlag: { fontSize: 24 },
  countryName: { fontSize: 13, fontWeight: "700", fontFamily: fonts.regular },
  countryCurrency: { fontSize: 10, fontWeight: "600", fontFamily: fonts.regular, marginTop: 2 },
  input: { height: 54, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.lg, fontSize: 15, fontFamily: fonts.regular, boxShadow: "0 8px 24px rgba(15,23,42,0.08)" },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.xl, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  nextBtn: { height: 58, borderRadius: radius.md, alignItems: "center", justifyContent: "center", borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.28)", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  nextText: { fontSize: 16, fontWeight: "800", fontFamily: fonts.regular },
});
