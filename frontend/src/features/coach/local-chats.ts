import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import type { CoachMessage } from "./types";
import { localDayKey } from "./storage";

export type CoachThread = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: CoachMessage[];
};

export type LocalChats = {
  version: 2;
  activeThreadId: string | null;
  threads: CoachThread[];
  usage: { dayKey: string; count: number };
};

const key = (userId: string) => `breaksy.coach-chats.v2:${encodeURIComponent(userId)}`;

function webDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("breaksy-coach", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("chats");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readRaw(userId: string): Promise<string | null> {
  if (Platform.OS !== "web" || typeof indexedDB === "undefined") return AsyncStorage.getItem(key(userId));
  const db = await webDb();
  try {
    return await new Promise<string | null>((resolve, reject) => {
      const request = db.transaction("chats", "readonly").objectStore("chats").get(key(userId));
      request.onsuccess = () => resolve(typeof request.result === "string" ? request.result : null);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

async function writeRaw(userId: string, value: string): Promise<void> {
  if (Platform.OS !== "web" || typeof indexedDB === "undefined") return AsyncStorage.setItem(key(userId), value);
  const db = await webDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction("chats", "readwrite").objectStore("chats").put(value, key(userId));
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export function emptyChats(): LocalChats {
  return { version: 2, activeThreadId: null, threads: [], usage: { dayKey: localDayKey(new Date()), count: 0 } };
}

export async function readLocalChats(userId: string): Promise<LocalChats> {
  const raw = await readRaw(userId);
  if (!raw) return emptyChats();
  const parsed = JSON.parse(raw) as Partial<LocalChats>;
  if (parsed.version !== 2 || !Array.isArray(parsed.threads)) return emptyChats();
  const threads = parsed.threads.filter((thread) => thread && typeof thread.id === "string" && Array.isArray(thread.messages))
    .map((thread) => ({ ...thread, messages: thread.messages.filter((message) =>
      message && typeof message.id === "string" && typeof message.content === "string" &&
      (message.role === "user" || message.role === "assistant")).map((message) =>
      message.delivery === "sending" ? { ...message, delivery: "failed" as const } : message) }));
  const today = localDayKey(new Date());
  return {
    version: 2,
    activeThreadId: threads.some((thread) => thread.id === parsed.activeThreadId) ? parsed.activeThreadId! : threads[0]?.id ?? null,
    threads,
    usage: parsed.usage?.dayKey === today ? { dayKey: today, count: Math.max(0, Number(parsed.usage.count) || 0) } : { dayKey: today, count: 0 },
  };
}

export async function writeLocalChats(userId: string, state: LocalChats): Promise<void> {
  await writeRaw(userId, JSON.stringify(state));
}

export function createThread(): CoachThread {
  const now = new Date().toISOString();
  return { id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, title: "New chat", createdAt: now, updatedAt: now, messages: [] };
}
