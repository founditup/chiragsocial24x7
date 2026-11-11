import type { SupabaseClient } from '@supabase/supabase-js';

import { AppError } from '../../errors.js';
import { failDatabase } from './social.db.js';

export const PROFILE_SELECT = 'id,username,display_name,avatar_path,bio,country,quit_types,cost_per_day,quit_date,streak_start,onboarded,xp,cravings_defeated,privacy,created_at';

export type Profile = {
  id: string; username: string; display_name: string; avatar_path: string | null; bio: string;
  country: string; quit_types: string[]; cost_per_day: number | string; quit_date: string | null;
  streak_start: string | null; onboarded: boolean; xp: number; cravings_defeated: number;
  privacy: Record<string, unknown> | null; created_at: string;
};
export type Friendship = 'friends' | 'pending_sent' | 'pending_received' | 'none';
export type Visibility = 'public' | 'friends' | 'private';

export function privacy(profile: Profile) {
  const value = profile.privacy ?? {};
  return {
    profile_visibility: visibilitySetting(value.profile_visibility),
    post_visibility: visibilitySetting(value.post_visibility),
    show_streak: booleanSetting(value.show_streak, true),
    show_money: booleanSetting(value.show_money, false),
    show_badges: booleanSetting(value.show_badges, true),
    allow_requests: booleanSetting(value.allow_requests, true)
  };
}

export function card(profile: Profile, canSeeDetails = false) {
  const settings = privacy(profile);
  return {
    id: profile.id,
    username: profile.username,
    display_name: profile.display_name,
    avatar: profile.avatar_path,
    country: canSeeDetails ? profile.country : '',
    quit_types: canSeeDetails ? profile.quit_types ?? [] : [],
    streak_days: canSeeDetails && settings.show_streak ? streakDays(profile) : null,
    level: Math.max(1, Math.floor(Math.sqrt(Math.max(0, profile.xp) / 100)) + 1),
    online: null,
    last_seen: null
  };
}

export async function getProfile(client: SupabaseClient, id: string): Promise<Profile> {
  const { data, error } = await client.from('qb_profiles').select(PROFILE_SELECT).eq('id', id).maybeSingle();
  if (error) failDatabase(error, 'Unable to load profile');
  if (!data) throw new AppError(404, 'NOT_FOUND', 'User not found');
  return data as Profile;
}

export async function getProfiles(client: SupabaseClient, ids: readonly string[]): Promise<Map<string, Profile>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const { data, error } = await client.from('qb_profiles').select(PROFILE_SELECT).in('id', unique);
  if (error) failDatabase(error, 'Unable to load profiles');
  return new Map((data as Profile[]).map((profile) => [profile.id, profile]));
}

export async function blocked(client: SupabaseClient, me: string): Promise<Set<string>> {
  const [outgoing, incoming] = await Promise.all([
    client.from('qb_blocks').select('blocked_id').eq('blocker_id', me).limit(500),
    client.from('qb_blocks').select('blocker_id').eq('blocked_id', me).limit(500)
  ]);
  if (outgoing.error || incoming.error) failDatabase(outgoing.error ?? incoming.error!, 'Unable to load blocked users');
  return new Set([
    ...(outgoing.data ?? []).map((row) => row.blocked_id as string),
    ...(incoming.data ?? []).map((row) => row.blocker_id as string)
  ]);
}

export function canViewPosts(author: Profile, viewerId: string, friends: ReadonlySet<string>, excluded: ReadonlySet<string>): boolean {
  if (author.id === viewerId) return true;
  if (excluded.has(author.id)) return false;
  const visibility = privacy(author).post_visibility;
  return visibility === 'public' || (visibility === 'friends' && friends.has(author.id));
}

export async function friendIds(client: SupabaseClient, me: string): Promise<Set<string>> {
  const [left, right] = await Promise.all([
    client.from('qb_friendships').select('friend_id').eq('user_id', me).limit(500),
    client.from('qb_friendships').select('user_id').eq('friend_id', me).limit(500)
  ]);
  if (left.error) failDatabase(left.error, 'Unable to load friends');
  if (right.error) failDatabase(right.error, 'Unable to load friends');
  return new Set([...(left.data ?? []).map((row) => row.friend_id as string), ...(right.data ?? []).map((row) => row.user_id as string)]);
}

export async function relationships(client: SupabaseClient, me: string, ids: readonly string[]): Promise<Map<string, Friendship>> {
  const unique = [...new Set(ids.filter((id) => id !== me))];
  const output = new Map(unique.map((id) => [id, 'none' as Friendship]));
  if (!unique.length) return output;
  const [left, right, sent, received] = await Promise.all([
    client.from('qb_friendships').select('friend_id').eq('user_id', me).in('friend_id', unique),
    client.from('qb_friendships').select('user_id').eq('friend_id', me).in('user_id', unique),
    client.from('qb_friend_requests').select('to_id').eq('from_id', me).eq('status', 'pending').in('to_id', unique),
    client.from('qb_friend_requests').select('from_id').eq('to_id', me).eq('status', 'pending').in('from_id', unique)
  ]);
  for (const result of [left, right, sent, received]) if (result.error) failDatabase(result.error, 'Unable to load relationships');
  for (const row of sent.data ?? []) output.set(row.to_id as string, 'pending_sent');
  for (const row of received.data ?? []) output.set(row.from_id as string, 'pending_received');
  for (const row of left.data ?? []) output.set(row.friend_id as string, 'friends');
  for (const row of right.data ?? []) output.set(row.user_id as string, 'friends');
  return output;
}

export function saved(profile: Profile): number {
  return Math.round(streakDays(profile) * (Number(profile.cost_per_day) || 0) * 100) / 100;
}

export function canonical(first: string, second: string) {
  return first < second ? { user_id: first, friend_id: second } : { user_id: second, friend_id: first };
}

function streakDays(profile: Profile): number {
  const timestamp = Date.parse(profile.streak_start ?? profile.quit_date ?? '');
  return Number.isFinite(timestamp) ? Math.max(0, Math.floor((Date.now() - timestamp) / 86_400_000)) : 0;
}

function booleanSetting(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function visibilitySetting(value: unknown): Visibility {
  return value === 'public' || value === 'private' || value === 'friends' ? value : 'friends';
}
