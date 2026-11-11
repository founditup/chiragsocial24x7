import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { fonts, spacing } from "@/src/theme";

export function LoadingState({ label = "Loading" }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.root} accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite">
      <ActivityIndicator size="large" color={colors.brand} />
      <Text style={[styles.label, { color: colors.muted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, padding: spacing.xxl },
  label: { fontFamily: fonts.regular, fontSize: 14, fontWeight: "600" },
});
