export type BreaksyCallMode = "audio" | "video";

const CALL_PREFIX = "[breaksy-call]";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createCallInvite(mode: BreaksyCallMode, callId: string) {
  if (!UUID_PATTERN.test(callId)) throw new Error("Invalid call identifier");
  return `${CALL_PREFIX}${JSON.stringify({ mode, callId })}`;
}

export function parseCallInvite(message: string | undefined): { mode: BreaksyCallMode; callId: string } | null {
  if (!message?.startsWith(CALL_PREFIX)) return null;
  try {
    const value = JSON.parse(message.slice(CALL_PREFIX.length));
    if ((value.mode !== "audio" && value.mode !== "video") || !UUID_PATTERN.test(value.callId)) return null;
    return { mode: value.mode, callId: value.callId };
  } catch {
    return null;
  }
}
