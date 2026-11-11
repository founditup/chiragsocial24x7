import type { SupabaseClient } from '@supabase/supabase-js';

import type { CoachContext } from './coach.service.js';

type ProfileRow = {
  display_name?: string | null;
  quit_types?: string[] | null;
  reasons?: string[] | null;
  streak_start?: string | null;
  quit_date?: string | null;
  cost_per_day?: number | string | null;
  cravings_defeated?: number | null;
};

const MILESTONES = [
  { days: 1, title: 'First day' },
  { days: 3, title: 'Three days' },
  { days: 7, title: 'One week' },
  { days: 14, title: 'Two weeks' },
  { days: 30, title: 'One month' },
  { days: 90, title: 'Three months' },
  { days: 120, title: 'Four months' },
  { days: 180, title: 'Six months' },
  { days: 365, title: 'One year' }
] as const;

function finite(value: unknown): number | null {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function daysSince(value: string | null | undefined): number | null {
  if (!value) return null;
  const started = Date.parse(value);
  if (!Number.isFinite(started)) return null;
  return Math.max(0, Math.floor((Date.now() - started) / 86_400_000));
}

export async function loadCoachState(db: SupabaseClient, userId: string): Promise<{ context: CoachContext }> {
  const [profileResult, goalsResult, cravingsResult] = await Promise.all([
    db.from('qb_profiles').select('display_name,quit_types,reasons,streak_start,quit_date,cost_per_day,cravings_defeated').eq('id', userId).maybeSingle(),
    db.from('qb_goals').select('title,cost,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(1),
    db.from('qb_cravings').select('intensity,emotion,trigger,resisted,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(1)
  ]);

  const profile = profileResult.error ? null : profileResult.data as ProfileRow | null;
  const streakDays = daysSince(profile?.streak_start ?? profile?.quit_date);
  const dailyCost = finite(profile?.cost_per_day);
  const moneySaved = streakDays === null || dailyCost === null ? null : Math.round(streakDays * dailyCost * 100) / 100;
  const next = streakDays === null ? null : MILESTONES.find((milestone) => milestone.days > streakDays) ?? null;
  const goal = goalsResult.error ? null : goalsResult.data?.[0];
  const goalCost = finite(goal?.cost);
  const craving = cravingsResult.error ? null : cravingsResult.data?.[0];

  return {
    context: {
      displayName: profile?.display_name?.trim() || null,
      quitTypes: profile?.quit_types ?? [],
      reasons: profile?.reasons ?? [],
      streakDays,
      moneySaved,
      cravingsDefeated: finite(profile?.cravings_defeated),
      nextMilestone: next ? { title: next.title, daysLeft: next.days - (streakDays ?? 0) } : null,
      activeGoal: goal?.title ? {
        title: String(goal.title),
        progress: goalCost && moneySaved !== null ? Math.min(1, moneySaved / goalCost) : null
      } : null,
      recentCraving: craving ? {
        intensity: finite(craving.intensity) ?? 0,
        trigger: typeof craving.trigger === 'string' && craving.trigger.trim() ? craving.trigger.trim() : null,
        emotion: typeof craving.emotion === 'string' && craving.emotion.trim() ? craving.emotion.trim() : null,
        resisted: craving.resisted === true
      } : null
    }
  };
}
