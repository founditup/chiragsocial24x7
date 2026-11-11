import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { fonts, radius, spacing } from "@/src/theme";

export type FoxAccessoryItem = {
  id: string;
  name: string;
  category: "accessory" | "outfit" | "background" | "seasonal";
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  premium?: boolean;
  limited?: boolean;
  coinPrice?: number;
  priceLabel?: string;
  levelRequired?: number;
};

type FoxAccessoryCardProps = {
  item: FoxAccessoryItem;
  owned?: boolean;
  equipped?: boolean;
  locked?: boolean;
  onPress?: () => void;
};

export function FoxAccessoryCard({ item, owned = false, equipped = false, locked = false, onPress }: FoxAccessoryCardProps) {
  const { colors, isDark } = useTheme();
  const action = equipped ? "Equipped" : owned ? "Equip" : locked ? `Level ${item.levelRequired}` : item.premium ? item.priceLabel : `${item.coinPrice ?? 0} coins`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.name}. ${action}`}
      accessibilityState={{ disabled: locked, selected: equipped }}
      disabled={locked}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.card, borderColor: equipped ? colors.brand : colors.border },
        equipped && styles.equipped,
        locked && styles.locked,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.preview, { backgroundColor: `${item.accent}${isDark ? "24" : "18"}` }]}>
        <View style={[styles.previewHalo, { backgroundColor: `${item.accent}18` }]} />
        <Ionicons name={item.icon} size={42} color={item.accent} />
        {equipped ? (
          <View style={[styles.check, { backgroundColor: colors.brand }]}>
            <Ionicons name="checkmark" size={12} color="#FFFFFF" />
          </View>
        ) : null}
      </View>

      <View style={styles.copy}>
        <View style={styles.labelRow}>
          <Text numberOfLines={1} style={[styles.name, { color: colors.onSurface }]}>{item.name}</Text>
          {item.limited ? <Ionicons name="time" size={13} color={colors.streak} /> : null}
        </View>
        <Text style={[styles.category, { color: colors.muted }]}>{item.category.toUpperCase()}</Text>

        <View style={styles.footer}>
          {item.premium ? (
            <View style={[styles.tag, { backgroundColor: isDark ? "rgba(240,122,90,0.14)" : "#FFF0EB" }]}>
              <Ionicons name="diamond" size={11} color={colors.streak} />
              <Text style={[styles.tagText, { color: colors.streak }]}>PREMIUM</Text>
            </View>
          ) : (
            <View style={[styles.tag, { backgroundColor: colors.surfaceTertiary }]}>
              <Ionicons name="ellipse" size={11} color="#D99A16" />
              <Text style={[styles.tagText, { color: colors.onSurfaceSecondary }]}>EARNED</Text>
            </View>
          )}
          <Text style={[styles.action, { color: equipped ? colors.success : locked ? colors.muted : colors.brand }]}>{action}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { width: "48.3%", minHeight: 218, borderWidth: 1, borderRadius: radius.md, overflow: "hidden", boxShadow: "0 5px 14px rgba(19,35,31,0.08)", elevation: 2 },
  equipped: { borderWidth: 2 },
  locked: { opacity: 0.5 },
  pressed: { transform: [{ translateY: 2 }], opacity: 0.92 },
  preview: { height: 116, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  previewHalo: { position: "absolute", width: 92, height: 92, borderRadius: 46 },
  check: { position: "absolute", top: spacing.sm, right: spacing.sm, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, padding: spacing.md, gap: 3 },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  name: { flex: 1, fontFamily: fonts.regular, fontSize: 13, fontWeight: "800" },
  category: { fontFamily: fonts.regular, fontSize: 8, fontWeight: "800", letterSpacing: 0.7 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4, marginTop: "auto", paddingTop: spacing.sm },
  tag: { flexDirection: "row", alignItems: "center", gap: 3, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 4 },
  tagText: { fontFamily: fonts.regular, fontSize: 7, fontWeight: "800", letterSpacing: 0.4 },
  action: { flexShrink: 1, fontFamily: fonts.regular, fontSize: 9, fontWeight: "800", textAlign: "right" },
});
