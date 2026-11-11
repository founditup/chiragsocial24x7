import React from "react";
import { StyleSheet, Text, TextInput, TextInputProps, View } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { fonts, radius, spacing } from "@/src/theme";

type InputProps = TextInputProps & { label?: string; error?: string; hint?: string };

export function Input({ label, error, hint, style, placeholderTextColor, accessibilityLabel, ...props }: InputProps) {
  const { colors } = useTheme();
  const helpText = error || hint;
  return (
    <View style={styles.field}>
      {label ? <Text style={[styles.label, { color: colors.onSurface }]}>{label}</Text> : null}
      <TextInput
        {...props}
        accessibilityLabel={accessibilityLabel || label || props.placeholder}
        accessibilityState={{ disabled: props.editable === false }}
        placeholderTextColor={placeholderTextColor || colors.muted}
        style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.onSurface, borderColor: error ? colors.error : colors.border }, style]}
      />
      {helpText ? <Text style={[styles.help, { color: error ? colors.error : colors.muted }]}>{helpText}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  label: { fontFamily: fonts.regular, fontSize: 14, fontWeight: "700" },
  input: { minHeight: 54, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontFamily: fonts.regular, fontSize: 16, boxShadow: "0 8px 24px rgba(15,23,42,0.08)" },
  help: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18 },
});
