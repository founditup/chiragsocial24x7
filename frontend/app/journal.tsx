import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiGet, apiPost } from "@/src/api/client";
import { useToast } from "@/src/components/Toast";
import { EditorialHero } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { recoveryContent } from "@/src/domain/recovery-track";
import { fonts, MOOD_EMOJIS, radius, spacing } from "@/src/theme";

const SLEEP_OPTIONS = [4, 5, 6, 7, 8, 9, 10];

export default function Journal() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const track = recoveryContent(user?.quit_types);
  const toast = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [mood, setMood] = useState(0);
  const [stress, setStress] = useState(0);
  const [energy, setEnergy] = useState(0);
  const [sleep, setSleep] = useState(7);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [entries, setEntries] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      const d = await apiGet("/journal");
      setEntries(d.items);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!mood || !stress || !energy) return toast.show("Pick your mood, stress and energy first", "error");
    setBusy(true);
    try {
      await apiPost("/journal", { mood, stress, energy, sleep_hours: sleep, notes: notes.trim() });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.show("Entry saved! +10 XP 📓", "success");
      setMood(0); setStress(0); setEnergy(0); setNotes("");
      load();
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const scaleRow = (value: number, setValue: (n: number) => void, color: string, prefix: string) => (
    <View style={styles.scaleRow}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Pressable
          key={i}
          testID={`${prefix}-${i}`}
          style={[styles.scaleBtn, { backgroundColor: value >= i ? color : colors.surfaceSecondary, borderColor: value >= i ? color : colors.border }]}
          onPress={() => { Haptics.selectionAsync(); setValue(i); }}
        >
          <Text style={[styles.scaleText, { color: value >= i ? "#fff" : colors.muted }]}>{i}</Text>
        </Pressable>
      ))}
    </View>
  );

  const chartEntries = [...entries].slice(0, 14).reverse();
  const card = { backgroundColor: colors.card, borderColor: colors.border };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} testID="journal-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.md, borderBottomColor: colors.border, backgroundColor: colors.surfaceSecondary }]}>
        <Pressable testID="journal-back-btn" onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
        </Pressable>
        <Text style={[styles.title, { color: colors.onSurface }]}>Journal</Text>
        <View style={styles.backBtn} />
      </View>

      <KeyboardAwareScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120, gap: spacing.md }} bottomOffset={24} showsVerticalScrollIndicator={false}>
        <EditorialHero
          variant="calm"
          icon="book"
          kicker="A private minute"
          title="Check in with the person doing the hard work."
          body="Patterns become easier to change when you can see them clearly."
          height={210}
        />
        {/* New entry */}
        <View style={[styles.formCard, card]}>
          <Text style={[styles.label, { color: colors.onSurfaceSecondary }]}>{"How's your mood?"}</Text>
          <View style={styles.moodRow}>
            {MOOD_EMOJIS.map((e, i) => (
              <Pressable
                key={e}
                testID={`mood-${i + 1}`}
                style={[styles.moodBtn, { backgroundColor: mood === i + 1 ? "rgba(34,197,94,0.15)" : colors.surfaceSecondary, borderColor: mood === i + 1 ? colors.brand : colors.border }]}
                onPress={() => { Haptics.selectionAsync(); setMood(i + 1); }}
              >
                <Text style={{ fontSize: 26 }}>{e}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.label, { color: colors.onSurfaceSecondary, marginTop: spacing.lg }]}>Stress level</Text>
          {scaleRow(stress, setStress, colors.streak, "stress")}

          <Text style={[styles.label, { color: colors.onSurfaceSecondary, marginTop: spacing.lg }]}>Energy level</Text>
          {scaleRow(energy, setEnergy, colors.brandSecondary, "energy")}

          <Text style={[styles.label, { color: colors.onSurfaceSecondary, marginTop: spacing.lg }]}>Sleep last night (hours)</Text>
          <View style={styles.scaleRow}>
            {SLEEP_OPTIONS.map((h) => (
              <Pressable
                key={h}
                testID={`sleep-${h}`}
                style={[styles.scaleBtn, { backgroundColor: sleep === h ? colors.brand : colors.surfaceSecondary, borderColor: sleep === h ? colors.brand : colors.border }]}
                onPress={() => setSleep(h)}
              >
                <Text style={[styles.scaleText, { color: sleep === h ? "#fff" : colors.muted }]}>{h}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.label, { color: colors.onSurfaceSecondary, marginTop: spacing.lg }]}>Notes</Text>
          <TextInput
            testID="journal-notes-input"
            style={[styles.notesInput, { backgroundColor: colors.surfaceSecondary, color: colors.onSurface, borderColor: colors.border }]}
            placeholder={track.journalPrompt}
            placeholderTextColor={colors.muted}
            value={notes}
            onChangeText={setNotes}
            multiline
          />

          <Pressable testID="journal-save-btn" style={[styles.saveBtn, { backgroundColor: colors.brand }]} onPress={save} disabled={busy}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Save Entry</Text>}
          </Pressable>
        </View>

        {/* Mood chart */}
        {chartEntries.length > 1 && (
          <View style={[styles.formCard, card]}>
            <Text style={[styles.chartTitle, { color: colors.onSurface }]}>Mood over time</Text>
            <View style={styles.chart}>
              {chartEntries.map((e, i) => (
                <View key={e.id || i} style={styles.chartCol}>
                  <View style={[styles.chartBar, { height: `${(e.mood / 5) * 100}%` as any, backgroundColor: e.mood >= 4 ? colors.brand : e.mood >= 3 ? colors.brandSecondary : colors.streak }]} />
                </View>
              ))}
            </View>
            <View style={styles.chartLabels}>
              <Text style={[styles.chartLabel, { color: colors.muted }]}>oldest</Text>
              <Text style={[styles.chartLabel, { color: colors.muted }]}>latest</Text>
            </View>
          </View>
        )}

        {/* History */}
        <Text style={[styles.sectionTitle, { color: colors.muted }]}>PAST ENTRIES</Text>
        {entries.length === 0 && (
          <View style={{ alignItems: "center", paddingVertical: spacing.xl, gap: spacing.sm }}>
            <Ionicons name="book-outline" size={40} color={colors.muted} />
            <Text style={[styles.emptyText, { color: colors.muted }]}>No entries yet. A minute of reflection a day goes a long way.</Text>
          </View>
        )}
        {entries.map((e) => (
          <View key={e.id} style={[styles.entryRow, card]} testID={`journal-entry-${e.id}`}>
            <Text style={{ fontSize: 26 }}>{MOOD_EMOJIS[e.mood - 1]}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[styles.entryMeta, { color: colors.muted }]}>
                {new Date(e.created_at).toLocaleDateString()} · stress {e.stress}/5 · energy {e.energy}/5 · {e.sleep_hours}h sleep
              </Text>
              {!!e.notes && <Text style={[styles.entryNotes, { color: colors.onSurface }]} numberOfLines={3}>{e.notes}</Text>}
            </View>
          </View>
        ))}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  backBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, fontWeight: "800", fontFamily: fonts.regular },
  hero: { minHeight: 190, justifyContent: "flex-end", padding: spacing.xl, borderRadius: radius.lg, overflow: "hidden", backgroundColor: "#173F3E", borderWidth: 1, borderColor: "rgba(255,255,255,0.26)", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  heroImage: { opacity: 0.42 },
  heroStamp: { width: 36, height: 36, borderRadius: radius.sm, backgroundColor: "rgba(13,138,116,0.88)", alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  heroKicker: { color: "#91E6CF", fontSize: 11, fontWeight: "800", textTransform: "uppercase", fontFamily: fonts.regular },
  heroTitle: { color: "#FFFFFF", fontSize: 21, lineHeight: 27, fontWeight: "800", fontFamily: fonts.regular, marginTop: spacing.xs },
  heroBody: { color: "rgba(255,255,255,0.76)", fontSize: 12, lineHeight: 18, fontFamily: fonts.regular, marginTop: spacing.sm },
  formCard: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  label: { fontSize: 13, fontWeight: "700", fontFamily: fonts.regular, marginBottom: spacing.sm },
  moodRow: { flexDirection: "row", gap: spacing.sm },
  moodBtn: { flex: 1, height: 58, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, alignItems: "center", justifyContent: "center", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  scaleRow: { flexDirection: "row", gap: spacing.sm },
  scaleBtn: { flex: 1, height: 42, borderRadius: radius.sm, borderWidth: 1, borderBottomWidth: 3, alignItems: "center", justifyContent: "center" },
  scaleText: { fontSize: 14, fontWeight: "700", fontFamily: fonts.regular },
  notesInput: { minHeight: 90, borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, fontSize: 14, fontFamily: fonts.regular, textAlignVertical: "top" },
  saveBtn: { height: 54, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.25)", alignItems: "center", justifyContent: "center", marginTop: spacing.lg, boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  saveText: { color: "#fff", fontSize: 15, fontWeight: "700", fontFamily: fonts.regular },
  chartTitle: { fontSize: 15, fontWeight: "800", fontFamily: fonts.regular, marginBottom: spacing.md },
  chart: { flexDirection: "row", height: 90, alignItems: "flex-end", gap: 4 },
  chartCol: { flex: 1, height: "100%", justifyContent: "flex-end" },
  chartBar: { borderRadius: 4, minHeight: 8 },
  chartLabels: { flexDirection: "row", justifyContent: "space-between", marginTop: spacing.xs },
  chartLabel: { fontSize: 10, fontFamily: fonts.regular },
  sectionTitle: { fontSize: 11, fontWeight: "800", letterSpacing: 1, fontFamily: fonts.regular, marginTop: spacing.sm },
  emptyText: { fontSize: 13, textAlign: "center", fontFamily: fonts.regular, paddingHorizontal: spacing.xl },
  entryRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  entryMeta: { fontSize: 11, fontFamily: fonts.regular },
  entryNotes: { fontSize: 13, fontFamily: fonts.regular, marginTop: 4, lineHeight: 18 },
});
