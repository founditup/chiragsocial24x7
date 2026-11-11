import React from "react";
import { ActivityIndicator, Pressable, PressableProps, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";

import { useTheme } from "@/src/context/ThemeContext";
import { fonts, radius, spacing } from "@/src/theme";

type ButtonProps = Omit<PressableProps, "children" | "style"> & {
  label: string;
  loading?: boolean;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  fullWidth?: boolean;
};

export function Button({ label, loading = false, disabled, variant = "primary", fullWidth = true, onPressIn, ...props }: ButtonProps) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;
  const palette = {
    primary: { backgroundColor: colors.brand, borderColor: "rgba(255,255,255,0.30)", color: colors.onBrand },
    secondary: { backgroundColor: colors.card, borderColor: colors.border, color: colors.onSurface },
    ghost: { backgroundColor: "transparent", borderColor: "transparent", color: colors.brand },
    danger: { backgroundColor: colors.error, borderColor: colors.error, color: "#FFFFFF" },
  }[variant];

  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPressIn={(event) => {
        void Haptics.selectionAsync().catch(() => undefined);
        onPressIn?.(event);
      }}
      style={({ pressed }) => [
        styles.button,
        !fullWidth && styles.compact,
        palette,
        pressed && styles.pressed,
        isDisabled && styles.dimmed,
      ]}
    >
      <View style={styles.content}>
        {loading ? <ActivityIndicator color={palette.color} size="small" /> : null}
        <Text style={[styles.label, { color: palette.color }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 56, alignItems: "center", justifyContent: "center", borderWidth: 1, borderBottomWidth: 3, borderRadius: radius.md, paddingHorizontal: spacing.xl, boxShadow: "0 7px 14px rgba(19,35,31,0.13)", elevation: 4 },
  compact: { alignSelf: "flex-start" },
  content: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm },
  label: { fontFamily: fonts.regular, fontWeight: "800", fontSize: 15 },
  pressed: { transform: [{ translateY: 2 }, { scale: 0.994 }], opacity: 0.94, borderBottomWidth: 1, boxShadow: "0 2px 5px rgba(19,35,31,0.10)", elevation: 1 },
  dimmed: { opacity: 0.58 },
});
