import AsyncStorage from "@react-native-async-storage/async-storage";

const CACHE_PREFIX = "quitbuddy.cache.v1";
const OUTBOX_PREFIX = "quitbuddy.outbox.v1";
const SYNC_KEY = "quitbuddy.cloud-sync.v1";

export type QueuedMutation = {
  id: string;
  userId: string;
  path: string;
  method: string;
  body?: string;
  createdAt: string;
  attempts: number;
};

type SyncListener = () => void;
const listeners = new Set<SyncListener>();

function emitChange() {
  listeners.forEach((listener) => listener());
}

function cacheKey(userId: string, path: string) {
  return `${CACHE_PREFIX}:${userId}:${encodeURIComponent(path)}`;
}

function outboxKey(userId: string) {
  return `${OUTBOX_PREFIX}:${userId}`;
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function writeJson(key: string, value: unknown) {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export const localFirst = {
  subscribe(listener: SyncListener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  async getCloudSyncEnabled() {
    return readJson<boolean>(SYNC_KEY, true);
  },

  async setCloudSyncEnabled(enabled: boolean) {
    await writeJson(SYNC_KEY, enabled);
    emitChange();
  },

  async getCached<T>(userId: string, path: string): Promise<T | undefined> {
    const entry = await readJson<{ data: T; savedAt: string } | null>(cacheKey(userId, path), null);
    return entry?.data;
  },

  async setCached(userId: string, path: string, data: unknown) {
    await writeJson(cacheKey(userId, path), { data, savedAt: new Date().toISOString() });
  },

  async removeCached(userId: string, path: string) {
    await AsyncStorage.removeItem(cacheKey(userId, path));
  },

  async enqueue(userId: string, path: string, options: RequestInit) {
    const key = outboxKey(userId);
    const queue = await readJson<QueuedMutation[]>(key, []);
    const item: QueuedMutation = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      userId,
      path,
      method: (options.method || "POST").toUpperCase(),
      body: typeof options.body === "string" ? options.body : undefined,
      createdAt: new Date().toISOString(),
      attempts: 0,
    };
    await writeJson(key, [...queue, item]);
    emitChange();
    return item;
  },

  async pendingCount(userId: string) {
    return (await readJson<QueuedMutation[]>(outboxKey(userId), [])).length;
  },

  async flush(userId: string, send: (item: QueuedMutation) => Promise<void>) {
    if (!(await this.getCloudSyncEnabled())) return 0;
    const key = outboxKey(userId);
    const queue = await readJson<QueuedMutation[]>(key, []);
    const remaining: QueuedMutation[] = [];
    for (let index = 0; index < queue.length; index += 1) {
      const item = queue[index];
      try {
        await send(item);
      } catch {
        remaining.push({ ...item, attempts: item.attempts + 1 });
        remaining.push(...queue.slice(index + 1));
        break;
      }
    }
    await writeJson(key, remaining);
    emitChange();
    return remaining.length;
  },
};
