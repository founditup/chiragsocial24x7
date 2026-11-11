import AsyncStorage from "@react-native-async-storage/async-storage";

export const JOURNEY_KINDS = ["overall", "smoking", "alcohol", "vaping"] as const;
export type JourneyKind = (typeof JOURNEY_KINDS)[number];

export type JourneyHistoryEntry = {
  startedAt: string;
  endedAt: string;
  days: number;
};

export type JourneyRecord = {
  kind: JourneyKind;
  startedAt: string;
  history: JourneyHistoryEntry[];
};

export type JourneyStore = {
  version: 1;
  updatedAt: string;
  journeys: Record<JourneyKind, JourneyRecord>;
};

const DAY_MS = 86_400_000;
const keyFor = (userId: string) => `breaksy.journeys.v1:${userId || "local"}`;

function validDate(value?: string | null) {
  return value && !Number.isNaN(new Date(value).getTime()) ? value : new Date().toISOString();
}

function createStore(initialStart?: string | null): JourneyStore {
  const startedAt = validDate(initialStart);
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    journeys: {
      overall: { kind: "overall", startedAt, history: [] },
      smoking: { kind: "smoking", startedAt, history: [] },
      alcohol: { kind: "alcohol", startedAt, history: [] },
      vaping: { kind: "vaping", startedAt, history: [] },
    },
  };
}

export async function loadJourneys(userId: string, initialStart?: string | null): Promise<JourneyStore> {
  const fallback = createStore(initialStart);
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    if (!raw) {
      await AsyncStorage.setItem(keyFor(userId), JSON.stringify(fallback));
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<JourneyStore>;
    const journeys = { ...fallback.journeys, ...(parsed.journeys || {}) };
    const normalized: JourneyStore = {
      version: 1,
      updatedAt: parsed.updatedAt || fallback.updatedAt,
      journeys: Object.fromEntries(JOURNEY_KINDS.map((kind) => [kind, {
        kind,
        startedAt: validDate(journeys[kind]?.startedAt || initialStart),
        history: Array.isArray(journeys[kind]?.history) ? journeys[kind].history : [],
      }])) as unknown as JourneyStore["journeys"],
    };
    return normalized;
  } catch {
    return fallback;
  }
}

export async function saveJourneys(userId: string, store: JourneyStore) {
  const next = { ...store, updatedAt: new Date().toISOString() };
  await AsyncStorage.setItem(keyFor(userId), JSON.stringify(next));
  return next;
}

export async function initializeJourneys(userId: string, startedAt: string) {
  const store = createStore(startedAt);
  await AsyncStorage.setItem(keyFor(userId), JSON.stringify(store));
  return store;
}

export async function resetJourney(userId: string, kind: JourneyKind, at = new Date()) {
  const store = await loadJourneys(userId);
  const current = store.journeys[kind];
  const endedAt = at.toISOString();
  const days = Math.max(0, Math.floor((at.getTime() - new Date(current.startedAt).getTime()) / DAY_MS));
  const next: JourneyStore = {
    ...store,
    journeys: {
      ...store.journeys,
      [kind]: {
        ...current,
        startedAt: endedAt,
        history: [{ startedAt: current.startedAt, endedAt, days }, ...current.history].slice(0, 20),
      },
    },
  };
  return saveJourneys(userId, next);
}

export function journeyDays(record?: JourneyRecord | null, now = Date.now()) {
  if (!record) return 0;
  const start = new Date(record.startedAt).getTime();
  return Number.isFinite(start) ? Math.max(0, Math.floor((now - start) / DAY_MS)) : 0;
}
