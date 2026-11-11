import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Confetti from "@/src/components/Confetti";
import { useToast } from "@/src/components/Toast";
import { EditorialHero } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { cachePremiumEntitlement, type PremiumPlan, usePremiumEntitlement } from "@/src/features/premium/entitlement";
import {
  fetchRevenueCatProducts,
  hasRevenueCatConfiguration,
  purchaseRevenueCatPlan,
  restoreRevenueCatPurchases,
  type RevenueCatProduct,
} from "@/src/features/premium/revenuecat";
import { fonts, radius, spacing } from "@/src/theme";

const FEATURES = [
  { icon: "chatbubble-ellipses", text: "Unlimited AI Buddy - Your 24/7 quit coach, day and night." },
  { icon: "compass-outline", text: "Your Full Quit Plan - A 2-year roadmap based on your triggers and habits." },
  { icon: "camera-outline", text: "Daily Glow-Up - Unlimited private progress selfies and your personal timeline." },
  { icon: "game-controller-outline", text: "Craving Crush - Play level 3 and beyond to help pass cravings." },
  { icon: "sparkles-outline", text: "Foxy Evolution - Unlock level 3 hoodie, chain, and legendary cape." },
];
const USD_PRICES: Record<PremiumPlan, string> = {
  monthly: "$9.99",
  quarterly: "$21.99",
  yearly: "$59.99",
};

export default function Premium() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [busy, setBusy] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<PremiumPlan>("yearly");
  const [products, setProducts] = useState<RevenueCatProduct[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const ownerId = user?.id || "local";
  const { entitlement, isPremium, shouldShowAds, refresh } = usePremiumEntitlement(ownerId);
  const storeConfigured = hasRevenueCatConfiguration();
  const checkoutSupported = storeConfigured && (Platform.OS !== "web" || Boolean(process.env.EXPO_PUBLIC_REVENUECAT_WEB_API_KEY));
  const selectedProduct = products.find((product) => product.plan === selectedPlan);
  const checkoutAvailable = checkoutSupported && Boolean(selectedProduct) && !productsLoading;
  const priceFor = (plan: PremiumPlan) => products.find((product) => product.plan === plan)?.priceString || USD_PRICES[plan];
  const plans = [
    {
      key: "monthly" as const,
      label: "Monthly",
      eyebrow: "Most flexible",
      price: priceFor("monthly"),
      per: "/ month",
      detail: "A steady month of guided support.",
    },
    {
      key: "quarterly" as const,
      label: "Quarterly",
      eyebrow: "Three months",
      price: priceFor("quarterly"),
      per: "/ 3 months",
      detail: "Room to build a lasting routine.",
    },
    {
      key: "yearly" as const,
      label: "Yearly",
      eyebrow: "Best value",
      price: priceFor("yearly"),
      per: "/ year",
      detail: "Commit to lasting change and save more.",
    },
  ];

  useEffect(() => {
    let active = true;
    void fetchRevenueCatProducts(ownerId)
      .then((next) => { if (active) setProducts(next); })
      .catch(() => undefined)
      .finally(() => { if (active) setProductsLoading(false); });
    return () => { active = false; };
  }, [ownerId]);

  useEffect(() => {
    if (productsLoading || products.length === 0 || products.some((product) => product.plan === selectedPlan)) return;
    setSelectedPlan(products[0].plan);
  }, [products, productsLoading, selectedPlan]);

  const buy = async (plan: PremiumPlan) => {
    setBusy(plan);
    try {
      const next = await purchaseRevenueCatPlan(ownerId, plan);
      await cachePremiumEntitlement(ownerId, next);
      await refresh();
      setCelebrate(true);
      toast.show("Welcome to Premium!", "success");
      setTimeout(() => setCelebrate(false), 3800);
    } catch (e: any) {
      if (!e?.userCancelled) toast.show(e?.message || "The purchase could not be completed.", "error");
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    setBusy("restore");
    try {
      const next = await restoreRevenueCatPurchases(ownerId);
      await cachePremiumEntitlement(ownerId, next);
      await refresh();
      toast.show(next.active ? "Premium access restored." : "No active purchases were found.", next.active ? "success" : "info");
    } catch (e: any) {
      toast.show(e?.message || "Purchases could not be restored.", "error");
    } finally {
      setBusy(null);
    }
  };

  const card = { backgroundColor: colors.card, borderColor: colors.border };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary }} testID="premium-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.md, borderBottomColor: colors.border, backgroundColor: colors.surfaceSecondary }]}>
        <Pressable testID="premium-back-btn" onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="close" size={24} color={colors.onSurface} />
        </Pressable>
        <Text style={[styles.title, { color: colors.onSurface }]}>Breaksy Premium</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120, gap: spacing.md }} showsVerticalScrollIndicator={false}>
        <EditorialHero
          variant="community"
          icon="star"
          kicker="Breaksy membership"
          title={isPremium ? "You're Premium!" : "Give your recovery every advantage."}
          body={isPremium
            ? "Your Premium membership is active — ads are disabled on this device."
            : "Keep your progress going with unlimited Buddy, your quit plan, private selfies, and every Foxy evolution."}
          height={230}
        />

        <View style={styles.trustRow}>
          <View style={[styles.trustPill, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name="shield-checkmark" size={15} color={colors.brand} />
            <Text style={[styles.trustText, { color: colors.onSurfaceSecondary }]}>Secure checkout</Text>
          </View>
          <View style={[styles.trustPill, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name="globe-outline" size={15} color={colors.brand} />
            <Text style={[styles.trustText, { color: colors.onSurfaceSecondary }]}>Local currency</Text>
          </View>
        </View>

        <View style={[styles.featureCard, card]}>
          {FEATURES.map((f) => (
            <View key={f.text} style={styles.featureRow}>
              <View style={[styles.featureIcon, { backgroundColor: "rgba(34,197,94,0.12)" }]}>
                <Ionicons name={f.icon as any} size={18} color={colors.brand} />
              </View>
              <Text style={[styles.featureText, { color: colors.onSurface }]}>{f.text}</Text>
            </View>
          ))}
        </View>

        {!isPremium && (
          <View style={{ gap: spacing.md }}>
            <View style={styles.planHeading}>
              <View>
                <Text style={[styles.planEyebrow, { color: colors.brand }]}>CHOOSE YOUR PLAN</Text>
                <Text style={[styles.planHeadingTitle, { color: colors.onSurface }]}>Support that fits your pace</Text>
              </View>
              <Ionicons name="sparkles" size={22} color={colors.streak} />
            </View>
            {plans.map((p) => (
              <Pressable
                key={p.key}
                testID={`premium-plan-${p.key}`}
                style={[styles.planCard, card, selectedPlan === p.key && { borderColor: colors.brand, borderWidth: 2 }]}
                onPress={() => setSelectedPlan(p.key)}
                disabled={!!busy}
              >
                <View style={[styles.radioOuter, { borderColor: selectedPlan === p.key ? colors.brand : colors.border }]}> 
                  {selectedPlan === p.key && <View style={[styles.radioInner, { backgroundColor: colors.brand }]} />}
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                    <Text style={[styles.planLabel, { color: colors.onSurface }]}>{p.label}</Text>
                    {p.key === "yearly" && (
                      <View style={[styles.bestBadge, { backgroundColor: colors.streak }]}>
                        <Text style={styles.bestText}>BEST VALUE</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.planMeta, { color: colors.muted }]}>{p.eyebrow}</Text>
                  <Text style={[styles.planPrice, { color: colors.brand }]}>
                    {p.price}<Text style={[styles.planPer, { color: colors.muted }]}> {p.per}</Text>
                  </Text>
                  <Text style={[styles.planSaving, { color: p.key === "yearly" ? colors.success : colors.onSurfaceSecondary }]}>{p.detail}</Text>
                </View>
              </Pressable>
            ))}
            <Pressable testID="premium-continue-btn" style={[styles.continueBtn, { backgroundColor: colors.brand, opacity: checkoutAvailable ? 1 : 0.55 }]} onPress={() => buy(selectedPlan)} disabled={!!busy || !checkoutAvailable}>
              {busy ? <ActivityIndicator color="#FFFFFF" /> : <><Text style={styles.continueText}>Continue with {selectedPlan === "quarterly" ? "Quarterly" : selectedPlan === "yearly" ? "Yearly" : "Monthly"}</Text><Ionicons name="arrow-forward" size={19} color="#FFFFFF" /></>}
            </Pressable>
            <Pressable testID="premium-restore-btn" style={[styles.restoreBtn, { opacity: checkoutSupported ? 1 : 0.55 }]} onPress={restore} disabled={!!busy || !checkoutSupported}>
              <Ionicons name="refresh" size={17} color={colors.brand} />
              <Text style={[styles.restoreText, { color: colors.brand }]}>Restore purchases</Text>
            </Pressable>
          </View>
        )}

        <View style={[styles.warnCard, { backgroundColor: colors.surfaceTertiary, borderColor: colors.border }]} testID="premium-entitlement-status">
          <Ionicons name={shouldShowAds ? "megaphone-outline" : "shield-checkmark"} size={18} color={shouldShowAds ? colors.warning : colors.success} />
          <Text style={[styles.warnText, { color: colors.onSurfaceSecondary }]}>
            {shouldShowAds ? "Free plan: eligible ad placements may be shown." : "Premium entitlement active: all eligible ad placements are disabled."}
          </Text>
        </View>

        <Text style={[styles.finePrint, { color: colors.muted }]}> 
          {productsLoading
            ? "Loading secure store prices…"
            : Platform.OS === "web" && !process.env.EXPO_PUBLIC_REVENUECAT_WEB_API_KEY
              ? "Purchases and restores are completed securely in the iOS or Android app."
              : hasRevenueCatConfiguration()
                ? "Prices are loaded from your app store's current offering. Payments are processed by Apple or Google and access is verified by RevenueCat."
                : "Store checkout will be available when this build receives its RevenueCat public SDK key."}
        </Text>
        {products.length === 0 && (
          <Text style={[styles.finePrint, { color: colors.muted }]}>Shown prices are USD reference prices. Checkout becomes available only when matching products and local prices are configured in the app store.</Text>
        )}

        {isPremium && entitlement.managementUrl && (
          <Pressable style={styles.restoreBtn} onPress={() => Linking.openURL(entitlement.managementUrl!)}>
            <Ionicons name="settings-outline" size={17} color={colors.brand} />
            <Text style={[styles.restoreText, { color: colors.brand }]}>Manage subscription</Text>
          </Pressable>
        )}
      </ScrollView>

      {celebrate && <Confetti />}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  backBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, fontWeight: "800", fontFamily: fonts.regular },
  hero: { minHeight: 250, borderRadius: radius.lg, padding: spacing.xl, alignItems: "center", justifyContent: "flex-end", gap: spacing.sm, overflow: "hidden", backgroundColor: "rgba(3,25,40,0.55)", borderWidth: 1, borderColor: "rgba(255,255,255,0.35)", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  heroImage: { opacity: 0.58 },
  heroTitle: { color: "#FFFFFF", fontSize: 26, fontWeight: "800", fontFamily: fonts.regular },
  heroSub: { color: "#E8FFFA", fontSize: 13, textAlign: "center", lineHeight: 19, fontFamily: fonts.regular },
  featureCard: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, gap: spacing.md, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  trustRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  trustPill: { minHeight: 38, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: spacing.md },
  trustText: { fontSize: 12, fontWeight: "700", fontFamily: fonts.regular },
  featureRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  featureIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  featureText: { fontSize: 14, fontWeight: "600", fontFamily: fonts.regular, flex: 1 },
  planHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.xs, marginTop: spacing.sm },
  planEyebrow: { fontSize: 10, fontWeight: "800", letterSpacing: 0.8, fontFamily: fonts.regular },
  planHeadingTitle: { fontSize: 20, fontWeight: "800", fontFamily: fonts.regular, marginTop: 3 },
  planCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.lg, borderWidth: 1, padding: spacing.lg, minHeight: 104, boxShadow: "0 6px 18px rgba(19,35,31,0.07)", elevation: 2 },
  radioOuter: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  radioInner: { width: 12, height: 12, borderRadius: 6 },
  planLabel: { fontSize: 16, fontWeight: "800", fontFamily: fonts.regular },
  planMeta: { fontSize: 11, fontWeight: "600", fontFamily: fonts.regular, marginTop: 3 },
  planPrice: { fontSize: 22, fontWeight: "800", fontFamily: fonts.regular, marginTop: 2 },
  planPer: { fontSize: 12, fontWeight: "600" },
  planSaving: { fontSize: 11, lineHeight: 16, fontWeight: "600", fontFamily: fonts.regular, marginTop: spacing.xs },
  continueBtn: { height: 58, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.28)", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  continueText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800", fontFamily: fonts.regular },
  restoreBtn: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm },
  restoreText: { fontSize: 13, fontWeight: "800", fontFamily: fonts.regular },
  bestBadge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill },
  bestText: { color: "#fff", fontSize: 9, fontWeight: "800", letterSpacing: 0.5, fontFamily: fonts.regular },
  warnCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.md, borderWidth: 1, padding: spacing.lg },
  warnText: { fontSize: 12, lineHeight: 17, fontFamily: fonts.regular, flex: 1 },
  finePrint: { fontSize: 11, textAlign: "center", fontFamily: fonts.regular },
});
