import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { getLocalSyncStatus, setCloudSyncEnabled, syncPendingMutations } from "@/src/api/client";
import { localFirst } from "@/src/api/local-first";
import { useTheme } from "@/src/context/ThemeContext";
import { fonts, radius, spacing } from "@/src/theme";

export function SyncControl() {
  const { colors } = useTheme();
  const [enabled, setEnabled] = useState(true);
  const [pending, setPending] = useState(0);

  const refresh = useCallback(async () => {
    const status = await getLocalSyncStatus();
    setEnabled(status.enabled);
    setPending(status.pending);
  }, []);

  useEffect(() => {
    refresh();
    return localFirst.subscribe(refresh);
  }, [refresh]);

  const choose = async (next: boolean) => {
    await setCloudSyncEnabled(next);
    if (next) await syncPendingMutations();
    refresh();
  };

  return (
    <View style={styles.root} accessibilityLabel="Local data and cloud sync settings">
      <View style={styles.headingRow}>
        <View style={[styles.iconWell, { backgroundColor: colors.surfaceTertiary, borderColor: colors.border }]}>
          <Ionicons name="cloud-done" size={19} color={colors.brand} />
        </View>
        <View style={styles.copy}>
          <Text style={[styles.title, { color: colors.onSurface }]}>Local-first data</Text>
          <Text style={[styles.subtitle, { color: colors.muted }]}>{pending ? `${pending} change${pending === 1 ? "" : "s"} waiting to sync` : "Saved on this device"}</Text>
        </View>
      </View>
      <View style={[styles.segment, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
        <Pressable onPress={() => choose(false)} style={[styles.option, !enabled && { backgroundColor: colors.card, borderColor: colors.border }]} accessibilityRole="button" accessibilityState={{ selected: !enabled }}>
          <Ionicons name="phone-portrait" size={16} color={!enabled ? colors.brand : colors.muted} />
          <Text style={[styles.optionText, { color: !enabled ? colors.onSurface : colors.muted }]}>This device</Text>
        </Pressable>
        <Pressable onPress={() => choose(true)} style={[styles.option, enabled && { backgroundColor: colors.brand, borderColor: colors.brand }]} accessibilityRole="button" accessibilityState={{ selected: enabled }}>
          <Ionicons name="sync" size={16} color={enabled ? colors.onBrand : colors.muted} />
          <Text style={[styles.optionText, { color: enabled ? colors.onBrand : colors.muted }]}>Cloud sync</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md, padding: spacing.md },
  headingRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  iconWell: { width: 42, height: 42, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1 },
  title: { fontFamily: fonts.regular, fontSize: 14, fontWeight: "800" },
  subtitle: { fontFamily: fonts.regular, fontSize: 11, marginTop: 2 },
  segment: { flexDirection: "row", padding: 4, borderRadius: radius.md, borderWidth: 1, gap: 4 },
  option: { flex: 1, minHeight: 42, borderRadius: radius.sm, borderWidth: 1, borderColor: "transparent", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  optionText: { fontFamily: fonts.regular, fontSize: 12, fontWeight: "800" },
});

