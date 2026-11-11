import { buildCoachReply } from "./responses";
import { localDayKey, readCoachState, writeCoachState } from "./storage";
import { CoachMessage, CoachQuota, CoachServiceError, CoachSession, FREE_DAILY_MESSAGE_LIMIT, SendCoachMessageInput, SendCoachMessageResult, StoredCoachState } from "./types";

const queues = new Map<string, Promise<unknown>>();

function quotaFor(state: StoredCoachState, premium: boolean): CoachQuota {
  const used = Math.min(FREE_DAILY_MESSAGE_LIMIT, state.usage.count);
  return { premium, used, limit: premium ? null : FREE_DAILY_MESSAGE_LIMIT, remaining: premium ? null : Math.max(0, FREE_DAILY_MESSAGE_LIMIT - used), dayKey: state.usage.dayKey };
}

function messageId(role: "u" | "a", date: Date, index: number) {
  return `${role}-${date.getTime()}-${index}`;
}

function pause(delayMs: number) {
  return delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve();
}

function serialize<T>(userId: string, operation: () => Promise<T>): Promise<T> {
  const previous = queues.get(userId) ?? Promise.resolve();
  const current = previous.catch(() => undefined).then(operation);
  queues.set(userId, current);
  void current.finally(() => { if (queues.get(userId) === current) queues.delete(userId); }).catch(() => undefined);
  return current;
}

export async function loadLocalCoachSession(userId: string, premium: boolean, now = new Date()): Promise<CoachSession> {
  const state = await readCoachState(userId, now);
  return { history: state.history, quota: quotaFor(state, premium) };
}

export function sendLocalCoachMessage(input: SendCoachMessageInput): Promise<SendCoachMessageResult> {
  return serialize(input.userId, async () => {
    const text = input.text.trim();
    if (!text) throw new CoachServiceError("EMPTY_MESSAGE", "Write a message before sending.");

    const now = input.now ?? new Date();
    const state = await readCoachState(input.userId, now);
    if (!input.premium && state.usage.count >= FREE_DAILY_MESSAGE_LIMIT) {
      throw new CoachServiceError("LIMIT_REACHED", "You have used your 5 free Buddy messages for today.");
    }

    const createdAt = now.toISOString();
    const userMessage: CoachMessage = { id: messageId("u", now, state.history.length), role: "user", content: text, createdAt };
    const reply = buildCoachReply(text, state.history, input.profile, localDayKey(now));
    await pause(input.delayMs ?? 260);
    const assistantMessage: CoachMessage = { id: messageId("a", now, state.history.length + 1), role: "assistant", content: reply.content, createdAt, topic: reply.topic, responseKey: reply.responseKey };
    const nextState: StoredCoachState = {
      version: 1,
      history: [...state.history, userMessage, assistantMessage],
      usage: { dayKey: localDayKey(now), count: state.usage.count + (input.premium ? 0 : 1) },
    };
    await writeCoachState(input.userId, nextState);

    return { history: nextState.history, quota: quotaFor(nextState, input.premium), userMessage, assistantMessage };
  });
}

export { CoachServiceError, FREE_DAILY_MESSAGE_LIMIT } from "./types";
