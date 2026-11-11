import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiPost } from "@/src/api/client";
import { useToast } from "@/src/components/Toast";
import { EditorialHero } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { recoveryContent } from "@/src/domain/recovery-track";
import { EMOTIONS, fonts, radius, spacing } from "@/src/theme";

export default function CravingLogger() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const track = recoveryContent(user?.quit_types);
  const toast = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [intensity, setIntensity] = useState(3);
  const [emotion, setEmotion] = useState("");
  const [trigger, setTrigger] = useState("");
  const [location, setLocation] = useState("");
  const [resisted, setResisted] = useState(true);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await apiPost("/cravings", { intensity, emotion, trigger, location: location.trim(), resisted });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.show(resisted ? "Craving defeated! +15 XP 🔥" : "Logged. Tomorrow is a new chance 💚", "success");
      router.back();
    } catch (e: any) {
      toast.show(e.message, "error");
      setBusy(false);
    }
  };

  const chip = (selected: boolean) => [
    styles.chip,
    { backgroundColor: selected ? colors.streak : colors.surfaceSecondary, borderColor: selected ? colors.streak : colors.border },
  ];
  const chipText = (selected: boolean) => [styles.chipText, { color: selected ? "#fff" : colors.onSurface }];

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }} testID="craving-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.md, borderBottomColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.onSurface }]}>Log a {track.label} Craving</Text>
        <Pressable testID="craving-close-btn" onPress={() => router.back()} style={styles.closeBtn}>
          <Ionicons name="close" size={24} color={colors.muted} />
        </Pressable>
      </View>

      <KeyboardAwareScrollView contentContainerStyle={{ padding: spacing.xl, paddingBottom: 140 }} bottomOffset={90} showsVerticalScrollIndicator={false}>
        <View style={{ marginBottom: spacing.xl }}>
          <EditorialHero
            variant="calm"
            icon="heart"
            kicker="Pause before the pattern"
            title={track.panicTitle}
            body={track.panicBody}
            height={210}
          />
        </View>
        <Text style={[styles.label, { color: colors.onSurfaceSecondary }]}>How strong is it?</Text>
        <View style={styles.intensityRow}>
          {[1, 2, 3, 4, 5].map((i) => (
            <Pressable
              key={i}
              testID={`intensity-${i}`}
              style={[styles.intensityBtn, { backgroundColor: intensity >= i ? colors.streak : colors.surfaceSecondary, borderColor: intensity >= i ? colors.streak : colors.border }]}
              onPress={() => { Haptics.selectionAsync(); setIntensity(i); }}
            >
              <Ionicons name="flame" size={20} color={intensity >= i ? "#fff" : colors.muted} />
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: colors.onSurfaceSecondary, marginTop: spacing.xl }]}>What are you feeling?</Text>
        <View style={styles.chipWrap}>
          {EMOTIONS.map((e) => (
            <Pressable key={e} testID={`emotion-${e}`} style={chip(emotion === e)} onPress={() => setEmotion(emotion === e ? "" : e)}>
              <Text style={chipText(emotion === e)}>{e}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: colors.onSurfaceSecondary, marginTop: spacing.xl }]}>What triggered it?</Text>
        <View style={styles.chipWrap}>
          {track.triggers.map((t) => (
            <Pressable key={t} testID={`trigger-${t}`} style={chip(trigger === t)} onPress={() => setTrigger(trigger === t ? "" : t)}>
              <Text style={chipText(trigger === t)}>{t}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: colors.onSurfaceSecondary, marginTop: spacing.xl }]}>Where are you? (optional)</Text>
        <TextInput
          testID="craving-location-input"
          style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.onSurface, borderColor: colors.border }]}
          placeholder="e.g. Office, Home, Bar"
          placeholderTextColor={colors.muted}
          value={location}
          onChangeText={setLocation}
        />

        <Text style={[styles.label, { color: colors.onSurfaceSecondary, marginTop: spacing.xl }]}>Did you resist it?</Text>
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <Pressable
            testID="resisted-yes"
            style={[styles.resistBtn, { backgroundColor: resisted ? colors.brand : colors.surfaceSecondary, borderColor: resisted ? colors.brand : colors.border }]}
            onPress={() => setResisted(true)}
          >
            <Text style={[styles.resistText, { color: resisted ? "#fff" : colors.onSurface }]}>Yes, I beat it! 💪</Text>
          </Pressable>
          <Pressable
            testID="resisted-no"
            style={[styles.resistBtn, { backgroundColor: !resisted ? colors.brandSecondary : colors.surfaceSecondary, borderColor: !resisted ? colors.brandSecondary : colors.border }]}
            onPress={() => setResisted(false)}
          >
            <Text style={[styles.resistText, { color: !resisted ? "#fff" : colors.onSurface }]}>Not this time</Text>
          </Pressable>
        </View>
      </KeyboardAwareScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg, backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <Pressable testID="craving-save-btn" style={[styles.saveBtn, { backgroundColor: colors.brand }]} onPress={save} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Save</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.xl, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 20, fontWeight: "800", fontFamily: fonts.regular },
  closeBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  hero: { minHeight: 210, justifyContent: "flex-end", padding: spacing.xl, marginBottom: spacing.xl, borderRadius: radius.lg, overflow: "hidden", backgroundColor: "#173F3E", borderWidth: 1, borderColor: "rgba(255,255,255,0.28)", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  heroImage: { opacity: 0.38 },
  heroIcon: { width: 38, height: 38, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(13,138,116,0.88)", marginBottom: spacing.md },
  heroKicker: { color: "#91E6CF", fontSize: 11, lineHeight: 16, textTransform: "uppercase", fontWeight: "800", fontFamily: fonts.regular },
  heroTitle: { color: "#FFFFFF", fontSize: 22, lineHeight: 28, fontWeight: "800", fontFamily: fonts.regular, marginTop: spacing.xs },
  heroText: { color: "rgba(255,255,255,0.76)", fontSize: 12, lineHeight: 18, fontFamily: fonts.regular, marginTop: spacing.sm },
  label: { fontSize: 14, fontWeight: "700", fontFamily: fonts.regular, marginBottom: spacing.md },
  intensityRow: { flexDirection: "row", gap: spacing.sm },
  intensityBtn: { flex: 1, height: 50, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, alignItems: "center", justifyContent: "center", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: { paddingHorizontal: spacing.lg, height: 38, borderRadius: radius.pill, borderWidth: 1, alignItems: "center", justifyContent: "center", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  chipText: { fontSize: 13, fontWeight: "600", fontFamily: fonts.regular },
  input: { height: 50, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.lg, fontSize: 15, fontFamily: fonts.regular },
  resistBtn: { flex: 1, height: 54, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, alignItems: "center", justifyContent: "center", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  resistText: { fontSize: 14, fontWeight: "700", fontFamily: fonts.regular },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.xl, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  saveBtn: { height: 56, borderRadius: radius.lg, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.25)", alignItems: "center", justifyContent: "center", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  saveText: { color: "#fff", fontSize: 16, fontWeight: "700", fontFamily: fonts.regular },
});
