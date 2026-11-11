import { API_BASE, getToken } from "@/src/api/client";

import { readCoachEvents } from "./sse";
import type {
  CoachHistoryResponse,
  CoachMessage,
  CoachQuota,
  CoachQuotaResponse,
  CoachReply,
  CoachSession,
} from "./types";

const COACH_TIMEOUT_MS = 45_000;

export class CoachClientError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
    public readonly retryable: boolean,
  ) {
    super(message);
    this.name = "CoachClientError";
  }
}

function utcDayKey() {
  return new Date().toISOString().slice(0, 10);
}

function normalizeQuota(value: CoachQuotaResponse): CoachQuota {
  return {
    premium: value.premium === true,
    used: Math.max(0, Number(value.used) || 0),
    limit: value.limit === null ? null : Math.max(0, Number(value.limit) || 0),
    remaining: value.remaining === null ? null : Math.max(0, Number(value.remaining) || 0),
    dayKey: utcDayKey(),
  };
}

function normalizeHistory(value: CoachHistoryResponse): CoachMessage[] {
  if (!Array.isArray(value?.items)) return [];
  return value.items.flatMap((item, sourceIndex) => {
    if (!item || (item.role !== "user" && item.role !== "assistant") || typeof item.content !== "string") return [];
    return [{
      id: String(item.id),
      role: item.role,
      content: item.content,
      createdAt: item.created_at,
      delivery: "sent" as const,
      sourceIndex,
    }];
  }).sort((left, right) => {
    const timeDifference = Date.parse(left.createdAt) - Date.parse(right.createdAt);
    if (Number.isFinite(timeDifference) && timeDifference !== 0) return timeDifference;
    if (left.role !== right.role) return left.role === "user" ? -1 : 1;
    return left.sourceIndex - right.sourceIndex;
  }).map(({ sourceIndex: _sourceIndex, ...message }) => message);
}

async function coachGet<T>(path: "/coach/history" | "/coach/quota"): Promise<T> {
  const token = await getToken();
  if (!token) throw new CoachClientError("Please sign in to talk with Buddy.", "AUTH_REQUIRED", 401, false);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "X-Request-Id": `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      },
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new CoachClientError(
        payload?.detail || payload?.error?.message || "Buddy could not load your conversation.",
        payload?.error?.code || "COACH_LOAD_FAILED",
        response.status,
        response.status === 408 || response.status === 429 || response.status >= 500,
      );
    }
    return payload as T;
  } catch (error) {
    if (error instanceof CoachClientError) throw error;
    if ((error as Error).name === "AbortError") {
      throw new CoachClientError("Buddy took too long to load. Please try again.", "REQUEST_TIMEOUT", 408, true);
    }
    throw new CoachClientError("Buddy is offline right now. Check your connection and try again.", "NETWORK_ERROR", 0, true);
  } finally {
    clearTimeout(timeout);
  }
}

export async function clearCoachHistory(): Promise<void> {
  const token = await getToken();
  if (!token) throw new CoachClientError("Please sign in to manage Buddy history.", "AUTH_REQUIRED", 401, false);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${API_BASE}/coach/history`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "X-Request-Id": `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new CoachClientError(
        payload?.detail || payload?.error?.message || "Buddy could not clear your conversation.",
        payload?.error?.code || "COACH_CLEAR_FAILED",
        response.status,
        response.status === 408 || response.status === 429 || response.status >= 500,
      );
    }
  } catch (error) {
    if (error instanceof CoachClientError) throw error;
    if ((error as Error).name === "AbortError") throw new CoachClientError("Buddy took too long to clear your history.", "REQUEST_TIMEOUT", 408, true);
    throw new CoachClientError("Buddy is offline right now. Check your connection and try again.", "NETWORK_ERROR", 0, true);
  } finally {
    clearTimeout(timeout);
  }
}

export async function loadCoachSession(): Promise<CoachSession> {
  const [history, quota] = await Promise.all([
    coachGet<CoachHistoryResponse>("/coach/history"),
    coachGet<CoachQuotaResponse>("/coach/quota"),
  ]);
  return { history: normalizeHistory(history), quota: normalizeQuota(quota) };
}

export async function loadCoachQuota(): Promise<CoachQuota> {
  return normalizeQuota(await coachGet<CoachQuotaResponse>("/coach/quota"));
}

export async function sendCoachMessage(message: string, history: CoachMessage[] = []): Promise<CoachReply> {
  const token = await getToken();
  if (!token) throw new CoachClientError("Please sign in to talk with Buddy.", "AUTH_REQUIRED", 401, false);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), COACH_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE}/coach/message`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "X-Request-Id": `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      },
      body: JSON.stringify({ message, history: history.filter((item) => item.delivery === "sent").slice(-20).map(({ role, content }) => ({ role, content })) }),
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      const code = payload?.error?.code || "COACH_REQUEST_FAILED";
      const fallback = response.status === 429
        ? "Buddy is receiving a lot of messages. Wait a moment and try again."
        : "Buddy could not reply right now. Please try again.";
      throw new CoachClientError(
        payload?.detail || payload?.error?.message || fallback,
        code,
        response.status,
        response.status === 408 || response.status === 429 || response.status >= 500,
      );
    }

    const responseText = await response.text();
    const contentType = response.headers.get("content-type") ?? "";
    let content = "";
    let source: CoachReply["source"] = "unknown";

    if (contentType.includes("application/json")) {
      const payload = JSON.parse(responseText) as { content?: unknown; source?: unknown };
      content = typeof payload.content === "string" ? payload.content.trim() : "";
      source = payload.source === "provider" || payload.source === "fallback" ? payload.source : "unknown";
    } else {
      const events = readCoachEvents(responseText, { index: 0, pending: "" });
      content = events.map((event) => typeof event.delta === "string" ? event.delta : "").join("").trim();
      const done = [...events].reverse().find((event) => event.done === true);
      source = done?.source === "provider" || done?.source === "fallback" ? done.source : "unknown";
    }

    if (!content) throw new CoachClientError("Buddy returned an empty reply. Please try again.", "EMPTY_REPLY", 502, true);
    return { content, source };
  } catch (error) {
    if (error instanceof CoachClientError) throw error;
    if ((error as Error).name === "AbortError") {
      throw new CoachClientError("Buddy took too long to reply. Please try again.", "REQUEST_TIMEOUT", 408, true);
    }
    throw new CoachClientError("Buddy is offline right now. Check your connection and try again.", "NETWORK_ERROR", 0, true);
  } finally {
    clearTimeout(timeout);
  }
}
