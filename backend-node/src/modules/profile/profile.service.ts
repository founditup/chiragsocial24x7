import type { User } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ZodType } from 'zod';

import { AppError } from '../../errors.js';

export const PROFILE_COLUMNS = 'id,username,display_name,avatar_path,bio,country,age,gender,quit_types,daily_count,cost_per_day,years_addicted,reasons,quit_date,streak_start,onboarded,xp,cravings_defeated,relapse_count,privacy,created_at,updated_at';

export type ProfileRow = {
  id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  bio: string;
  country: string;
  age: number | null;
  gender: string;
  quit_types: string[];
  daily_count: number;
  cost_per_day: number | string;
  years_addicted: number;
  reasons: string[];
  quit_date: string | null;
  streak_start: string | null;
  onboarded: boolean;
  xp: number;
  cravings_defeated: number;
  relapse_count: number;
  privacy: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

export const DEFAULT_PRIVACY = Object.freeze({
  profile_visibility: 'friends' as const,
  post_visibility: 'friends' as const,
  show_streak: true,
  show_money: false,
  show_badges: true,
  allow_requests: true,
  show_online: true,
  show_last_seen: true,
  allow_chat: true
});

export function parseBody<T>(schema: ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    const message = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
      .join('; ');
    throw new AppError(422, 'VALIDATION_ERROR', message);
  }
  return parsed.data;
}

export async function getOwnProfile(client: SupabaseClient, userId: string): Promise<ProfileRow> {
  const { data, error } = await client
    .from('qb_profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', userId)
    .maybeSingle();

  if (error) throw databaseError(error, 'Unable to load profile');
  if (!data) throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profile not found');
  return data as ProfileRow;
}

export function profileResponse(profile: ProfileRow, authUser: User) {
  return {
    id: profile.id,
    email: authUser.email ?? null,
    username: profile.username,
    display_name: profile.display_name,
    is_guest: authUser.is_anonymous === true,
    avatar: profile.avatar_path,
    bio: profile.bio,
    country: profile.country,
    age: profile.age,
    gender: profile.gender,
    quit_types: profile.quit_types ?? [],
    daily_count: profile.daily_count,
    cost_per_day: Number(profile.cost_per_day),
    years_addicted: profile.years_addicted,
    reasons: profile.reasons ?? [],
    quit_date: profile.quit_date,
    streak_start: profile.streak_start,
    onboarded: profile.onboarded,
    xp: profile.xp,
    cravings_defeated: profile.cravings_defeated,
    relapse_count: profile.relapse_count,
    created_at: profile.created_at,
    updated_at: profile.updated_at
  };
}

export function privacyResponse(value: Record<string, unknown> | null | undefined) {
  const source = value ?? {};
  return {
    profile_visibility: visibility(source.profile_visibility),
    post_visibility: visibility(source.post_visibility),
    show_streak: booleanValue(source.show_streak, DEFAULT_PRIVACY.show_streak),
    show_money: booleanValue(source.show_money, DEFAULT_PRIVACY.show_money),
    show_badges: booleanValue(source.show_badges, DEFAULT_PRIVACY.show_badges),
    allow_requests: booleanValue(source.allow_requests, DEFAULT_PRIVACY.allow_requests),
    show_online: booleanValue(source.show_online, DEFAULT_PRIVACY.show_online),
    show_last_seen: booleanValue(source.show_last_seen, DEFAULT_PRIVACY.show_last_seen),
    allow_chat: booleanValue(source.allow_chat, DEFAULT_PRIVACY.allow_chat)
  };
}

export function databaseError(error: { code?: string; message: string }, message: string): AppError {
  if (error.code === '23505') return new AppError(409, 'CONFLICT', message);
  if (error.code === '23514' || error.code === '22P02') return new AppError(422, 'VALIDATION_ERROR', 'Profile data is invalid');
  if (error.code === '42501') return new AppError(403, 'FORBIDDEN', 'You are not allowed to update this profile');
  return new AppError(500, 'DATABASE_ERROR', message);
}

function visibility(value: unknown): 'public' | 'friends' | 'private' {
  return value === 'public' || value === 'private' || value === 'friends'
    ? value
    : DEFAULT_PRIVACY.profile_visibility;
}

function booleanValue(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}
