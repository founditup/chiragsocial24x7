import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { fonts, radius, spacing } from "@/src/theme";
import { Button } from "./Button";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
type EmptyStateProps = {
  title: string;
  description?: string;
  icon?: IconName;
  actionLabel?: string;
  onAction?: () => void;
};

export function EmptyState({ title, description, icon = "sparkles-outline", actionLabel, onAction }: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
      <View style={[styles.iconWrap, { backgroundColor: colors.surfaceTertiary }]}>
        <Ionicons name={icon} size={28} color={colors.brand} />
      </View>
      <Text style={[styles.title, { color: colors.onSurface }]}>{title}</Text>
      {description ? <Text style={[styles.description, { color: colors.muted }]}>{description}</Text> : null}
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} fullWidth={false} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: "center", borderWidth: 1, borderRadius: radius.md, padding: spacing.xl, gap: spacing.sm },
  iconWrap: { width: 56, height: 56, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, marginBottom: spacing.xs },
  title: { fontFamily: fonts.regular, fontSize: 16, fontWeight: "700", textAlign: "center" },
  description: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, textAlign: "center", maxWidth: 320 },
});
