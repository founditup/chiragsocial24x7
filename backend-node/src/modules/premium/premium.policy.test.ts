import type { SupabaseClient, User } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

import { activePremium, freemiumEntitlements, loadPremiumEntitlements, type PaymentRow } from './premium.policy.js';

const createdAt = '2026-10-01T12:00:00.000Z';
const trialEnd = Date.parse(createdAt) + 7 * 86_400_000;

function payment(overrides: Partial<PaymentRow> = {}): PaymentRow {
  return {
    id: 'transaction', user_id: 'user', provider_order_id: 'order_123456',
    provider_payment_id: 'pay_123456', plan: 'monthly', amount_minor: 49_900,
    currency: 'INR', status: 'paid', paid_at: createdAt, ...overrides
  };
}

describe('server freemium policy', () => {
  it('starts the seven-day trial at account creation, without granting paid-only results', () => {
    const status = freemiumEntitlements(createdAt, false, Date.parse(createdAt));
    expect(status.trial_active).toBe(true);
    expect(status.trial_expires_at).toBe(new Date(trialEnd).toISOString());
    expect(status.entitlements).toEqual({
      coach_daily_limit: 3, quit_plan_result: false, selfie_day_3_plus: true,
      fox_level_3_plus: true, game_1: true, game_2: true
    });
    expect(freemiumEntitlements(createdAt, false, trialEnd - 1).trial_active).toBe(true);
    expect(freemiumEntitlements(createdAt, false, trialEnd).trial_active).toBe(false);
  });

  it('keeps three free coach messages and games 1-2 after the trial', () => {
    const { entitlements, trial_active } = freemiumEntitlements(createdAt, false, trialEnd);
    expect(trial_active).toBe(false);
    expect(entitlements).toEqual({
      coach_daily_limit: 3, quit_plan_result: false, selfie_day_3_plus: false,
      fox_level_3_plus: false, game_1: true, game_2: true
    });
  });

  it('grants paid features only for an active verified payment', () => {
    const now = Date.parse(createdAt) + 30 * 86_400_000;
    expect(activePremium([payment({ status: 'created' })], now).premium).toBe(false);
    expect(activePremium([payment({ status: 'refunded' })], now).premium).toBe(false);
    expect(activePremium([payment()], now).premium).toBe(false);
    const paid = activePremium([payment({ plan: 'lifetime' })], now);
    expect(paid).toEqual({ premium: true, plan: 'lifetime', expires_at: null });
    expect(freemiumEntitlements(createdAt, paid.premium, now).entitlements).toEqual({
      coach_daily_limit: null, quit_plan_result: true, selfie_day_3_plus: true,
      fox_level_3_plus: true, game_1: true, game_2: true
    });
  });

  it('fails closed when account creation time is missing, invalid, or future-dated', () => {
    for (const value of ['', 'not-a-date', '2026-12-01T00:00:00.000Z']) {
      const result = freemiumEntitlements(value, false, Date.parse(createdAt));
      expect(result.trial_active).toBe(false);
      expect(result.entitlements.quit_plan_result).toBe(false);
      expect(result.entitlements.selfie_day_3_plus).toBe(false);
    }
  });

  it('loads only the authenticated user\'s stored payment evidence', async () => {
    const calls: unknown[][] = [];
    const query = {
      select(...args: unknown[]) { calls.push(['select', ...args]); return this; },
      eq(...args: unknown[]) { calls.push(['eq', ...args]); return this; },
      order(...args: unknown[]) { calls.push(['order', ...args]); return this; },
      async limit(...args: unknown[]) { calls.push(['limit', ...args]); return { data: [payment({ plan: 'lifetime' })], error: null }; }
    };
    const db = { from: (table: string) => { calls.push(['from', table]); return query; } } as unknown as SupabaseClient;
    const user = { id: 'user', created_at: createdAt } as User;
    const result = await loadPremiumEntitlements(db, user, trialEnd);
    expect(calls).toContainEqual(['from', 'qb_payment_transactions']);
    expect(calls).toContainEqual(['eq', 'user_id', 'user']);
    expect(result.premium).toBe(true);
    expect(result.entitlements.quit_plan_result).toBe(true);
  });
});
