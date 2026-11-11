import type { SupabaseClient } from '@supabase/supabase-js';

import { AppError } from '../../errors.js';
import type { ChallengeType } from './challenge.schemas.js';

export const CHALLENGE_TYPE_LABELS: Readonly<Record<ChallengeType, string>> = Object.freeze({
  streak: 'Longest Streak',
  cravings: 'Cravings Defeated',
  money: 'Money Saved'
});

export type ChallengeRow = {
  id: string;
  creator_id: string;
  title: string;
  type: ChallengeType;
  duration_days: number;
  starts_at: string;
  ends_at: string;
  created_at: string;
};

export type ParticipantRow = {
  challenge_id: string;
  user_id: string;
  baseline: number | string;
  joined_at: string;
};

type ProfileRow = {
  id: string;
  display_name: string;
  username: string;
  avatar_path: string | null;
  cost_per_day: number | string;
  quit_date: string | null;
  streak_start: string | null;
  cravings_defeated: number;
};

export async function visibleChallenges(
  db: SupabaseClient,
  userId: string,
  now = new Date()
): Promise<{ items: Record<string, unknown>[] }> {
  const challenges = await db
    .from('qb_challenges')
    .select('id,creator_id,title,type,duration_days,starts_at,ends_at,created_at')
    .order('created_at', { ascending: false })
    .limit(50);
  if (challenges.error) failDatabase(challenges.error, 'Unable to load challenges');

  const rows = (challenges.data ?? []) as ChallengeRow[];
  if (!rows.length) return { items: [] };

  const challengeIds = rows.map((row) => row.id);
  const participants = await db
    .from('qb_challenge_participants')
    .select('challenge_id,user_id,baseline,joined_at')
    .in('challenge_id', challengeIds)
    .order('joined_at', { ascending: true })
    .limit(5_000);
  if (participants.error) failDatabase(participants.error, 'Unable to load challenge participants');

  const participantRows = (participants.data ?? []) as ParticipantRow[];
  const profiles = await profileMap(db, participantRows.map((row) => row.user_id));
  const grouped = groupParticipants(participantRows);

  return {
    items: rows.map((challenge) => challengeView(challenge, grouped.get(challenge.id) ?? [], profiles, userId, now))
  };
}

export async function profileBaseline(db: SupabaseClient, userId: string): Promise<number> {
  const result = await db.from('qb_profiles').select('cravings_defeated').eq('id', userId).maybeSingle();
  if (result.error) failDatabase(result.error, 'Unable to load profile');
  if (!result.data) throw new AppError(404, 'NOT_FOUND', 'Profile not found');
  return finiteNumber(result.data.cravings_defeated);
}

export function failDatabase(error: { code?: string; message: string }, message: string): never {
  if (error.code === '23505') throw new AppError(400, 'ALREADY_JOINED', 'Already joined');
  if (error.code === '23503') throw new AppError(404, 'NOT_FOUND', 'Challenge or profile not found');
  if (error.code === '42501') throw new AppError(403, 'FORBIDDEN', 'You are not allowed to perform this action');
  throw new AppError(500, 'DATABASE_ERROR', message);
}

async function profileMap(db: SupabaseClient, userIds: readonly string[]): Promise<Map<string, ProfileRow>> {
  const unique = [...new Set(userIds)];
  if (!unique.length) return new Map();
  const result = await db
    .from('qb_profiles')
    .select('id,display_name,username,avatar_path,cost_per_day,quit_date,streak_start,cravings_defeated')
    .in('id', unique)
    .limit(5_000);
  if (result.error) failDatabase(result.error, 'Unable to load challenge profiles');
  return new Map(((result.data ?? []) as ProfileRow[]).map((profile) => [profile.id, profile]));
}

function groupParticipants(rows: readonly ParticipantRow[]): Map<string, ParticipantRow[]> {
  const grouped = new Map<string, ParticipantRow[]>();
  for (const row of rows) {
    const group = grouped.get(row.challenge_id) ?? [];
    group.push(row);
    grouped.set(row.challenge_id, group);
  }
  return grouped;
}

function challengeView(
  challenge: ChallengeRow,
  participants: readonly ParticipantRow[],
  profiles: ReadonlyMap<string, ProfileRow>,
  userId: string,
  now: Date
): Record<string, unknown> {
  const endMs = Date.parse(challenge.ends_at);
  const active = Number.isFinite(endMs) && now.getTime() < endMs;
  const daysLeft = active ? Math.max(0, Math.ceil((endMs - now.getTime()) / 86_400_000)) : 0;
  const leaderboard = participants.flatMap((participant) => {
    const profile = profiles.get(participant.user_id);
    if (!profile) return [];
    return [{
      user_id: participant.user_id,
      display_name: profile.display_name,
      username: profile.username,
      avatar: profile.avatar_path,
      score: challengeScore(challenge, participant, profile, now)
    }];
  }).sort((left, right) => right.score - left.score).slice(0, 10);

  return {
    id: challenge.id,
    title: challenge.title,
    type: challenge.type,
    type_label: CHALLENGE_TYPE_LABELS[challenge.type],
    duration_days: challenge.duration_days,
    creator_id: challenge.creator_id,
    days_left: daysLeft,
    active,
    joined: participants.some((participant) => participant.user_id === userId),
    participant_count: participants.length,
    leaderboard
  };
}

function challengeScore(challenge: ChallengeRow, participant: ParticipantRow, profile: ProfileRow, now: Date): number {
  const streak = streakDays(profile, now);
  if (challenge.type === 'cravings') {
    return Math.max(0, finiteNumber(profile.cravings_defeated) - finiteNumber(participant.baseline));
  }
  if (challenge.type === 'money') {
    const startedAt = Date.parse(challenge.starts_at);
    const elapsedDays = Number.isFinite(startedAt) ? Math.max(0, (now.getTime() - startedAt) / 86_400_000) : 0;
    return roundMoney(Math.min(elapsedDays, streak) * finiteNumber(profile.cost_per_day));
  }
  return Math.floor(streak);
}

function streakDays(profile: Pick<ProfileRow, 'streak_start' | 'quit_date'>, now: Date): number {
  const startedAt = Date.parse(profile.streak_start ?? profile.quit_date ?? '');
  return Number.isFinite(startedAt) ? Math.max(0, (now.getTime() - startedAt) / 86_400_000) : 0;
}

function finiteNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
