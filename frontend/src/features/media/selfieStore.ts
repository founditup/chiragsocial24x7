import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";

import { storage } from "@/src/utils/storage";

export type SelfieVisibility = "private" | "public";

export type SelfieEntry = {
  id: string;
  dayNumber: number;
  date: string;
  uri: string;
  pledge: string;
  visibility: SelfieVisibility;
  createdAt: string;
  storagePath?: string;
  cloudPath?: string;
  mimeType?: string;
  syncState?: "local" | "pending" | "synced";
};

const keyFor = (ownerId: string) => `breaksy.selfies.v2:${ownerId || "local"}`;
const legacyKeyFor = (ownerId: string) => `breakc.selfies.v1:${ownerId || "local"}`;
const WEB_DB_NAME = "breaksy-private-media";
const WEB_STORE_NAME = "selfies";
const WEB_URI_PREFIX = "idb://breaksy-selfie/";

export type PersistedSelfieAsset = { uri: string; storagePath?: string };

function normalize(value: unknown): SelfieEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap<SelfieEntry>((item) => {
    if (!item || typeof item !== "object") return [];
    const entry = item as Partial<SelfieEntry>;
    if (typeof entry.id !== "string" || typeof entry.date !== "string" || typeof entry.uri !== "string") return [];
    const dayNumber = Number(entry.dayNumber);
    if (!Number.isSafeInteger(dayNumber) || dayNumber < 1) return [];
    return [{
      id: entry.id,
      dayNumber,
      date: entry.date,
      uri: entry.uri,
      pledge: typeof entry.pledge === "string" ? entry.pledge : "",
      visibility: "private" as SelfieVisibility,
      createdAt: typeof entry.createdAt === "string" ? entry.createdAt : new Date(`${entry.date}T12:00:00`).toISOString(),
      storagePath: typeof entry.storagePath === "string" ? entry.storagePath : undefined,
      cloudPath: typeof entry.cloudPath === "string" ? entry.cloudPath : undefined,
      mimeType: typeof entry.mimeType === "string" ? entry.mimeType : undefined,
      syncState: (entry.syncState === "synced" || entry.syncState === "pending" ? entry.syncState : "local") as SelfieEntry["syncState"],
    }];
  }).sort((a, b) => b.dayNumber - a.dayNumber || b.date.localeCompare(a.date));
}

async function readRaw(key: string) {
  const raw = await storage.getItem<string>(key, "");
  if (!raw) return [];
  try { return normalize(JSON.parse(raw)); } catch { return []; }
}

export async function loadSelfies(ownerId: string): Promise<SelfieEntry[]> {
  const current = await readRaw(keyFor(ownerId));
  if (current.length) {
    const hydrated = await hydrateWebEntries(ownerId, current);
    await storage.removeItem(legacyKeyFor(ownerId));
    return hydrated;
  }
  const legacy = await readRaw(legacyKeyFor(ownerId));
  const hydrated = await hydrateWebEntries(ownerId, legacy);
  if (hydrated.length) {
    await storage.removeItem(legacyKeyFor(ownerId));
    await saveSelfies(ownerId, hydrated);
  }
  return hydrated;
}

export async function saveSelfies(ownerId: string, entries: SelfieEntry[]) {
  const serializable = normalize(entries).map((entry) => ({
    ...entry,
    uri: entry.storagePath?.startsWith(WEB_URI_PREFIX) ? entry.storagePath : entry.uri,
  }));
  return storage.setItem(keyFor(ownerId), JSON.stringify(serializable));
}

export async function persistSelfieAsset(uri: string, extension = "jpg"): Promise<PersistedSelfieAsset> {
  if (Platform.OS === "web") {
    const blob = await webImageBlob(uri);
    const id = crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await idbPut(id, blob);
    return { uri: URL.createObjectURL(blob), storagePath: `${WEB_URI_PREFIX}${id}` };
  }
  if (!FileSystem.documentDirectory) return { uri };
  const directory = `${FileSystem.documentDirectory}breaksy-selfies/`;
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const safeExtension = extension.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
  const destination = `${directory}${Date.now()}-${Math.random().toString(36).slice(2)}.${safeExtension}`;
  await FileSystem.copyAsync({ from: uri, to: destination });
  const copied = await FileSystem.getInfoAsync(destination);
  if (!copied.exists || (typeof copied.size === "number" && copied.size === 0)) {
    await FileSystem.deleteAsync(destination, { idempotent: true }).catch(() => undefined);
    throw new Error("The progress photo could not be saved on this device.");
  }
  return { uri: destination };
}

export async function cacheRemoteSelfieAsset(url: string, extension = "jpg"): Promise<PersistedSelfieAsset> {
  if (Platform.OS === "web") return persistSelfieAsset(url, extension);
  if (!FileSystem.documentDirectory) return { uri: url };
  const directory = `${FileSystem.documentDirectory}breaksy-selfies/`;
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const safeExtension = extension.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
  const destination = `${directory}${Date.now()}-${Math.random().toString(36).slice(2)}.${safeExtension}`;
  const downloaded = await FileSystem.downloadAsync(url, destination);
  if (downloaded.status < 200 || downloaded.status >= 300) {
    await FileSystem.deleteAsync(destination, { idempotent: true }).catch(() => undefined);
    throw new Error("The private photo could not be downloaded.");
  }
  return { uri: destination };
}

export async function deleteLocalSelfieFile(uri: string, storagePath?: string) {
  if (Platform.OS === "web") {
    if (uri.startsWith("blob:")) URL.revokeObjectURL(uri);
    if (storagePath?.startsWith(WEB_URI_PREFIX)) await idbDelete(storagePath.slice(WEB_URI_PREFIX.length));
    return;
  }
  if (!uri.startsWith("file:")) return;
  await FileSystem.deleteAsync(uri, { idempotent: true });
}

export async function deleteSelfie(ownerId: string, entry: SelfieEntry, current: SelfieEntry[]) {
  // Day is the stable identity across local drafts, signed URLs, and cloud rows.
  const next = current.filter((item) => item.id !== entry.id && item.dayNumber !== entry.dayNumber);
  const saved = await saveSelfies(ownerId, next);
  if (!saved) throw new Error("The photo record could not be removed from this device.");
  // The saved timeline is authoritative. A stale local file must not make a
  // successfully deleted day reappear if device cleanup is unavailable.
  await deleteLocalSelfieFile(entry.uri, entry.storagePath).catch(() => undefined);
  return next;
}

async function hydrateWebEntries(ownerId: string, entries: SelfieEntry[]): Promise<SelfieEntry[]> {
  if (Platform.OS !== "web") return entries;
  let migrated = false;
  const hydrated = await Promise.all(entries.map(async (entry) => {
    let storagePath = entry.storagePath;
    let blob: Blob | null = null;
    if (storagePath?.startsWith(WEB_URI_PREFIX)) {
      blob = await idbGet(storagePath.slice(WEB_URI_PREFIX.length));
    } else if (entry.uri.startsWith(WEB_URI_PREFIX)) {
      storagePath = entry.uri;
      blob = await idbGet(entry.uri.slice(WEB_URI_PREFIX.length));
    } else if (entry.uri.startsWith("data:") || entry.uri.startsWith("blob:")) {
      const persisted = await persistSelfieAsset(entry.uri);
      storagePath = persisted.storagePath;
      blob = await fetch(persisted.uri).then((response) => response.blob());
      URL.revokeObjectURL(persisted.uri);
      migrated = true;
    }
    if (!blob || !storagePath) return entry;
    return { ...entry, uri: URL.createObjectURL(blob), storagePath };
  }));
  if (migrated) await saveSelfies(ownerId, hydrated);
  return hydrated;
}

function openSelfieDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("Private photo storage is unavailable in this browser."));
    const request = indexedDB.open(WEB_DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(WEB_STORE_NAME)) request.result.createObjectStore(WEB_STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Private photo storage could not be opened."));
  });
}

async function idbPut(key: string, blob: Blob) {
  const db = await openSelfieDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(WEB_STORE_NAME, "readwrite");
    transaction.objectStore(WEB_STORE_NAME).put(blob, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("Private photo could not be saved."));
    transaction.onabort = () => reject(transaction.error || new Error("Private photo storage is full."));
  });
  db.close();
}

async function idbGet(key: string): Promise<Blob | null> {
  const db = await openSelfieDb();
  const value = await new Promise<Blob | null>((resolve, reject) => {
    const request = db.transaction(WEB_STORE_NAME, "readonly").objectStore(WEB_STORE_NAME).get(key);
    request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : null);
    request.onerror = () => reject(request.error || new Error("Private photo could not be loaded."));
  });
  db.close();
  return value;
}

async function idbDelete(key: string) {
  const db = await openSelfieDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(WEB_STORE_NAME, "readwrite");
    transaction.objectStore(WEB_STORE_NAME).delete(key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("Private photo could not be deleted."));
  });
  db.close();
}

async function webImageBlob(uri: string): Promise<Blob> {
  const source = await fetch(uri).then((response) => {
    if (!response.ok) throw new Error("The selected photo could not be read.");
    return response.blob();
  });
  const image = await loadWebImage(source);
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The selected photo could not be prepared.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(
    (blob) => blob ? resolve(blob) : reject(new Error("The selected photo could not be prepared.")),
    "image/jpeg",
    0.78,
  ));
}

function loadWebImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const image = new window.Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("The selected photo is not a supported image."));
    };
    image.src = objectUrl;
  });
}
