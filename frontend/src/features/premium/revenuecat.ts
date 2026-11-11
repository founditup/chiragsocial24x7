import { Platform } from "react-native";
import Purchases, {
  LOG_LEVEL,
  type CustomerInfo,
  type PurchasesPackage,
} from "react-native-purchases";

export const REVENUECAT_ENTITLEMENT_ID =
  process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID || "premium";

export type RevenueCatPlan = "monthly" | "quarterly" | "yearly";

export type RevenueCatProduct = {
  plan: RevenueCatPlan;
  identifier: string;
  title: string;
  description: string;
  priceString: string;
};

export type RevenueCatEntitlement = {
  active: boolean;
  plan: RevenueCatPlan | null;
  activatedAt: string | null;
  expiresAt: string | null;
  willRenew: boolean;
  isSandbox: boolean;
  managementUrl: string | null;
};

let configured = false;
let configuredUserId: string | null = null;

function apiKey() {
  const platformKey = Platform.select({
    ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY,
    android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY,
    web: process.env.EXPO_PUBLIC_REVENUECAT_WEB_API_KEY,
  });
  if (platformKey) return platformKey;
  return __DEV__ ? process.env.EXPO_PUBLIC_REVENUECAT_TEST_API_KEY || "" : "";
}

function normalizedUserId(ownerId: string) {
  return ownerId && ownerId !== "local" ? ownerId : "breaksy-local";
}

export function hasRevenueCatConfiguration() {
  return Boolean(apiKey());
}

export async function configureRevenueCat(ownerId: string) {
  const key = apiKey();
  if (!key) return false;

  const userId = normalizedUserId(ownerId);
  if (!configured) {
    Purchases.configure({ apiKey: key, appUserID: userId });
    configured = true;
    configuredUserId = userId;
    if (__DEV__) await Purchases.setLogLevel(LOG_LEVEL.DEBUG);
    return true;
  }

  if (configuredUserId !== userId) {
    await Purchases.logIn(userId);
    configuredUserId = userId;
  }
  return true;
}

function planFromProduct(productIdentifier: string): RevenueCatPlan {
  const identifier = productIdentifier.toLowerCase();
  if (identifier.includes("quarter") || identifier.includes("three_month") || identifier.includes("3month")) return "quarterly";
  if (identifier.includes("yearly") || identifier.includes("annual")) return "yearly";
  return "monthly";
}

export function entitlementFromCustomerInfo(customerInfo: CustomerInfo): RevenueCatEntitlement {
  const entitlement = customerInfo.entitlements.active[REVENUECAT_ENTITLEMENT_ID];
  if (!entitlement?.isActive) {
    return {
      active: false,
      plan: null,
      activatedAt: null,
      expiresAt: null,
      willRenew: false,
      isSandbox: false,
      managementUrl: customerInfo.managementURL,
    };
  }
  return {
    active: true,
    plan: planFromProduct(entitlement.productIdentifier),
    activatedAt: entitlement.originalPurchaseDate,
    expiresAt: entitlement.expirationDate,
    willRenew: entitlement.willRenew,
    isSandbox: entitlement.isSandbox,
    managementUrl: customerInfo.managementURL,
  };
}

export async function fetchRevenueCatEntitlement(ownerId: string) {
  if (!(await configureRevenueCat(ownerId))) return null;
  return entitlementFromCustomerInfo(await Purchases.getCustomerInfo());
}

function productFromPackage(plan: RevenueCatPlan, item: PurchasesPackage | null): RevenueCatProduct | null {
  if (!item) return null;
  return {
    plan,
    identifier: item.product.identifier,
    title: item.product.title,
    description: item.product.description,
    priceString: item.product.priceString,
  };
}

export async function fetchRevenueCatProducts(ownerId: string) {
  if (!(await configureRevenueCat(ownerId))) return [];
  const offering = (await Purchases.getOfferings()).current;
  if (!offering) return [];
  await Purchases.trackCustomPaywallImpression({ offering });
  return [
    productFromPackage("monthly", offering.monthly),
    productFromPackage("quarterly", offering.threeMonth),
    productFromPackage("yearly", offering.annual),
  ].filter((product): product is RevenueCatProduct => Boolean(product));
}

export async function purchaseRevenueCatPlan(ownerId: string, plan: RevenueCatPlan) {
  if (!(await configureRevenueCat(ownerId))) {
    throw new Error("Purchases are not configured for this build yet.");
  }
  if (Platform.OS === "web" && !process.env.EXPO_PUBLIC_REVENUECAT_WEB_API_KEY) {
    throw new Error("Secure checkout is available in the iOS and Android app.");
  }
  const offering = (await Purchases.getOfferings()).current;
  const selectedPackage = plan === "quarterly"
    ? offering?.threeMonth
    : plan === "yearly"
      ? offering?.annual
      : offering?.monthly;
  if (!selectedPackage) throw new Error("This plan is not available for the current store.");
  const result = await Purchases.purchasePackage(selectedPackage);
  return entitlementFromCustomerInfo(result.customerInfo);
}

export async function restoreRevenueCatPurchases(ownerId: string) {
  if (!(await configureRevenueCat(ownerId))) {
    throw new Error("Purchases are not configured for this build yet.");
  }
  if (Platform.OS === "web" && !process.env.EXPO_PUBLIC_REVENUECAT_WEB_API_KEY) {
    throw new Error("Restore purchases from the iOS or Android app.");
  }
  return entitlementFromCustomerInfo(await Purchases.restorePurchases());
}
