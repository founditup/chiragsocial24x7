import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";

import { supabase } from "@/src/lib/supabase";
import { cacheRemoteSelfieAsset, deleteLocalSelfieFile, type SelfieEntry } from "./selfieStore";

const BUCKET = "qb-selfies";
const MAX_BYTES = 5 * 1024 * 1024;
const SIGNED_URL_SECONDS = 60 * 60;

type CloudRow = {
  id: string;
  user_id: string;
  journey_day: number | null;
  captured_on: string;
  storage_path: string;
  pledge: string;
  mime_type: string;
  created_at: string;
};

function extensionFor(mime: string) {
  return mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
}

function base64Bytes(value: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = value.replace(/\s/g, "");
  const padding = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
  const bytes = new Uint8Array(Math.floor(clean.length * 3 / 4) - padding);
  let output = 0;
  for (let index = 0; index < clean.length; index += 4) {
    const a = alphabet.indexOf(clean[index] || "");
    const b = alphabet.indexOf(clean[index + 1] || "");
    const c = clean[index + 2] === "=" ? 0 : alphabet.indexOf(clean[index + 2] || "");
    const d = clean[index + 3] === "=" ? 0 : alphabet.indexOf(clean[index + 3] || "");
    if (a < 0 || b < 0 || c < 0 || d < 0) throw new Error("The private photo could not be prepared for sync.");
    const packed = (a << 18) | (b << 12) | (c << 6) | d;
    if (output < bytes.length) bytes[output++] = (packed >> 16) & 255;
    if (output < bytes.length) bytes[output++] = (packed >> 8) & 255;
    if (output < bytes.length) bytes[output++] = packed & 255;
  }
  return bytes;
}

async function photoBytes(entry: SelfieEntry) {
  if (Platform.OS === "web") {
    const response = await fetch(entry.uri);
    if (!response.ok) throw new Error("The local private photo could not be read.");
    return response.arrayBuffer();
  }
  return base64Bytes(await FileSystem.readAsStringAsync(entry.uri, { encoding: FileSystem.EncodingType.Base64 })).buffer as ArrayBuffer;
}

async function rowsFor(ownerId: string): Promise<CloudRow[]> {
  const { data, error } = await supabase.from("qb_progress_selfies")
    .select("id,user_id,journey_day,captured_on,storage_path,pledge,mime_type,created_at")
    .eq("user_id", ownerId).order("journey_day", { ascending: false });
  if (error) throw new Error("Private photo sync is unavailable. Photos remain saved on this device.");
  return (data || []) as CloudRow[];
}

async function uploadEntry(ownerId: string, entry: SelfieEntry, oldPath?: string) {
  // The existing private table currently supports journey days 1–30.
  if (entry.dayNumber < 1 || entry.dayNumber > 30) return entry;
  const bytes = await photoBytes(entry);
  if (!bytes.byteLength || bytes.byteLength > MAX_BYTES) throw new Error("Private photos must be under 5 MB to sync.");
  const mimeType = Platform.OS === "web" ? "image/jpeg" :
    (["image/jpeg", "image/png", "image/webp"].includes(entry.mimeType || "") ? entry.mimeType! : "image/jpeg");
  const path = `${ownerId}/${entry.dayNumber}-${Date.now()}-${Math.random().toString(36).slice(2)}.${extensionFor(mimeType)}`;
  const uploaded = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: mimeType, upsert: false });
  if (uploaded.error) throw new Error("The private photo could not be uploaded for sync.");
  const saved = await supabase.from("qb_progress_selfies").upsert({
    user_id: ownerId, journey_day: entry.dayNumber, captured_on: entry.date,
    storage_path: path, pledge: entry.pledge, mime_type: mimeType,
    private_by_default: true, updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,journey_day" });
  if (saved.error) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw new Error("The private photo could not be recorded for sync.");
  }
  if (oldPath && oldPath !== path) await supabase.storage.from(BUCKET).remove([oldPath]);
  return { ...entry, cloudPath: path, syncState: "synced" as const };
}

/** Syncs only the signed-in owner's photos. RLS and private storage policies enforce this on the server. */
export async function syncSelfies(ownerId: string, local: SelfieEntry[]) {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user || auth.user.id !== ownerId) return { entries: local, failed: 0 };
  const initial = await rowsFor(ownerId);
  const remoteByDay = new Map(initial.filter((row) => row.journey_day).map((row) => [row.journey_day!, row]));
  let failed = 0;
  const updated: SelfieEntry[] = [];
  for (const entry of local) {
    const remote = remoteByDay.get(entry.dayNumber);
    const pending = entry.syncState === "pending";
    if (entry.cloudPath && !remote && !pending) {
      await deleteLocalSelfieFile(entry.uri, entry.storagePath).catch(() => undefined);
      continue;
    }
    const shouldUpload = entry.dayNumber <= 30 && (pending || (!remote && !entry.cloudPath));
    if (!shouldUpload) { updated.push(entry); continue; }
    try {
      updated.push(await uploadEntry(ownerId, entry, remote?.storage_path));
    } catch {
      failed += 1;
      updated.push(entry);
    }
  }
  const rows = await rowsFor(ownerId);
  const localByDay = new Map(updated.map((entry) => [entry.dayNumber, entry]));
  for (const row of rows) {
    if (!row.journey_day) continue;
    const cached = localByDay.get(row.journey_day);
    if (cached?.cloudPath === row.storage_path) continue;
    if (cached?.syncState === "pending") continue;
    const signed = await supabase.storage.from(BUCKET).createSignedUrl(row.storage_path, SIGNED_URL_SECONDS);
    if (signed.error || !signed.data?.signedUrl) { failed += 1; continue; }
    try {
      const asset = await cacheRemoteSelfieAsset(signed.data.signedUrl, extensionFor(row.mime_type));
      if (cached) await deleteLocalSelfieFile(cached.uri, cached.storagePath).catch(() => undefined);
      localByDay.set(row.journey_day, {
        id: row.id, dayNumber: row.journey_day, date: row.captured_on,
        uri: asset.uri, storagePath: asset.storagePath, cloudPath: row.storage_path,
        pledge: row.pledge || "", visibility: "private", createdAt: row.created_at,
        mimeType: row.mime_type, syncState: "synced",
      });
    } catch { failed += 1; }
  }
  return { entries: [...localByDay.values()].sort((a, b) => b.dayNumber - a.dayNumber), failed };
}

export async function deleteCloudSelfie(ownerId: string, entry: SelfieEntry) {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user || auth.user.id !== ownerId || !entry.cloudPath) return;
  const result = await supabase.from("qb_progress_selfies").delete()
    .eq("user_id", ownerId).eq("journey_day", entry.dayNumber).eq("storage_path", entry.cloudPath);
  if (result.error) throw new Error("The synced photo could not be deleted. Please try again.");
  await supabase.storage.from(BUCKET).remove([entry.cloudPath]);
}
