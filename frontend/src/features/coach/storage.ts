import AsyncStorage from "@react-native-async-storage/async-storage";

import { CoachMessage, CoachServiceError, StoredCoachState } from "./types";

const STORAGE_PREFIX = "breaksy.local-coach.v1";
const HISTORY_LIMIT = 200;

export function localDayKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}:${encodeURIComponent(userId || "local-guest")}`;
}

function validMessage(value: unknown): value is CoachMessage {
  if (!value || typeof value !== "object") return false;
  const message = value as Partial<CoachMessage>;
  return typeof message.id === "string"
    && (message.role === "user" || message.role === "assistant")
    && typeof message.content === "string"
    && typeof message.createdAt === "string";
}

export function emptyCoachState(now = new Date()): StoredCoachState {
  return { version: 1, history: [], usage: { dayKey: localDayKey(now), count: 0 } };
}

export async function readCoachState(userId: string, now = new Date()): Promise<StoredCoachState> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (!raw) return emptyCoachState(now);
    const parsed = JSON.parse(raw) as Partial<StoredCoachState>;
    const history = Array.isArray(parsed.history) ? parsed.history.filter(validMessage).slice(-HISTORY_LIMIT) : [];
    const savedUsage = parsed.usage;
    const today = localDayKey(now);
    const usage = savedUsage?.dayKey === today
      ? { dayKey: today, count: Math.max(0, Math.floor(Number(savedUsage.count) || 0)) }
      : { dayKey: today, count: 0 };
    return { version: 1, history, usage };
  } catch {
    throw new CoachServiceError("STORAGE_ERROR", "Buddy could not open your local conversation. Please try again.");
  }
}

export async function writeCoachState(userId: string, state: StoredCoachState): Promise<void> {
  try {
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify({ ...state, history: state.history.slice(-HISTORY_LIMIT) }));
  } catch {
    throw new CoachServiceError("STORAGE_ERROR", "Buddy could not save this message on your device. Please try again.");
  }
}
