import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { Config } from '../../config.js';
import { AppError } from '../../errors.js';

export const uuidSchema = z.uuid();
export const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().max(160).optional()
});

export type Cursor = Readonly<{ createdAt: string; id: string }>;

export function userClient(config: Config, request: FastifyRequest): SupabaseClient {
  const authorization = request.headers.authorization;
  if (!authorization) throw new AppError(401, 'UNAUTHORIZED', 'A valid bearer token is required');

  return createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { headers: { Authorization: authorization } }
  });
}

export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request');
  return parsed.data;
}

export function parseCursor(value: string | undefined): Cursor | undefined {
  if (!value) return undefined;
  try {
    const decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as unknown;
    const parsed = z.object({ createdAt: z.iso.datetime(), id: z.uuid() }).safeParse(decoded);
    if (!parsed.success) throw new Error('invalid cursor');
    return parsed.data;
  } catch {
    throw new AppError(400, 'INVALID_CURSOR', 'The pagination cursor is invalid');
  }
}

export function encodeCursor(row: { created_at: string; id: string }): string {
  return Buffer.from(JSON.stringify({ createdAt: row.created_at, id: row.id })).toString('base64url');
}

export function applyDescendingCursor<T extends {
  or: (filters: string) => T;
}>(query: T, cursor: Cursor | undefined): T {
  if (!cursor) return query;
  return query.or(
    `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`
  );
}

export function databaseError(error: { code?: string; message: string } | null, fallback: string): void {
  if (!error) return;
  if (error.code === '23505') throw new AppError(409, 'CONFLICT', fallback);
  if (error.code === '23503') throw new AppError(404, 'NOT_FOUND', fallback);
  throw new AppError(500, 'DATABASE_ERROR', 'The request could not be completed');
}

export async function requireUnblocked(
  supabase: SupabaseClient,
  firstUserId: string,
  secondUserId: string
): Promise<void> {
  const { data, error } = await supabase
    .from('qb_blocks')
    .select('blocker_id')
    .or(
      `and(blocker_id.eq.${firstUserId},blocked_id.eq.${secondUserId}),and(blocker_id.eq.${secondUserId},blocked_id.eq.${firstUserId})`
    )
    .limit(1);
  databaseError(error, 'Unable to verify messaging access');
  if (data && data.length > 0) throw new AppError(403, 'FORBIDDEN', 'Messaging is unavailable');
}

export async function requireFriendship(
  supabase: SupabaseClient,
  firstUserId: string,
  secondUserId: string
): Promise<void> {
  const [userId, friendId] = [firstUserId, secondUserId].sort();
  const { data, error } = await supabase
    .from('qb_friendships')
    .select('user_id')
    .eq('user_id', userId)
    .eq('friend_id', friendId)
    .maybeSingle();
  databaseError(error, 'Unable to verify friendship');
  if (!data) throw new AppError(403, 'FORBIDDEN', 'You can only chat with friends');
}

export async function requireGroupMember(
  supabase: SupabaseClient,
  groupId: string,
  userId: string,
  message: string
): Promise<{ role: 'owner' | 'admin' | 'member' }> {
  const { data, error } = await supabase
    .from('qb_group_members')
    .select('role')
    .eq('group_id', groupId)
    .eq('user_id', userId)
    .maybeSingle();
  databaseError(error, 'Unable to verify group membership');
  if (!data) throw new AppError(403, 'FORBIDDEN', message);
  return data as { role: 'owner' | 'admin' | 'member' };
}

export function publicProfile(profile: Record<string, unknown>) {
  return {
    id: profile.id,
    username: profile.username,
    display_name: profile.display_name,
    avatar: profile.avatar_path ?? null,
    country: profile.country ?? '',
    quit_types: profile.quit_types ?? [],
    xp: profile.xp ?? 0
  };
}
