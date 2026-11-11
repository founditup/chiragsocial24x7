import React from "react";
import { StyleSheet, View, ViewProps } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { radius, spacing } from "@/src/theme";

type CardProps = ViewProps & { children: React.ReactNode; padded?: boolean };

export function Card({ children, padded = true, style, ...props }: CardProps) {
  const { colors } = useTheme();
  return <View {...props} style={[styles.card, padded && styles.padded, { backgroundColor: colors.card, borderColor: colors.border }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.md, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  padded: { padding: spacing.lg },
});
