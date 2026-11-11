import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme, type ThemeMode } from "@/src/context/ThemeContext";
import { fonts, radius, spacing } from "@/src/theme";

const options: readonly { mode: ThemeMode; icon: "sunny" | "moon"; label: string }[] = [
  { mode: "light", icon: "sunny", label: "Light" },
  { mode: "dark", icon: "moon", label: "Dark" },
];

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { colors, mode, setMode } = useTheme();
  return (
    <View style={[styles.track, compact && styles.trackCompact, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]} accessibilityRole="radiogroup">
      {options.map((option) => {
        const selected = option.mode === mode;
        return (
          <Pressable
            key={option.mode}
            testID={`theme-${option.mode}`}
            onPress={() => setMode(option.mode)}
            accessibilityRole="radio"
            accessibilityLabel={`${option.label} theme`}
            accessibilityState={{ selected }}
            style={({ pressed }) => [styles.option, compact && styles.optionCompact, { backgroundColor: selected ? colors.card : "transparent", borderColor: selected ? colors.border : "transparent" }, pressed && styles.pressed]}
          >
            <Ionicons name={option.icon} size={compact ? 15 : 17} color={selected ? colors.brand : colors.muted} />
            {!compact && <Text style={[styles.label, { color: selected ? colors.onSurface : colors.muted }]}>{option.label}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", gap: spacing.xs, padding: spacing.xs, borderWidth: 1, borderRadius: radius.md },
  trackCompact: { padding: 3, alignSelf: "flex-start" },
  option: { flex: 1, minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, borderWidth: 1, borderRadius: radius.sm },
  optionCompact: { flex: 0, width: 36, minHeight: 34 },
  label: { fontFamily: fonts.regular, fontSize: 13, fontWeight: "700" },
  pressed: { transform: [{ scale: 0.96 }], opacity: 0.86 },
});
