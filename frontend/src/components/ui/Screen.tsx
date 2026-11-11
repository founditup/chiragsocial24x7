import React from "react";
import { ScrollView, ScrollViewProps, StyleSheet, View, ViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/src/context/ThemeContext";
import { spacing } from "@/src/theme";

type ScreenProps = ViewProps & {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  scrollProps?: Omit<ScrollViewProps, "contentContainerStyle">;
};

export function Screen({ children, scroll = false, padded = true, style, scrollProps, ...props }: ScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const contentStyle = [
    styles.content,
    padded && styles.padded,
    { paddingTop: insets.top + (padded ? spacing.lg : 0), paddingBottom: insets.bottom + (padded ? spacing.lg : 0) },
  ];

  if (scroll) {
    return (
      <ScrollView
        {...scrollProps}
        style={[styles.root, { backgroundColor: colors.surface }, style]}
        contentContainerStyle={contentStyle}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    );
  }

  return <View {...props} style={[styles.root, contentStyle, { backgroundColor: colors.surface }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1 },
  padded: { paddingHorizontal: spacing.lg },
});
