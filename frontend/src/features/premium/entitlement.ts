import { useCallback, useEffect, useState } from "react";

import { storage } from "@/src/utils/storage";
import {
  fetchRevenueCatEntitlement,
  type RevenueCatEntitlement,
} from "@/src/features/premium/revenuecat";

export type PremiumPlan = "monthly" | "quarterly" | "yearly";

export type PremiumEntitlement = {
  active: boolean;
  plan: PremiumPlan | null;
  activatedAt: string | null;
  expiresAt: string | null;
  willRenew: boolean;
  isSandbox: boolean;
  managementUrl: string | null;
  verifiedAt: string | null;
  source: "revenuecat" | "cache" | "none";
};

const listeners = new Set<() => void>();
const keyFor = (ownerId: string) => `breaksy.premium.v2:${ownerId || "local"}`;
const empty: PremiumEntitlement = {
  active: false,
  plan: null,
  activatedAt: null,
  expiresAt: null,
  willRenew: false,
  isSandbox: false,
  managementUrl: null,
  verifiedAt: null,
  source: "none",
};

function normalize(value: Partial<PremiumEntitlement> | null): PremiumEntitlement {
  if (!value?.active) return empty;
  const expired = value.expiresAt ? new Date(value.expiresAt).getTime() <= Date.now() : false;
  if (expired) return empty;
  return {
    active: true,
    plan: value.plan === "quarterly" || value.plan === "yearly" ? value.plan : "monthly",
    activatedAt: value.activatedAt || new Date().toISOString(),
    expiresAt: value.expiresAt || null,
    willRenew: Boolean(value.willRenew),
    isSandbox: Boolean(value.isSandbox),
    managementUrl: value.managementUrl || null,
    verifiedAt: value.verifiedAt || null,
    source: "cache",
  };
}

function fromRevenueCat(value: RevenueCatEntitlement): PremiumEntitlement {
  return {
    ...value,
    verifiedAt: new Date().toISOString(),
    source: "revenuecat",
  };
}

export async function getPremiumEntitlement(ownerId: string) {
  const raw = await storage.getItem<string>(keyFor(ownerId), "");
  let cached = empty;
  if (raw) {
    try { cached = normalize(JSON.parse(raw)); } catch { cached = empty; }
  }
  try {
    const remote = await fetchRevenueCatEntitlement(ownerId);
    if (!remote) return cached;
    const entitlement = fromRevenueCat(remote);
    await storage.setItem(keyFor(ownerId), JSON.stringify(entitlement));
    return entitlement;
  } catch {
    return cached;
  }
}

export async function cachePremiumEntitlement(ownerId: string, value: RevenueCatEntitlement) {
  const entitlement = fromRevenueCat(value);
  await storage.setItem(keyFor(ownerId), JSON.stringify(entitlement));
  listeners.forEach((listener) => listener());
  return entitlement;
}

export function shouldShowAds(entitlement: PremiumEntitlement | null | undefined) {
  return !entitlement?.active;
}

export function usePremiumEntitlement(ownerId: string) {
  const [entitlement, setEntitlement] = useState<PremiumEntitlement>(empty);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setEntitlement(await getPremiumEntitlement(ownerId));
    setLoading(false);
  }, [ownerId]);

  useEffect(() => {
    void refresh();
    listeners.add(refresh);
    return () => { listeners.delete(refresh); };
  }, [refresh]);

  return { entitlement, isPremium: entitlement.active, shouldShowAds: shouldShowAds(entitlement), loading, refresh };
}

export const TRIAL_DAYS = 7;
const DAY_MS = 86_400_000;
const trialKeyFor = (ownerId: string) => `breaksy.trial-start.v1:${ownerId || "local"}`;

export function trialDay(start: string, now = new Date()) {
  const started = new Date(start).getTime();
  if (!Number.isFinite(started)) return 1;
  return Math.max(1, Math.floor((now.getTime() - started) / DAY_MS) + 1);
}

/** A progress selfie is a trial feature only through journey day seven. */
export function canAddProgressSelfie(
  access: { isPremium: boolean; hasAccess: boolean; loading: boolean },
  journeyDay: number,
) {
  if (access.loading) return false;
  if (access.isPremium) return true;
  return access.hasAccess && Number.isFinite(journeyDay) && journeyDay >= 1 && journeyDay <= TRIAL_DAYS;
}

export function useFreemiumAccess(ownerId: string, accountCreatedAt?: string | null) {
  const { isPremium, loading: premiumLoading } = usePremiumEntitlement(ownerId);
  const [start, setStart] = useState<string | null>(null);
  const [trialLoading, setTrialLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setTrialLoading(true);
    void (async () => {
      const key = trialKeyFor(ownerId);
      const raw = await storage.getItem<string>(key, "");
      const stored = raw && Number.isFinite(new Date(raw).getTime()) ? raw : "";
      const candidate = accountCreatedAt && Number.isFinite(new Date(accountCreatedAt).getTime()) ? accountCreatedAt : null;
      const earliest = [stored, candidate].filter((value): value is string => !!value)
        .reduce((oldest, value) => new Date(value).getTime() < new Date(oldest).getTime() ? value : oldest, new Date().toISOString());
      if (!stored || new Date(earliest).getTime() < new Date(stored).getTime()) await storage.setItem(key, earliest);
      if (active) { setStart(earliest); setTrialLoading(false); }
    })();
    return () => { active = false; };
  }, [ownerId, accountCreatedAt]);

  const day = start ? trialDay(start) : 1;
  const loading = premiumLoading || trialLoading;
  return { isPremium, isTrial: !loading && day <= TRIAL_DAYS, hasAccess: !loading && (isPremium || day <= TRIAL_DAYS), day, loading };
}
