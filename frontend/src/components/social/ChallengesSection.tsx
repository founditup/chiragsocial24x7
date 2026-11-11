import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { apiGet, apiPost } from "@/src/api/client";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { fonts, radius, spacing } from "@/src/theme";
import { formatCurrency } from "@/src/utils/currency";

const TYPES = [
  { key: "streak", label: "🔥 Streak", desc: "Longest current streak wins" },
  { key: "cravings", label: "💪 Cravings", desc: "Most cravings defeated wins" },
  { key: "money", label: "💰 Money", desc: "Most money saved wins" },
];
const DURATIONS = [7, 14, 30];

export default function ChallengesSection() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const toast = useToast();

  const [challenges, setChallenges] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [type, setType] = useState("streak");
  const [duration, setDuration] = useState(7);

  const load = useCallback(async () => {
    try {
      const d = await apiGet("/challenges");
      setChallenges(d.items);
    } catch {
      // silent
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const create = async () => {
    if (!title.trim()) return toast.show("Give your challenge a title", "error");
    try {
      await apiPost("/challenges", { title: title.trim(), type, duration_days: duration });
      setTitle(""); setShowCreate(false);
      toast.show("Challenge created! Friends can now join 🏆", "success");
      load();
    } catch (e: any) {
      toast.show(e.message, "error");
    }
  };

  const join = async (id: string) => {
    try {
      await apiPost(`/challenges/${id}/join`);
      toast.show("You're in! Good luck 🔥", "success");
      load();
    } catch (e: any) {
      toast.show(e.message, "error");
    }
  };

  const card = { backgroundColor: colors.card, borderColor: colors.border };

  const scoreLabel = (ch: any, score: number) => {
    if (ch.type === "money") return formatCurrency(score, user?.currency_code || "INR", user?.country_code);
    if (ch.type === "streak") return `${score}d`;
    return `${score}`;
  };

  return (
    <View style={{ gap: spacing.md }} testID="challenges-section">
      <Pressable
        testID="challenge-create-toggle"
        style={[styles.createBtn, { backgroundColor: showCreate ? colors.surfaceTertiary : colors.streak }]}
        onPress={() => setShowCreate(!showCreate)}
      >
        <Ionicons name={showCreate ? "close" : "trophy"} size={18} color={showCreate ? colors.onSurface : "#fff"} />
        <Text style={[styles.createText, { color: showCreate ? colors.onSurface : "#fff" }]}>
          {showCreate ? "Cancel" : "Start a Challenge"}
        </Text>
      </Pressable>

      {showCreate && (
        <View style={[styles.form, card]}>
          <TextInput
            testID="challenge-title-input"
            style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.onSurface, borderColor: colors.border }]}
            placeholder="Title (e.g. 7-Day Smoke-Free Challenge)"
            placeholderTextColor={colors.muted}
            value={title}
            onChangeText={setTitle}
          />
          <View style={{ gap: spacing.sm }}>
            {TYPES.map((t) => (
              <Pressable
                key={t.key}
                testID={`challenge-type-${t.key}`}
                style={[styles.typeRow, { backgroundColor: type === t.key ? "rgba(249,115,22,0.12)" : colors.surfaceSecondary, borderColor: type === t.key ? colors.streak : colors.border }]}
                onPress={() => setType(t.key)}
              >
                <Text style={[styles.typeLabel, { color: colors.onSurface }]}>{t.label}</Text>
                <Text style={[styles.typeDesc, { color: colors.muted }]}>{t.desc}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {DURATIONS.map((d) => (
              <Pressable
                key={d}
                testID={`challenge-duration-${d}`}
                style={[styles.durBtn, { backgroundColor: duration === d ? colors.streak : colors.surfaceSecondary, borderColor: duration === d ? colors.streak : colors.border }]}
                onPress={() => setDuration(d)}
              >
                <Text style={[styles.durText, { color: duration === d ? "#fff" : colors.onSurface }]}>{d} days</Text>
              </Pressable>
            ))}
          </View>
          <Pressable testID="challenge-create-btn" style={[styles.submitBtn, { backgroundColor: colors.streak }]} onPress={create}>
            <Text style={styles.submitText}>Create Challenge</Text>
          </Pressable>
        </View>
      )}

      {challenges.length === 0 && (
        <Text style={[styles.emptyText, { color: colors.muted }]}>
          No challenges yet. Start one and let your friends compete — healthy rivalry, real results 🏆
        </Text>
      )}

      {challenges.map((ch) => (
        <View key={ch.id} style={[styles.chCard, card]} testID={`challenge-${ch.id}`}>
          <View style={styles.chHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.chTitle, { color: colors.onSurface }]}>{ch.title}</Text>
              <Text style={[styles.chMeta, { color: colors.muted }]}>
                {ch.type_label} · {ch.participant_count} joined · {ch.active ? `${ch.days_left}d left` : "Ended"}
              </Text>
            </View>
            {!ch.joined && ch.active ? (
              <Pressable testID={`challenge-join-${ch.id}`} style={[styles.joinBtn, { backgroundColor: colors.streak }]} onPress={() => join(ch.id)}>
                <Text style={styles.joinText}>Join</Text>
              </Pressable>
            ) : ch.joined ? (
              <View style={[styles.joinedBadge, { backgroundColor: "rgba(34,197,94,0.12)" }]}>
                <Text style={[styles.joinedText, { color: colors.brand }]}>Joined</Text>
              </View>
            ) : null}
          </View>

          {/* Leaderboard */}
          <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
            {ch.leaderboard.map((p: any, i: number) => (
              <View key={p.user_id} style={styles.lbRow} testID={`leaderboard-row-${ch.id}-${i}`}>
                <Text style={[styles.lbRank, { color: i === 0 ? colors.streak : colors.muted }]}>
                  {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}`}
                </Text>
                <Text style={[styles.lbName, { color: colors.onSurface }, p.user_id === user?.id && { fontWeight: "800" }]} numberOfLines={1}>
                  {p.user_id === user?.id ? "You" : p.display_name}
                </Text>
                <Text style={[styles.lbScore, { color: colors.onSurfaceSecondary }]}>{scoreLabel(ch, p.score)}</Text>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  createBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, height: 50, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.24)", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  createText: { fontSize: 14, fontWeight: "700", fontFamily: fonts.regular },
  form: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, gap: spacing.md, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  input: { height: 46, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.lg, fontSize: 14, fontFamily: fonts.regular },
  typeRow: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md },
  typeLabel: { fontSize: 14, fontWeight: "700", fontFamily: fonts.regular },
  typeDesc: { fontSize: 11, fontFamily: fonts.regular, marginTop: 1 },
  durBtn: { flex: 1, height: 40, borderRadius: radius.pill, borderWidth: 1, borderBottomWidth: 3, alignItems: "center", justifyContent: "center" },
  durText: { fontSize: 13, fontWeight: "700", fontFamily: fonts.regular },
  submitBtn: { height: 46, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  submitText: { color: "#fff", fontSize: 14, fontWeight: "700", fontFamily: fonts.regular },
  emptyText: { fontSize: 13, fontFamily: fonts.regular, textAlign: "center", paddingVertical: spacing.md, paddingHorizontal: spacing.xl, lineHeight: 19 },
  chCard: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  chHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  chTitle: { fontSize: 15, fontWeight: "800", fontFamily: fonts.regular },
  chMeta: { fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
  joinBtn: { paddingHorizontal: spacing.lg, height: 34, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  joinText: { color: "#fff", fontSize: 13, fontWeight: "700", fontFamily: fonts.regular },
  joinedBadge: { paddingHorizontal: spacing.md, height: 28, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  joinedText: { fontSize: 12, fontWeight: "700", fontFamily: fonts.regular },
  lbRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  lbRank: { width: 28, fontSize: 14, fontWeight: "800", fontFamily: fonts.regular },
  lbName: { flex: 1, fontSize: 13, fontWeight: "600", fontFamily: fonts.regular },
  lbScore: { fontSize: 13, fontWeight: "800", fontFamily: fonts.regular },
});
