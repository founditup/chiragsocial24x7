import { localFirst, type QueuedMutation } from "@/src/api/local-first";
import { supabase } from "@/src/lib/supabase";

const backendUrl = process.env.EXPO_PUBLIC_BACKEND_URL?.replace(/\/$/, "");

if (!backendUrl) {
  throw new Error("EXPO_PUBLIC_BACKEND_URL must be configured");
}

export const API_BASE = `${backendUrl}/api`;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code = "REQUEST_FAILED",
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function getToken(): Promise<string | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new ApiError("Unable to verify your session.", 401, "SESSION_ERROR");
  return data.session?.access_token ?? null;
}

async function credentials() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new ApiError("Unable to verify your session.", 401, "SESSION_ERROR");
  return { token: data.session?.access_token ?? null, userId: data.session?.user.id ?? "signed-out" };
}

// Community data is realtime and must never be satisfied by a stale local cache.
const CACHEABLE_GET = /^\/(dashboard|stats|journal|goals|achievements|health-timeline|panic\/context|coach\/(history|quota))/;
// A community post must be acknowledged by the server before it appears in the feed.
// Queuing /feed returned a temporary id and a success message, then the next
// server refresh replaced it with an empty feed when the write had never landed.
const QUEUEABLE_WRITE = /^\/(cravings|journal|goals(?:\/[^/]+)?|panic\/complete)$/;

async function networkRequest(path: string, options: RequestInit, token: string | null) {
  const controller = new AbortController();
  const communityRequest = /^\/(feed|friends|chats|groups|group-rooms|users\/search)(?:\/|\?|$)/.test(path);
  const timeout = setTimeout(() => controller.abort(), communityRequest ? 30_000 : 15_000);
  const headers: Record<string, string> = {
    "X-Request-Id": `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    ...(options.headers as Record<string, string>),
  };
  if (options.body && !headers["Content-Type"] && !headers["content-type"]) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const res = await fetch(`${API_BASE}${path}`, { ...options, headers, signal: options.signal ?? controller.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(data?.detail || data?.error?.message || `Request failed (${res.status})`, res.status, data?.error?.code);
    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if ((error as Error).name === "AbortError") throw new ApiError("The request timed out. Please try again.", 408, "REQUEST_TIMEOUT");
    throw new ApiError("Unable to reach Breaksy. Your supported changes will stay on this device until sync resumes.", 0, "NETWORK_ERROR");
  } finally {
    clearTimeout(timeout);
  }
}

function optimisticResult(path: string, body: any, mutation: QueuedMutation) {
  if (path === "/panic/complete") return { queued: true, xp_earned: 0 };
  if (path.startsWith("/goals/") && mutation.method === "DELETE") return { ok: true, queued: true };
  return { ...body, id: mutation.id, created_at: mutation.createdAt, queued: true };
}

async function updateOptimisticCache(userId: string, path: string, body: any, mutation: QueuedMutation) {
  if (path === "/journal") {
    const cached = await localFirst.getCached<any>(userId, "/journal");
    if (cached) await localFirst.setCached(userId, "/journal", { ...cached, items: [optimisticResult(path, body, mutation), ...(cached.items || [])] });
  }
  if (path === "/goals") {
    const cached = await localFirst.getCached<any>(userId, "/goals");
    if (cached) await localFirst.setCached(userId, "/goals", { ...cached, items: [optimisticResult(path, body, mutation), ...(cached.items || [])] });
  }
  if (path.startsWith("/goals/") && mutation.method === "DELETE") {
    const cached = await localFirst.getCached<any>(userId, "/goals");
    const id = path.split("/").pop();
    if (cached) await localFirst.setCached(userId, "/goals", { ...cached, items: (cached.items || []).filter((item: any) => item.id !== id) });
  }
}

async function updateSuccessfulWriteCache(userId: string, path: string, method: string, data: any) {
  if ((path === "/feed" && method === "POST") || (/^\/feed\/[^/]+(?:\/.*)?$/.test(path) && method !== "GET")) {
    await localFirst.removeCached(userId, "/feed");
  }
  if (path === "/journal" && method === "POST") {
    const cached = await localFirst.getCached<any>(userId, "/journal");
    if (cached) await localFirst.setCached(userId, "/journal", { ...cached, items: [data, ...(cached.items || [])] });
  }
  if (path === "/goals" && method === "POST") {
    const cached = await localFirst.getCached<any>(userId, "/goals");
    if (cached) await localFirst.setCached(userId, "/goals", { ...cached, items: [data, ...(cached.items || [])] });
  }
  if (path.startsWith("/goals/") && method === "DELETE") {
    const cached = await localFirst.getCached<any>(userId, "/goals");
    const id = path.split("/").pop();
    if (cached) await localFirst.setCached(userId, "/goals", { ...cached, items: (cached.items || []).filter((item: any) => item.id !== id) });
  }
}

let syncInFlight: Promise<number> | null = null;

export async function syncPendingMutations() {
  if (syncInFlight) return syncInFlight;
  syncInFlight = (async () => {
    const { token, userId } = await credentials();
    if (!token || userId === "signed-out") return 0;
    return localFirst.flush(userId, async (item) => {
      if (item.path === "/privacy") return;
      await networkRequest(item.path, { method: item.method, body: item.body }, token);
    });
  })();
  try {
    return await syncInFlight;
  } finally {
    syncInFlight = null;
  }
}

export async function getLocalSyncStatus() {
  const { userId } = await credentials();
  return { enabled: await localFirst.getCloudSyncEnabled(), pending: await localFirst.pendingCount(userId) };
}

export async function setCloudSyncEnabled(enabled: boolean) {
  await localFirst.setCloudSyncEnabled(enabled);
}

export async function api(path: string, options: RequestInit = {}): Promise<any> {
  const method = (options.method || "GET").toUpperCase();
  const body = typeof options.body === "string" ? JSON.parse(options.body) : undefined;
  const { token, userId } = await credentials();
  if (!token) throw new ApiError("Please sign in to continue.", 401, "AUTH_REQUIRED");
  const cacheable = method === "GET" && CACHEABLE_GET.test(path);
  const queueable = method !== "GET" && QUEUEABLE_WRITE.test(path);
  const syncEnabled = await localFirst.getCloudSyncEnabled();

  if (cacheable) {
    const cached = await localFirst.getCached<any>(userId, path);
    if (cached !== undefined) {
      if (syncEnabled) {
        void networkRequest(path, options, token)
          .then((fresh) => localFirst.setCached(userId, path, fresh))
          .then(() => syncPendingMutations())
          .catch(() => undefined);
      }
      return cached;
    }
  }

  if (queueable && !syncEnabled) {
    const mutation = await localFirst.enqueue(userId, path, options);
    await updateOptimisticCache(userId, path, body, mutation);
    return optimisticResult(path, body, mutation);
  }

  try {
    const data = await networkRequest(path, options, token);
    if (cacheable) await localFirst.setCached(userId, path, data);
    if (method !== "GET") await updateSuccessfulWriteCache(userId, path, method, data);
    if (method !== "GET" && path === "/journal") await localFirst.removeCached(userId, "/stats");
    if (syncEnabled) void syncPendingMutations();
    return data;
  } catch (error) {
    if (queueable && error instanceof ApiError && (error.status === 0 || error.status === 408)) {
      const mutation = await localFirst.enqueue(userId, path, options);
      await updateOptimisticCache(userId, path, body, mutation);
      return optimisticResult(path, body, mutation);
    }
    throw error;
  }
}

export const apiGet = (path: string) => api(path);
export const apiPost = (path: string, body?: any) =>
  api(path, { method: "POST", body: body ? JSON.stringify(body) : undefined });
export const apiPatch = (path: string, body: any) =>
  api(path, { method: "PATCH", body: JSON.stringify(body) });
export const apiDelete = (path: string) => api(path, { method: "DELETE" });
