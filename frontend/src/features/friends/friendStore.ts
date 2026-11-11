import { storage } from "@/src/utils/storage";

export type LocalFriendship = "none" | "pending_sent" | "pending_received" | "friends" | "declined";

type FriendState = Record<string, LocalFriendship>;

export type FriendPerson = {
  id: string;
  username: string;
  display_name: string;
  avatar: string | null;
  streak_days: number;
  level: number;
  friendship: LocalFriendship;
  request_id?: string;
};

const DIRECTORY: FriendPerson[] = [
  { id: "local-maya", username: "maya_moves", display_name: "Maya", avatar: null, streak_days: 31, level: 7, friendship: "friends" },
  { id: "local-sam", username: "steady_sam", display_name: "Sam", avatar: null, streak_days: 8, level: 3, friendship: "none" },
  { id: "local-noor", username: "new_day_noor", display_name: "Noor", avatar: null, streak_days: 15, level: 5, friendship: "pending_received", request_id: "local-request-noor" },
  { id: "local-lena", username: "lighter_lena", display_name: "Lena", avatar: null, streak_days: 4, level: 2, friendship: "none" },
];

const keyFor = (ownerId: string) => `breaksy.friendships.v1:${ownerId || "local"}`;

async function read(ownerId: string): Promise<FriendState> {
  const raw = await storage.getItem<string>(keyFor(ownerId), "");
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

async function write(ownerId: string, value: FriendState) {
  if (!(await storage.setItem(keyFor(ownerId), JSON.stringify(value)))) throw new Error("Friend changes could not be saved on this device.");
  return value;
}

export async function loadFriendships(ownerId: string) {
  return read(ownerId);
}

export async function loadFriendDirectory(ownerId: string) {
  const local = await read(ownerId);
  return applyLocalFriendships(DIRECTORY, local);
}

export async function searchLocalFriends(ownerId: string, query: string) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];
  return (await loadFriendDirectory(ownerId)).filter((person) =>
    person.display_name.toLowerCase().includes(normalized) || person.username.toLowerCase().includes(normalized),
  );
}

export async function transitionFriendship(ownerId: string, personId: string, next: LocalFriendship) {
  const current = await read(ownerId);
  return write(ownerId, { ...current, [personId]: next });
}

export function applyLocalFriendships<T extends { id: string; friendship?: string }>(items: T[], local: FriendState): T[] {
  return items.map((item) => local[item.id] ? { ...item, friendship: local[item.id] } : item);
}
