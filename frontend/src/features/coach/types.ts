export const FREE_DAILY_MESSAGE_LIMIT = 5;

export type CoachRole = "user" | "assistant";
export type CoachTopic = "craving" | "relapse" | "stress" | "motivation" | "routine" | "social" | "sleep" | "safety" | "general";

export type CoachMessage = {
  id: string;
  role: CoachRole;
  content: string;
  createdAt: string;
  topic?: CoachTopic;
  responseKey?: string;
  delivery?: "sending" | "sent" | "failed";
};

export type CoachQuota = {
  premium: boolean;
  used: number;
  limit: number | null;
  remaining: number | null;
  dayKey: string;
};

export type CoachProfile = {
  displayName?: string | null;
  quitTypes?: string[];
  reasons?: string[];
  streakStart?: string | null;
};

export type CoachSession = { history: CoachMessage[]; quota: CoachQuota };

export type CoachHistoryResponse = {
  items: {
    id: string;
    role: CoachRole;
    content: string;
    created_at: string;
  }[];
};

export type CoachQuotaResponse = {
  premium: boolean;
  used: number;
  limit: number | null;
  remaining: number | null;
};

export type CoachReply = {
  content: string;
  source: "provider" | "fallback" | "unknown";
};

export type StoredCoachState = {
  version: 1;
  history: CoachMessage[];
  usage: { dayKey: string; count: number };
};

export type SendCoachMessageInput = {
  userId: string;
  text: string;
  premium: boolean;
  profile?: CoachProfile;
  now?: Date;
  delayMs?: number;
};

export type SendCoachMessageResult = CoachSession & {
  userMessage: CoachMessage;
  assistantMessage: CoachMessage;
};

export type CoachErrorCode = "EMPTY_MESSAGE" | "LIMIT_REACHED" | "STORAGE_ERROR";

export class CoachServiceError extends Error {
  constructor(public readonly code: CoachErrorCode, message: string) {
    super(message);
    this.name = "CoachServiceError";
  }
}
