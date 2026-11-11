import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View, ViewProps } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { elevation, fonts, radius, spacing } from "@/src/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
type HeroVariant = "recovery" | "calm" | "community";

const heroImages = {
  recovery: require("../../../assets/images/illustrations/recovery-buddies.jpg"),
  calm: require("../../../assets/images/illustrations/calm-coach.jpg"),
  community: require("../../../assets/images/illustrations/friends-community.jpg"),
};

export function GlassSurface({ children, style, ...props }: ViewProps & { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <View {...props} style={[styles.surface, elevation.medium, { backgroundColor: colors.card, borderColor: colors.border }, style]}>{children}</View>;
}

export function ScreenHeading({ eyebrow, title, subtitle, action }: { eyebrow?: string; title: string; subtitle?: string; action?: React.ReactNode }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width <= 390;
  return (
    <View style={[styles.headingRow, compact && styles.headingRowCompact]}>
      <View style={styles.headingCopy}>
        {!!eyebrow && <Text style={[styles.eyebrow, { color: colors.brand }]}>{eyebrow}</Text>}
        <Text style={[styles.heading, compact && styles.headingCompact, { color: colors.onSurface }]}>{title}</Text>
        {!!subtitle && <Text style={[styles.subtitle, compact && styles.subtitleCompact, { color: colors.muted }]}>{subtitle}</Text>}
      </View>
      {action}
    </View>
  );
}

export function SectionHeading({ title, caption }: { title: string; caption?: string }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width <= 430;
  return (
    <View style={[styles.sectionRow, compact && styles.sectionRowCompact]}>
      <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>{title}</Text>
      {!!caption && <Text style={[styles.sectionCaption, compact && styles.sectionCaptionCompact, { color: colors.muted }]}>{caption}</Text>}
    </View>
  );
}

export function IconBadge({ name, color, backgroundColor, size = 18 }: { name: IconName; color: string; backgroundColor: string; size?: number }) {
  return <View style={[styles.iconBadge, { backgroundColor }]}><Ionicons name={name} size={size} color={color} /></View>;
}

export function EditorialHero({ variant, icon, kicker, title, body, height = 210, testID }: { variant: HeroVariant; icon: IconName; kicker: string; title: string; body?: string; height?: number; testID?: string }) {
  return (
    <View style={[styles.hero, { height }]} testID={testID}>
      <Image source={heroImages[variant]} contentFit="cover" contentPosition="center" style={StyleSheet.absoluteFill} />
      <LinearGradient colors={["rgba(7,28,28,0.08)", "rgba(7,28,28,0.90)"]} locations={[0.2, 1]} style={StyleSheet.absoluteFill} />
      <View style={styles.heroContent}>
        <View style={styles.heroIcon}><Ionicons name={icon} size={17} color="#FFFFFF" /></View>
        <Text style={styles.heroKicker}>{kicker}</Text>
        <Text style={styles.heroTitle}>{title}</Text>
        {!!body && <Text style={styles.heroBody}>{body}</Text>}
      </View>
    </View>
  );
}

export function ChoiceRow({ icon, title, subtitle, selected, onPress, testID }: { icon?: IconName; title: string; subtitle?: string; selected: boolean; onPress: () => void; testID?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.choice, elevation.low, { backgroundColor: selected ? colors.surfaceTertiary : colors.card, borderColor: selected ? colors.brand : colors.border }, pressed && styles.pressed]}
    >
      {!!icon && <IconBadge name={icon} color={selected ? colors.onBrand : colors.brand} backgroundColor={selected ? colors.brand : colors.surfaceTertiary} />}
      <View style={styles.choiceCopy}>
        <Text style={[styles.choiceTitle, { color: colors.onSurface }]}>{title}</Text>
        {!!subtitle && <Text style={[styles.choiceSubtitle, { color: colors.muted }]}>{subtitle}</Text>}
      </View>
      <Ionicons name={selected ? "checkmark-circle" : "ellipse-outline"} size={23} color={selected ? colors.brand : colors.border} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  surface: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg },
  headingRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.lg },
  headingRowCompact: { gap: spacing.md },
  headingCopy: { flex: 1 },
  eyebrow: { fontSize: 10, lineHeight: 15, fontWeight: "800", textTransform: "uppercase", fontFamily: fonts.regular },
  heading: { fontSize: 29, lineHeight: 35, fontWeight: "800", fontFamily: fonts.regular },
  headingCompact: { fontSize: 27, lineHeight: 33 },
  subtitle: { fontSize: 14, lineHeight: 20, marginTop: spacing.xs, fontFamily: fonts.regular },
  subtitleCompact: { fontSize: 13, lineHeight: 19 },
  sectionRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.md },
  sectionRowCompact: { flexDirection: "column", alignItems: "flex-start", justifyContent: "flex-start", gap: 2 },
  sectionTitle: { fontSize: 18, lineHeight: 24, fontWeight: "800", fontFamily: fonts.regular },
  sectionCaption: { fontSize: 11, lineHeight: 16, fontWeight: "600", fontFamily: fonts.regular },
  sectionCaptionCompact: { fontSize: 12, lineHeight: 17, fontWeight: "500" },
  iconBadge: { width: 38, height: 38, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  hero: { width: "100%", borderRadius: radius.lg, overflow: "hidden", backgroundColor: "#173F3E", boxShadow: "0 14px 30px rgba(19,35,31,0.14)", elevation: 5 },
  heroContent: { flex: 1, justifyContent: "flex-end", padding: spacing.xl },
  heroIcon: { width: 36, height: 36, borderRadius: radius.sm, backgroundColor: "rgba(22,124,104,0.92)", alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  heroKicker: { color: "#9BE8D4", fontSize: 10, lineHeight: 15, fontWeight: "800", textTransform: "uppercase", fontFamily: fonts.regular },
  heroTitle: { color: "#FFFFFF", fontSize: 22, lineHeight: 28, fontWeight: "800", fontFamily: fonts.regular, marginTop: 3, maxWidth: 330 },
  heroBody: { color: "rgba(255,255,255,0.75)", fontSize: 12, lineHeight: 18, fontFamily: fonts.regular, marginTop: spacing.sm, maxWidth: 330 },
  choice: { minHeight: 72, flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md },
  choiceCopy: { flex: 1 },
  choiceTitle: { fontSize: 15, lineHeight: 20, fontWeight: "800", fontFamily: fonts.regular },
  choiceSubtitle: { fontSize: 12, lineHeight: 17, marginTop: 2, fontFamily: fonts.regular },
  pressed: { transform: [{ scale: 0.985 }], opacity: 0.92 },
});
