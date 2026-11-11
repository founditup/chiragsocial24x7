import { randomUUID } from 'node:crypto';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { createAuthGuard } from '../../auth.js';
import type { Config } from '../../config.js';
import { AppError } from '../../errors.js';
import {
  applyDescendingCursor,
  databaseError,
  encodeCursor,
  listQuerySchema,
  parseCursor,
  parseInput,
  publicProfile,
  requireFriendship,
  requireGroupMember,
  requireUnblocked,
  userClient,
  uuidSchema
} from './community.js';

const MAX_GROUP_MEMBERS = 250;
const MEDIA_BUCKET = 'qb-media';
const SIGNED_URL_TTL_SECONDS = 300;
const MAX_MEDIA_BYTES = 700 * 1024;
const MAX_BASE64_LENGTH = Math.ceil(MAX_MEDIA_BYTES / 3) * 4;
const DIRECT_MESSAGE_COLUMNS = 'id,sender_id,recipient_id,body,media_path,media_type,media_mime,media_duration_seconds,delivered_at,read_at,created_at';

const IMAGE_MIME_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
} as const;
const AUDIO_MIME_TYPES = {
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a',
  'audio/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/aac': 'aac',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav'
} as const;

const messageBodySchema = z.object({
  text: z.string().max(4000).default(''),
  type: z.enum(['text', 'image', 'voice']).default('text'),
  image: z.string().max(MAX_BASE64_LENGTH + 128).optional(),
  audio: z.string().max(MAX_BASE64_LENGTH + 128).optional(),
  audio_mime: z.string().trim().toLowerCase().max(80).optional(),
  duration: z.coerce.number().int().min(1).max(300).optional()
}).superRefine((body, context) => {
  if (body.type === 'text' && body.text.trim().length === 0) {
    context.addIssue({ code: 'custom', message: 'Message cannot be empty', path: ['text'] });
  }
  if (body.type === 'image' && !body.image) {
    context.addIssue({ code: 'custom', message: 'Image is missing', path: ['image'] });
  }
  if (body.type === 'voice' && !body.audio) {
    context.addIssue({ code: 'custom', message: 'Audio is missing', path: ['audio'] });
  }
  if (body.type === 'voice' && !body.audio_mime) {
    context.addIssue({ code: 'custom', message: 'Audio MIME type is missing', path: ['audio_mime'] });
  }
  if (body.type === 'voice' && !body.duration) {
    context.addIssue({ code: 'custom', message: 'Audio duration is missing', path: ['duration'] });
  }
  if (body.type === 'text' && (body.image || body.audio || body.audio_mime || body.duration)) {
    context.addIssue({ code: 'custom', message: 'Text messages cannot include media', path: ['type'] });
  }
});
const groupBodySchema = z.object({
  name: z.string().trim().min(1).max(40),
  description: z.string().trim().max(200).default(''),
  emoji: z.string().trim().min(1).max(16).default('🤝'),
  member_ids: z.array(uuidSchema).max(20).default([]).transform((ids) => [...new Set(ids)])
});
const groupMemberSchema = z.object({ user_id: uuidSchema });
const groupMemberRoleSchema = z.object({ role: z.enum(['admin', 'member']) });
const textBodySchema = z.object({
  text: z.string().trim().min(1).max(4000),
  parent_message_id: z.uuid().nullable().optional()
});

type MessageRow = {
  id: string;
  sender_id: string;
  recipient_id?: string;
  group_id?: string;
  parent_message_id?: string | null;
  body: string;
  media_path?: string | null;
  media_type?: 'image' | 'audio' | null;
  media_mime?: string | null;
  media_duration_seconds?: number | null;
  delivered_at?: string | null;
  read_at?: string | null;
  created_at: string;
};

type DecodedMedia = Readonly<{
  bytes: Buffer;
  mime: string;
  extension: string;
  mediaType: 'image' | 'audio';
}>;

function decodeBase64(value: string): Buffer {
  if (value.length === 0 || value.length > MAX_BASE64_LENGTH) {
    throw new AppError(413, 'MEDIA_TOO_LARGE', 'Media must be 700 KiB or smaller');
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 === 1) {
    throw new AppError(400, 'INVALID_MEDIA', 'Media must contain valid base64 data');
  }

  const padding = (4 - (value.length % 4)) % 4;
  const normalized = `${value}${'='.repeat(padding)}`;
  const estimatedBytes = Math.floor(normalized.length * 3 / 4) - (normalized.endsWith('==') ? 2 : normalized.endsWith('=') ? 1 : 0);
  if (estimatedBytes > MAX_MEDIA_BYTES) {
    throw new AppError(413, 'MEDIA_TOO_LARGE', 'Media must be 700 KiB or smaller');
  }

  const bytes = Buffer.from(normalized, 'base64');
  if (bytes.length === 0 || bytes.length > MAX_MEDIA_BYTES || bytes.toString('base64').replace(/=+$/, '') !== normalized.replace(/=+$/, '')) {
    throw new AppError(400, 'INVALID_MEDIA', 'Media must contain valid base64 data');
  }
  return bytes;
}

function hasExpectedSignature(bytes: Buffer, mime: string): boolean {
  if (mime === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === 'image/png') return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mime === 'image/webp') return bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (mime === 'audio/mp4' || mime === 'audio/x-m4a' || mime === 'audio/m4a') return bytes.length >= 12 && bytes.toString('ascii', 4, 8) === 'ftyp';
  if (mime === 'audio/webm') return bytes.length >= 4 && bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (mime === 'audio/mpeg') return bytes.length >= 3 && (bytes.toString('ascii', 0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0));
  if (mime === 'audio/aac') return bytes.length >= 2 && bytes[0] === 0xff && (bytes[1]! & 0xf6) === 0xf0;
  if (mime === 'audio/wav' || mime === 'audio/x-wav') return bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE';
  return false;
}

function decodeMessageMedia(body: z.infer<typeof messageBodySchema>): DecodedMedia | null {
  if (body.type === 'text') return null;

  let encoded: string;
  let mime: string;
  let extension: string;
  let mediaType: 'image' | 'audio';
  if (body.type === 'image') {
    const match = /^data:([^;,]+);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(body.image ?? '');
    if (!match) throw new AppError(400, 'INVALID_MEDIA', 'Image must be a base64 data URI');
    mime = match[1]!.toLowerCase();
    extension = IMAGE_MIME_TYPES[mime as keyof typeof IMAGE_MIME_TYPES];
    if (!extension) throw new AppError(400, 'UNSUPPORTED_MEDIA_TYPE', 'Supported images are JPEG, PNG, and WebP');
    encoded = match[2]!;
    mediaType = 'image';
  } else {
    mime = (body.audio_mime ?? '').split(';', 1)[0]!.trim();
    extension = AUDIO_MIME_TYPES[mime as keyof typeof AUDIO_MIME_TYPES];
    if (!extension) throw new AppError(400, 'UNSUPPORTED_MEDIA_TYPE', 'Unsupported audio format');
    const dataUri = /^data:([^;,]+);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(body.audio ?? '');
    if (dataUri && dataUri[1]!.toLowerCase() !== mime) {
      throw new AppError(400, 'INVALID_MEDIA', 'Audio MIME type does not match its data URI');
    }
    encoded = dataUri?.[2] ?? body.audio ?? '';
    mediaType = 'audio';
  }

  const bytes = decodeBase64(encoded);
  if (!hasExpectedSignature(bytes, mime)) {
    throw new AppError(400, 'INVALID_MEDIA', 'Media content does not match its declared type');
  }
  return { bytes, mime, extension, mediaType };
}

function directMessage(row: MessageRow, signedUrl: string | null = null) {
  const type = row.media_type === 'audio' ? 'voice' : (row.media_type ?? 'text');
  return {
    id: row.id,
    sender_id: row.sender_id,
    recipient_id: row.recipient_id,
    text: row.body,
    type,
    image: type === 'image' ? signedUrl : null,
    audio_url: type === 'voice' ? signedUrl : null,
    duration: type === 'voice' ? row.media_duration_seconds ?? null : null,
    delivered_at: row.delivered_at ?? null,
    read_at: row.read_at ?? null,
    created_at: row.created_at
  };
}

async function signedDirectMessages(supabase: SupabaseClient, rows: MessageRow[]) {
  const paths = [...new Set(rows.flatMap((row) => isManagedMediaPath(row) ? [row.media_path!] : []))];
  if (paths.length === 0) return rows.map((row) => directMessage(row));

  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
  if (error || !data) throw new AppError(500, 'STORAGE_ERROR', 'Unable to prepare message media');
  const urls = new Map(data.flatMap((item) => item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : []));
  return rows.map((row) => directMessage(row, row.media_path ? urls.get(row.media_path) ?? null : null));
}

function isManagedMediaPath(row: Pick<MessageRow, 'sender_id' | 'media_path' | 'media_type'>): boolean {
  if (!row.media_path || !row.media_type) return false;
  const escapedSenderId = row.sender_id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escapedSenderId}/${row.media_type}/[0-9a-f-]{36}\\.[a-z0-9]+$`, 'i').test(row.media_path);
}

async function groupSummary(supabase: SupabaseClient, group: Record<string, unknown>, userId: string) {
  const groupId = String(group.id);
  const [{ count, error: countError }, { data: membership, error: memberError }] = await Promise.all([
    supabase.from('qb_group_members').select('*', { count: 'exact', head: true }).eq('group_id', groupId),
    supabase.from('qb_group_members').select('role').eq('group_id', groupId).eq('user_id', userId).maybeSingle()
  ]);
  databaseError(countError, 'Unable to load group');
  databaseError(memberError, 'Unable to load group');

  let lastMessage: ReturnType<typeof directMessage> | null = null;
  if (membership) {
    const { data, error } = await supabase
      .from('qb_group_messages')
      .select('id,group_id,sender_id,body,created_at')
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();
    databaseError(error, 'Unable to load group');
    lastMessage = data ? directMessage(data as MessageRow) : null;
  }

  return {
    id: group.id,
    name: group.name,
    description: group.description ?? '',
    emoji: group.emoji ?? '🤝',
    creator_id: group.creator_id,
    member_count: count ?? 0,
    is_member: Boolean(membership),
    membership_role: membership?.role ?? null,
    last_message: lastMessage
  };
}

export async function joinPrivateGroup(supabase: SupabaseClient, groupId: string, userId: string) {
  const { data: group, error } = await supabase.from('qb_groups').select('id,creator_id').eq('id', groupId).maybeSingle();
  databaseError(error, 'Unable to join group');
  if (!group) throw new AppError(404, 'NOT_FOUND', 'Group not found');
  if (group.creator_id === userId) {
    const { error: repairError } = await supabase.from('qb_group_members').upsert(
      { group_id: groupId, user_id: userId, role: 'owner' },
      { onConflict: 'group_id,user_id', ignoreDuplicates: true }
    );
    databaseError(repairError, 'Unable to restore group ownership');
    return { ok: true, membership_role: 'owner' };
  }
  const { data: membership, error: membershipError } = await supabase.from('qb_group_members')
    .select('role').eq('group_id', groupId).eq('user_id', userId).maybeSingle();
  databaseError(membershipError, 'Unable to join group');
  if (membership) return { ok: true, membership_role: membership.role };
  throw new AppError(403, 'INVITE_ONLY', 'This group is private. An owner or admin must add you.');
}

export async function registerCommunityRoutes(app: FastifyInstance, config: Config): Promise<void> {
  const requireAuth = createAuthGuard(config);

  app.register(async (api) => {
    api.addHook('preHandler', requireAuth);

    api.get('/chats', async (request) => {
      const query = parseInput(listQuerySchema, request.query);
      const supabase = userClient(config, request);
      const userId = request.authUser.id;
      const delivered = await supabase.from('qb_direct_messages')
        .update({ delivered_at: new Date().toISOString() })
        .eq('recipient_id', userId)
        .is('delivered_at', null);
      databaseError(delivered.error, 'Unable to acknowledge delivered messages');
      const { data: friendships, error } = await supabase
        .from('qb_friendships')
        .select('user_id,friend_id,created_at')
        .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
        .order('created_at', { ascending: false })
        .limit(query.limit);
      databaseError(error, 'Unable to load chats');

      const friendIds = (friendships ?? []).map((row) => row.user_id === userId ? row.friend_id : row.user_id);
      if (friendIds.length === 0) return { items: [], next_cursor: null };
      const [{ data: profiles, error: profileError }, { data: messages, error: messageError }] = await Promise.all([
        supabase.from('qb_profiles').select('id,username,display_name,avatar_path,country,quit_types,xp').in('id', friendIds),
        supabase.from('qb_direct_messages').select(DIRECT_MESSAGE_COLUMNS)
          .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`).order('created_at', { ascending: false }).limit(500)
      ]);
      databaseError(profileError, 'Unable to load chats');
      databaseError(messageError, 'Unable to load chats');
      const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
      const lastByFriend = new Map<string, MessageRow>();
      const unreadByFriend = new Map<string, number>();
      for (const message of (messages ?? []) as MessageRow[]) {
        const otherId = message.sender_id === userId ? message.recipient_id : message.sender_id;
        if (otherId && friendIds.includes(otherId) && !lastByFriend.has(otherId)) lastByFriend.set(otherId, message);
        if (message.recipient_id === userId && message.read_at === null && otherId) {
          unreadByFriend.set(otherId, (unreadByFriend.get(otherId) ?? 0) + 1);
        }
      }
      const signedLastMessages = new Map<string, Awaited<ReturnType<typeof signedDirectMessages>>[number]>();
      const lastRows = [...lastByFriend.entries()];
      const hydratedLastRows = await signedDirectMessages(supabase, lastRows.map(([, message]) => message));
      lastRows.forEach(([friendId], index) => {
        const message = hydratedLastRows[index];
        if (message) signedLastMessages.set(friendId, message);
      });
      const items = friendIds.flatMap((friendId) => {
        const profile = profileById.get(friendId);
        if (!profile) return [];
        return [{ ...publicProfile(profile), last_message: signedLastMessages.get(friendId) ?? null, unread: unreadByFriend.get(friendId) ?? 0 }];
      }).sort((a, b) => String(b.last_message?.created_at ?? '').localeCompare(String(a.last_message?.created_at ?? '')));
      return { items, next_cursor: null };
    });

    api.get('/chats/:friendId/messages', async (request) => {
      const { friendId } = parseInput(z.object({ friendId: uuidSchema }), request.params);
      const query = parseInput(listQuerySchema, request.query);
      const cursor = parseCursor(query.cursor);
      const supabase = userClient(config, request);
      const userId = request.authUser.id;
      await Promise.all([requireFriendship(supabase, userId, friendId), requireUnblocked(supabase, userId, friendId)]);

      const receiptTime = new Date().toISOString();
      const delivered = await supabase.from('qb_direct_messages')
        .update({ delivered_at: receiptTime })
        .eq('sender_id', friendId).eq('recipient_id', userId).is('delivered_at', null);
      databaseError(delivered.error, 'Unable to acknowledge delivered messages');
      const read = await supabase.from('qb_direct_messages')
        .update({ read_at: receiptTime })
        .eq('sender_id', friendId).eq('recipient_id', userId).is('read_at', null);
      databaseError(read.error, 'Unable to acknowledge read messages');

      let builder = supabase.from('qb_direct_messages')
        .select(DIRECT_MESSAGE_COLUMNS)
        .or(`and(sender_id.eq.${userId},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${userId})`)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(query.limit + 1);
      builder = applyDescendingCursor(builder, cursor);
      const { data, error } = await builder;
      databaseError(error, 'Unable to load messages');
      const rows = (data ?? []) as MessageRow[];
      const hasMore = rows.length > query.limit;
      const page = rows.slice(0, query.limit);
      const nextCursor = hasMore && page.length ? encodeCursor(page[page.length - 1]!) : null;
      return { items: await signedDirectMessages(supabase, page.reverse()), next_cursor: nextCursor };
    });

    api.post('/chats/:friendId/messages', async (request, reply) => {
      const { friendId } = parseInput(z.object({ friendId: uuidSchema }), request.params);
      const body = parseInput(messageBodySchema, request.body);
      const supabase = userClient(config, request);
      const userId = request.authUser.id;
      await Promise.all([requireFriendship(supabase, userId, friendId), requireUnblocked(supabase, userId, friendId)]);
      const { data: recipient, error: recipientError } = await supabase.from('qb_profiles').select('privacy').eq('id', friendId).maybeSingle();
      databaseError(recipientError, 'Unable to load recipient');
      if (!recipient) throw new AppError(404, 'NOT_FOUND', 'User not found');
      const privacy = recipient.privacy as Record<string, unknown> | null;
      if (privacy?.allow_chat === false) throw new AppError(403, 'FORBIDDEN', 'This user has chat disabled');

      const media = decodeMessageMedia(body);
      const mediaPath = media ? `${userId}/${media.mediaType}/${randomUUID()}.${media.extension}` : null;
      if (media && mediaPath) {
        const { error: uploadError } = await supabase.storage.from(MEDIA_BUCKET).upload(mediaPath, media.bytes, {
          cacheControl: '3600',
          contentType: media.mime,
          upsert: false
        });
        if (uploadError) throw new AppError(500, 'STORAGE_ERROR', 'Unable to upload message media');
      }

      const { data, error } = await supabase.from('qb_direct_messages').insert({
        sender_id: userId,
        recipient_id: friendId,
        body: body.text.trim(),
        media_path: mediaPath,
        media_type: media?.mediaType ?? null,
        media_mime: media?.mime ?? null,
        media_duration_seconds: media?.mediaType === 'audio' ? body.duration ?? null : null
      }).select(DIRECT_MESSAGE_COLUMNS).single();
      if (error || !data) {
        if (mediaPath) {
          const { error: cleanupError } = await supabase.storage.from(MEDIA_BUCKET).remove([mediaPath]);
          if (cleanupError) request.log.warn({ mediaPath, cleanupError }, 'Failed to clean up orphaned message media');
        }
        databaseError(error ?? { message: 'Message insert returned no row' }, 'Unable to send message');
      }
      const [message] = await signedDirectMessages(supabase, [data as MessageRow]);
      return reply.code(201).send(message);
    });

    api.get('/media/audio/:messageId', async (request, reply) => {
      const { messageId } = parseInput(z.object({ messageId: uuidSchema }), request.params);
      const supabase = userClient(config, request);
      const userId = request.authUser.id;
      const { data, error } = await supabase.from('qb_direct_messages')
        .select('id,sender_id,recipient_id,media_path,media_type')
        .eq('id', messageId)
        .maybeSingle();
      databaseError(error, 'Unable to load audio message');
      if (!data || data.media_type !== 'audio' || !isManagedMediaPath(data as MessageRow)) {
        throw new AppError(404, 'NOT_FOUND', 'Audio message not found');
      }
      if (data.sender_id !== userId && data.recipient_id !== userId) {
        throw new AppError(403, 'FORBIDDEN', 'You cannot access this audio message');
      }

      const { data: signed, error: signError } = await supabase.storage.from(MEDIA_BUCKET)
        .createSignedUrl(data.media_path, SIGNED_URL_TTL_SECONDS);
      if (signError || !signed?.signedUrl) throw new AppError(500, 'STORAGE_ERROR', 'Unable to prepare audio message');
      return reply.header('Cache-Control', 'private, no-store').redirect(signed.signedUrl);
    });

    api.post('/groups', async (request, reply) => {
      const body = parseInput(groupBodySchema, request.body);
      const supabase = userClient(config, request);
      const userId = request.authUser.id;
      const invitedIds = body.member_ids.filter((id) => id !== userId);
      await Promise.all(invitedIds.map(async (friendId) => {
        await Promise.all([
          requireFriendship(supabase, userId, friendId),
          requireUnblocked(supabase, userId, friendId)
        ]);
      }));
      const { data: group, error } = await supabase.from('qb_groups').insert({
        creator_id: userId, name: body.name, description: body.description, emoji: body.emoji
      }).select('id,name,description,emoji,creator_id,created_at').single();
      databaseError(error, 'Unable to create group');
      if (!group) throw new AppError(500, 'DATABASE_ERROR', 'The group could not be created');
      const { error: memberError } = await supabase.from('qb_group_members').upsert(
        { group_id: group.id, user_id: userId, role: 'owner' },
        { onConflict: 'group_id,user_id', ignoreDuplicates: true }
      );
      databaseError(memberError, 'Unable to create group membership');
      if (invitedIds.length > 0) {
        const { error: inviteError } = await supabase.from('qb_group_members').insert(
          invitedIds.map((friendId) => ({ group_id: group.id, user_id: friendId, role: 'member' }))
        );
        databaseError(inviteError, 'Unable to add group members');
      }
      return reply.code(201).send({ ...group, member_count: invitedIds.length + 1, is_member: true, membership_role: 'owner', last_message: null });
    });

    api.get('/groups', async (request) => {
      const query = parseInput(listQuerySchema, request.query);
      const cursor = parseCursor(query.cursor);
      const supabase = userClient(config, request);
      const userId = request.authUser.id;
      const [{ data: memberships, error: membershipError }, { data: ownedGroups, error: ownedError }] = await Promise.all([
        supabase.from('qb_group_members').select('group_id').eq('user_id', userId).limit(100),
        supabase.from('qb_groups').select('id').eq('creator_id', userId).limit(100)
      ]);
      databaseError(membershipError, 'Unable to load groups');
      databaseError(ownedError, 'Unable to load owned groups');
      const memberIds = new Set((memberships ?? []).map((row) => row.group_id));
      const missingOwnerMemberships = (ownedGroups ?? []).filter((group) => !memberIds.has(group.id));
      if (missingOwnerMemberships.length > 0) {
        const { error: repairError } = await supabase.from('qb_group_members').upsert(
          missingOwnerMemberships.map((group) => ({ group_id: group.id, user_id: userId, role: 'owner' })),
          { onConflict: 'group_id,user_id', ignoreDuplicates: true }
        );
        databaseError(repairError, 'Unable to restore group ownership');
      }
      const ids = [...new Set([...(memberships ?? []).map((row) => row.group_id), ...(ownedGroups ?? []).map((row) => row.id)])];
      if (ids.length === 0) return { items: [], next_cursor: null };
      let builder = supabase.from('qb_groups').select('id,name,description,emoji,creator_id,created_at').in('id', ids)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(query.limit + 1);
      builder = applyDescendingCursor(builder, cursor);
      const { data, error } = await builder;
      databaseError(error, 'Unable to load groups');
      const rows = data ?? [];
      const hasMore = rows.length > query.limit;
      const page = rows.slice(0, query.limit);
      const items = await Promise.all(page.map((group) => groupSummary(supabase, group, userId)));
      return { items, next_cursor: hasMore && page.length ? encodeCursor(page[page.length - 1]!) : null };
    });

    api.get('/groups/discover', async (request) => {
      const query = parseInput(listQuerySchema, request.query);
      const cursor = parseCursor(query.cursor);
      const supabase = userClient(config, request);
      const userId = request.authUser.id;
      const { data: memberships, error: membershipError } = await supabase.from('qb_group_members').select('group_id').eq('user_id', userId).limit(1000);
      databaseError(membershipError, 'Unable to discover groups');
      const memberIds = (memberships ?? []).map((row) => row.group_id);
      let builder = supabase.from('qb_groups').select('id,name,description,emoji,creator_id,created_at')
        .neq('creator_id', userId)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(query.limit + 1);
      if (memberIds.length > 0) builder = builder.not('id', 'in', `(${memberIds.join(',')})`);
      builder = applyDescendingCursor(builder, cursor);
      const { data, error } = await builder;
      databaseError(error, 'Unable to discover groups');
      const rows = data ?? [];
      const hasMore = rows.length > query.limit;
      const page = rows.slice(0, query.limit);
      const items = await Promise.all(page.map((group) => groupSummary(supabase, group, userId)));
      return { items, next_cursor: hasMore && page.length ? encodeCursor(page[page.length - 1]!) : null };
    });

    api.get('/groups/:groupId', async (request) => {
      const { groupId } = parseInput(z.object({ groupId: uuidSchema }), request.params);
      const supabase = userClient(config, request);
      const userId = request.authUser.id;
      const { data: group, error } = await supabase.from('qb_groups').select('id,name,description,emoji,creator_id,created_at').eq('id', groupId).maybeSingle();
      databaseError(error, 'Unable to load group');
      if (!group) throw new AppError(404, 'NOT_FOUND', 'Group not found');
      if (group.creator_id === userId) {
        const { error: repairError } = await supabase.from('qb_group_members').upsert(
          { group_id: groupId, user_id: userId, role: 'owner' },
          { onConflict: 'group_id,user_id', ignoreDuplicates: true }
        );
        databaseError(repairError, 'Unable to restore group ownership');
      }
      const summary = await groupSummary(supabase, group, userId);
      if (!summary.is_member) return { ...summary, members: [] };
      const { data: memberships, error: memberError } = await supabase.from('qb_group_members').select('user_id,role,joined_at').eq('group_id', groupId).order('joined_at').limit(50);
      databaseError(memberError, 'Unable to load group members');
      const profileIds = (memberships ?? []).map((row) => row.user_id);
      const { data: profiles, error: profileError } = profileIds.length
        ? await supabase.from('qb_profiles').select('id,username,display_name,avatar_path,country,quit_types,xp').in('id', profileIds)
        : { data: [], error: null };
      databaseError(profileError, 'Unable to load group members');
      const profileById = new Map((profiles ?? []).map((profile) => [profile.id, publicProfile(profile)]));
      return {
        ...summary,
        members: (memberships ?? []).flatMap((membership) => {
          const profile = profileById.get(membership.user_id);
          return profile ? [{ ...profile, role: membership.role }] : [];
        })
      };
    });

    api.post('/groups/:groupId/join', async (request) => {
      const { groupId } = parseInput(z.object({ groupId: uuidSchema }), request.params);
      const supabase = userClient(config, request);
      const userId = request.authUser.id;
      return joinPrivateGroup(supabase, groupId, userId);
    });

    api.post('/groups/:groupId/leave', async (request) => {
      const { groupId } = parseInput(z.object({ groupId: uuidSchema }), request.params);
      const supabase = userClient(config, request);
      const userId = request.authUser.id;
      const membership = await requireGroupMember(supabase, groupId, userId, 'You are not a member of this group');
      if (membership.role === 'owner') {
        const { data, error } = await supabase.rpc('qb_leave_owned_group', { p_group_id: groupId });
        databaseError(error, 'Unable to transfer group ownership');
        return { ok: true, ownership: data };
      }
      const { error } = await supabase.from('qb_group_members').delete().eq('group_id', groupId).eq('user_id', userId);
      databaseError(error, 'Unable to leave group');
      return { ok: true };
    });

    api.delete('/groups/:groupId', async (request) => {
      const { groupId } = parseInput(z.object({ groupId: uuidSchema }), request.params);
      const supabase = userClient(config, request);
      const userId = request.authUser.id;
      const { data: group, error: groupError } = await supabase.from('qb_groups')
        .select('id,creator_id')
        .eq('id', groupId)
        .maybeSingle();
      databaseError(groupError, 'Unable to load group');
      if (!group) throw new AppError(404, 'NOT_FOUND', 'Group not found');
      if (group.creator_id !== userId) {
        throw new AppError(403, 'FORBIDDEN', 'Only the group owner can delete this group');
      }
      await requireGroupMember(supabase, groupId, userId, 'Group ownership could not be verified');
      const { error } = await supabase.from('qb_groups').delete().eq('id', groupId).eq('creator_id', userId);
      databaseError(error, 'Unable to delete group');
      return { ok: true };
    });

    api.post('/groups/:groupId/members', async (request, reply) => {
      const { groupId } = parseInput(z.object({ groupId: uuidSchema }), request.params);
      const { user_id: friendId } = parseInput(groupMemberSchema, request.body);
      const supabase = userClient(config, request);
      const userId = request.authUser.id;
      const manager = await requireGroupMember(supabase, groupId, userId, 'You cannot manage this group');
      if (manager.role !== 'owner' && manager.role !== 'admin') {
        throw new AppError(403, 'FORBIDDEN', 'Only group owners and admins can add members');
      }
      if (friendId === userId) throw new AppError(400, 'INVALID_MEMBER', 'You are already in this group');
      await Promise.all([
        requireFriendship(supabase, userId, friendId),
        requireUnblocked(supabase, userId, friendId)
      ]);
      const { count, error: countError } = await supabase.from('qb_group_members')
        .select('*', { count: 'exact', head: true }).eq('group_id', groupId);
      databaseError(countError, 'Unable to add group member');
      if ((count ?? 0) >= MAX_GROUP_MEMBERS) throw new AppError(409, 'GROUP_FULL', 'Group is full');
      const { error } = await supabase.from('qb_group_members').insert({ group_id: groupId, user_id: friendId, role: 'member' });
      if (error?.code === '23505') return reply.send({ ok: true, already_member: true });
      databaseError(error, 'Unable to add group member');
      return reply.code(201).send({ ok: true, already_member: false });
    });

    api.patch('/groups/:groupId/members/:memberId', async (request) => {
      const { groupId, memberId } = parseInput(z.object({ groupId: uuidSchema, memberId: uuidSchema }), request.params);
      const { role } = parseInput(groupMemberRoleSchema, request.body);
      const supabase = userClient(config, request);
      const manager = await requireGroupMember(supabase, groupId, request.authUser.id, 'You cannot manage this group');
      if (manager.role !== 'owner') throw new AppError(403, 'FORBIDDEN', 'Only the group owner can change admin roles');
      const target = await requireGroupMember(supabase, groupId, memberId, 'This person is not in the group');
      if (target.role === 'owner') throw new AppError(409, 'OWNER_ROLE_LOCKED', 'The group owner role cannot be changed');
      const { error } = await supabase.from('qb_group_members').update({ role }).eq('group_id', groupId).eq('user_id', memberId);
      databaseError(error, 'Unable to update group member');
      return { ok: true, role };
    });

    api.delete('/groups/:groupId/members/:memberId', async (request) => {
      const { groupId, memberId } = parseInput(z.object({ groupId: uuidSchema, memberId: uuidSchema }), request.params);
      const supabase = userClient(config, request);
      const manager = await requireGroupMember(supabase, groupId, request.authUser.id, 'You cannot manage this group');
      if (manager.role !== 'owner' && manager.role !== 'admin') {
        throw new AppError(403, 'FORBIDDEN', 'Only group owners and admins can remove members');
      }
      const target = await requireGroupMember(supabase, groupId, memberId, 'This person is not in the group');
      if (target.role === 'owner') throw new AppError(409, 'OWNER_ROLE_LOCKED', 'The group owner cannot be removed');
      if (target.role === 'admin' && manager.role !== 'owner') {
        throw new AppError(403, 'FORBIDDEN', 'Only the group owner can remove an admin');
      }
      const { error } = await supabase.from('qb_group_members').delete().eq('group_id', groupId).eq('user_id', memberId);
      databaseError(error, 'Unable to remove group member');
      return { ok: true };
    });

    api.get('/groups/:groupId/messages', async (request) => {
      const { groupId } = parseInput(z.object({ groupId: uuidSchema }), request.params);
      const query = parseInput(listQuerySchema, request.query);
      const cursor = parseCursor(query.cursor);
      const supabase = userClient(config, request);
      await requireGroupMember(supabase, groupId, request.authUser.id, 'Join the group to see messages');
      let builder = supabase.from('qb_group_messages').select('id,group_id,sender_id,parent_message_id,body,created_at').eq('group_id', groupId)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(query.limit + 1);
      builder = applyDescendingCursor(builder, cursor);
      const { data, error } = await builder;
      databaseError(error, 'Unable to load group messages');
      const rows = (data ?? []) as MessageRow[];
      const hasMore = rows.length > query.limit;
      const page = rows.slice(0, query.limit);
      const senderIds = [...new Set(page.map((row) => row.sender_id))];
      const { data: profiles, error: profileError } = senderIds.length
        ? await supabase.from('qb_profiles').select('id,display_name,avatar_path').in('id', senderIds)
        : { data: [], error: null };
      databaseError(profileError, 'Unable to load message senders');
      const senders = new Map((profiles ?? []).map((profile) => [profile.id, { display_name: profile.display_name, avatar: profile.avatar_path }]));
      return {
        items: page.reverse().map((row) => ({ id: row.id, group_id: row.group_id, sender_id: row.sender_id, parent_message_id: row.parent_message_id ?? null, text: row.body, created_at: row.created_at, sender: senders.get(row.sender_id) ?? { display_name: 'User', avatar: null } })),
        next_cursor: hasMore && page.length ? encodeCursor(page[page.length - 1]!) : null
      };
    });

    api.post('/groups/:groupId/messages', async (request, reply) => {
      const { groupId } = parseInput(z.object({ groupId: uuidSchema }), request.params);
      const body = parseInput(textBodySchema, request.body);
      const supabase = userClient(config, request);
      const userId = request.authUser.id;
      await requireGroupMember(supabase, groupId, userId, 'Join the group to chat');
      if (body.parent_message_id) {
        const parent = await supabase.from('qb_group_messages').select('id').eq('id', body.parent_message_id).eq('group_id', groupId).maybeSingle();
        databaseError(parent.error, 'Unable to load replied message');
        if (!parent.data) throw new AppError(400, 'INVALID_REPLY', 'The replied message is not in this group');
      }
      const { data, error } = await supabase.from('qb_group_messages').insert({ group_id: groupId, sender_id: userId, body: body.text, parent_message_id: body.parent_message_id ?? null })
        .select('id,group_id,sender_id,parent_message_id,body,created_at').single();
      databaseError(error, 'Unable to send group message');
      if (!data) throw new AppError(500, 'DATABASE_ERROR', 'The message could not be sent');
      return reply.code(201).send({ id: data.id, group_id: data.group_id, sender_id: data.sender_id, parent_message_id: data.parent_message_id, text: data.body, created_at: data.created_at });
    });
  }, { prefix: '/api' });
}
