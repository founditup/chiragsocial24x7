import { Platform } from "react-native";
import { supabase } from "@/src/lib/supabase";
import { storage } from "@/src/utils/storage";

type PendingEvent = {
  user_id: string;
  session_id: string;
  event_name: string;
  feature: string;
  route: string;
  platform: "web" | "ios" | "android";
  properties: Record<string, string | number | boolean>;
  occurred_at: string;
};
const queueKey = "breaksy.analytics.queue.v1";
const sessionKey = "breaksy.analytics.session.v1";

function cleanToken(value: string, fallback: string, max: number) {
  const cleaned = value.toLowerCase().replace(/[^a-z0-9_-]/g, "_").replace(/_+/g, "_").slice(0, max);
  return cleaned.length >= 2 ? cleaned : fallback;
}

async function sessionId() {
  const existing = await storage.getItem<string>(sessionKey, "");
  if (existing) return existing;
  const created = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-0000-4000-8000-${Math.random().toString(16).slice(2).padEnd(12, "0").slice(0, 12)}`;
  await storage.setItem(sessionKey, created);
  return created;
}

async function readQueue(): Promise<PendingEvent[]> {
  const raw = await storage.getItem<string>(queueKey, "[]");
  try { return JSON.parse(raw || "[]") as PendingEvent[]; } catch { return []; }
}

async function saveQueue(items: PendingEvent[]) {
  await storage.setItem(queueKey, JSON.stringify(items.slice(-100)));
}

let flushInFlight: Promise<void> | null = null;

async function flushQueue(userId: string) {
  if (flushInFlight) return flushInFlight;
  flushInFlight = (async () => {
    const queued = await readQueue();
    const owned = queued.filter((event) => event.user_id === userId).slice(0, 50);
    if (!owned.length) return;
    const { error } = await supabase.from("qb_analytics_events").insert(owned);
    if (error) return;
    const sent = new Set(owned.map((event) => `${event.session_id}:${event.occurred_at}:${event.event_name}`));
    await saveQueue(queued.filter((event) => !sent.has(`${event.session_id}:${event.occurred_at}:${event.event_name}`)));
  })();
  try {
    await flushInFlight;
  } finally {
    flushInFlight = null;
  }
}

export async function trackEvent(eventName: string, feature: string, route = "/", properties: PendingEvent["properties"] = {}) {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) return;
  const event: PendingEvent = {
    user_id: userId,
    session_id: await sessionId(),
    event_name: cleanToken(eventName, "event", 64), feature: cleanToken(feature, "other", 48),
    route: route.slice(0, 160) || "/", platform: Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web",
    properties: Object.fromEntries(Object.entries(properties).slice(0, 12)), occurred_at: new Date().toISOString(),
  };
  const pending = [...(await readQueue()), event];
  await saveQueue(pending);
  await flushQueue(userId);
}

export function featureFromRoute(route: string) {
  if (/social|group|chat/.test(route)) return "community";
  if (/craving|panic/.test(route)) return "craving_support";
  if (route.includes("journal")) return "journal";
  if (/game|play/.test(route)) return "games";
  if (/stat|journey/.test(route)) return "progress";
  if (route.includes("onboarding")) return "onboarding";
  if (/profile|privacy/.test(route)) return "profile";
  return "home";
}
