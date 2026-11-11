import type { SupabaseClient, User } from '@supabase/supabase-js';

import { AppError } from '../../errors.js';
import { loadPremiumEntitlements } from '../premium/premium.policy.js';

const userLocks = new Map<string, Promise<void>>();

export async function withCoachUserLock<T>(userId: string, action: () => Promise<T>): Promise<T> {
  const previous = userLocks.get(userId);
  let release!: () => void;
  const current = new Promise<void>((resolve) => { release = resolve; });
  userLocks.set(userId, current);
  if (previous) await previous;
  try {
    return await action();
  } finally {
    if (userLocks.get(userId) === current) userLocks.delete(userId);
    release();
  }
}

export async function loadCoachQuota(db: SupabaseClient, user: User, now = Date.now()) {
  const premium = await loadPremiumEntitlements(db, user, now);
  const { data: used, error } = await db.rpc('qb_coach_usage_today');
  if (error || typeof used !== 'number') throw new AppError(500, 'DATABASE_ERROR', 'Unable to load coach quota');
  const limit = premium.entitlements.coach_daily_limit;
  return {
    premium: premium.premium,
    used,
    limit,
    remaining: limit === null ? null : Math.max(0, limit - used)
  };
}

export async function recordCoachUse(db: SupabaseClient, paidPremium: boolean): Promise<void> {
  if (paidPremium) return;
  const { data: claimed, error } = await db.rpc('qb_claim_coach_message');
  if (error) throw new AppError(500, 'DATABASE_ERROR', 'Unable to record coach quota');
  if (!claimed) throw new AppError(402, 'COACH_DAILY_LIMIT', 'Free daily Buddy message limit reached.');
}
