import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React from "react";
import { Pressable, PressableProps, StyleSheet } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { radius } from "@/src/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
type IconButtonProps = Omit<PressableProps, "children" | "style"> & {
  icon: IconName;
  label: string;
  size?: number;
  variant?: "default" | "subtle" | "danger";
};

export function IconButton({ icon, label, size = 22, disabled, variant = "default", onPressIn, ...props }: IconButtonProps) {
  const { colors } = useTheme();
  const palette = {
    default: { backgroundColor: colors.surfaceSecondary, borderColor: colors.border, iconColor: colors.onSurface },
    subtle: { backgroundColor: "transparent", borderColor: "transparent", iconColor: colors.onSurface },
    danger: { backgroundColor: colors.error, borderColor: colors.error, iconColor: "#FFFFFF" },
  }[variant];

  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      hitSlop={8}
      onPressIn={(event) => {
        void Haptics.selectionAsync().catch(() => undefined);
        onPressIn?.(event);
      }}
      style={({ pressed }) => [styles.button, palette, pressed && styles.pressed, disabled && styles.dimmed]}
    >
      <Ionicons name={icon} size={size} color={palette.iconColor} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 46, height: 46, alignItems: "center", justifyContent: "center", borderWidth: 1, borderBottomWidth: 2, borderRadius: radius.md, boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  pressed: { transform: [{ translateY: 2 }, { scale: 0.98 }], opacity: 0.9, borderBottomWidth: 2, elevation: 2 },
  dimmed: { opacity: 0.55 },
});
