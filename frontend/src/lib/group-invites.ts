export type BreaksyGroupInvite = Readonly<{
  groupId: string;
  name: string;
  emoji: string;
}>;

const GROUP_INVITE_PREFIX = "[breaksy-group-invite]";

export function createGroupInvite(invite: BreaksyGroupInvite) {
  return `${GROUP_INVITE_PREFIX}${JSON.stringify(invite)}`;
}

export function parseGroupInvite(message: string | undefined): BreaksyGroupInvite | null {
  if (!message?.startsWith(GROUP_INVITE_PREFIX)) return null;
  try {
    const value = JSON.parse(message.slice(GROUP_INVITE_PREFIX.length));
    if (typeof value.groupId !== "string" || typeof value.name !== "string" || typeof value.emoji !== "string") return null;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.groupId)) return null;
    return { groupId: value.groupId, name: value.name.slice(0, 40), emoji: value.emoji.slice(0, 16) };
  } catch {
    return null;
  }
}
