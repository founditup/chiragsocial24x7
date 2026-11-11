import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient, User } from '@supabase/supabase-js';

import type { OpenRouterConfig } from '../src/config.js';
import { loadCoachQuota, recordCoachUse, withCoachUserLock } from '../src/modules/coach/coach.quota.js';
import { externalCoachResponse, externalCoachResult, localCoachResponse, type CoachContext, type CoachMessage } from '../src/modules/coach/coach.service.js';

const context: CoachContext = {
  displayName: 'Alex',
  quitTypes: ['smoking'],
  reasons: ['being present for family'],
  streakDays: 12,
  moneySaved: 2880,
  cravingsDefeated: 18,
  nextMilestone: { title: 'Two weeks', daysLeft: 2 },
  activeGoal: { title: 'Weekend getaway', progress: 0.24 },
  recentCraving: { intensity: 7, trigger: 'coffee', emotion: 'stressed', resisted: true }
};

const openRouter: OpenRouterConfig = {
  apiKey: `sk-or-v1-${'a'.repeat(40)}`,
  baseUrl: 'https://openrouter.ai/api/v1',
  model: 'deepseek/deepseek-v3.2',
  timeoutMs: 1000
};

afterEach(() => vi.unstubAllGlobals());

describe('server-side coach quota', () => {
  const user = { id: 'user-1', created_at: '2026-10-01T00:00:00.000Z' } as User;

  function quotaDb(used: number, payments: object[] = []) {
    const rpc = vi.fn(async (name: string) => ({ data: name === 'qb_coach_usage_today' ? used : true, error: null }));
    const from = vi.fn((table: string) => {
      if (table === 'qb_payment_transactions') {
        const query = { select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: vi.fn().mockResolvedValue({ data: payments, error: null }) };
        query.select.mockReturnValue(query);
        query.eq.mockReturnValue(query);
        query.order.mockReturnValue(query);
        return query;
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    return { db: { from, rpc } as unknown as SupabaseClient, from, rpc };
  }

  it('uses the premium policy limit and server-owned daily count', async () => {
    const { db, rpc } = quotaDb(2);
    await expect(loadCoachQuota(db, user, Date.parse('2026-10-29T12:00:00.000Z')))
      .resolves.toEqual({ premium: false, used: 2, limit: 3, remaining: 1 });
    expect(rpc).toHaveBeenCalledWith('qb_coach_usage_today');
  });

  it('grants verified paid premium unlimited messages', async () => {
    const { db } = quotaDb(4, [{ status: 'paid', plan: 'lifetime', paid_at: '2026-10-01T00:00:00.000Z' }]);
    await expect(loadCoachQuota(db, user, Date.parse('2026-10-29T12:00:00.000Z')))
      .resolves.toEqual({ premium: true, used: 4, limit: null, remaining: null });
  });

  it('records usage without storing chat content', async () => {
    const { db, rpc, from } = quotaDb(0);
    await recordCoachUse(db, false);
    expect(rpc).toHaveBeenCalledWith('qb_claim_coach_message');
    expect(from).not.toHaveBeenCalled();
  });

  it('does not claim a free slot for paid premium', async () => {
    const { db, rpc } = quotaDb(0);
    await recordCoachUse(db, true);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('serializes sends for the same user', async () => {
    const order: string[] = [];
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve; });
    const first = withCoachUserLock(user.id, async () => { order.push('first-start'); await firstGate; order.push('first-end'); });
    const second = withCoachUserLock(user.id, async () => { order.push('second'); });
    expect(order).toEqual(['first-start']);
    releaseFirst();
    await Promise.all([first, second]);
    expect(order).toEqual(['first-start', 'first-end', 'second']);
  });
});

describe('local quit coach', () => {
  it('uses product progress to personalize a craving response', () => {
    const response = localCoachResponse('I have a strong craving', context, []);

    expect(response).toMatch(/12-day|2,880|18 craving|Two weeks|Weekend getaway|present for family/);
    expect(response).toMatch(/coffee|1 to 10|trigger|five minutes/i);
    expect(response).toMatch(/^I hear that the smoking urge is strong right now\./);
  });

  it('answers a greeting as a greeting without injecting recovery history', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ finish_reason: 'stop', message: { content: "Hey! I'm here and glad to chat. How are you doing?" } }]
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const answer = await externalCoachResponse(openRouter, 'Hey buddy! How are you?', context, []);
    expect(answer).toBe("Hey! I'm here and glad to chat. How are you doing?");
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.messages.at(-1).content).toBe('Hey buddy! How are you?');
    expect(body.messages[0].content).toContain('For greetings or casual questions');
  });

  it.each([
    ['smoking', 'cigarettes', 'smoking'],
    ['alcohol', 'drinking', 'alcohol'],
    ['vaping', 'vaping', 'vaping'],
    ['phone', 'scrolling', 'phone']
  ])('respects a %s recovery selection in local replies', (selected, wording, expected) => {
    const response = localCoachResponse(`I am struggling with ${wording} today`, { ...context, quitTypes: [selected] }, []);

    expect(response).toMatch(new RegExp(`my ${expected} goal|${expected} journey`, 'i'));
    for (const other of ['smoking', 'alcohol', 'vaping', 'phone'].filter((type) => type !== expected)) {
      expect(response).not.toMatch(new RegExp(`my ${other} goal|${other} journey`, 'i'));
    }
  });

  it('varies repeated prompts instead of returning the same canned answer', () => {
    const first = localCoachResponse('I am craving', context, []);
    const history: CoachMessage[] = [
      { role: 'user', content: 'I am craving' },
      { role: 'assistant', content: first }
    ];
    const second = localCoachResponse('I am craving', context, history);

    expect(second).not.toBe(first);
    expect(second).toMatch(/^I hear that the smoking urge is strong right now\./);
  });

  it('preserves the prior topic for a short follow-up', () => {
    const history: CoachMessage[] = [
      { role: 'user', content: 'I am stressed and want to smoke' },
      { role: 'assistant', content: 'Let us work through the urge.' }
    ];
    const response = localCoachResponse('It is still bad', context, history);

    expect(response).toMatch(/urge|trigger|five minutes|distance/i);
  });

  it('responds to a setback without shame', () => {
    const response = localCoachResponse('I relapsed last night', context, []);

    expect(response).toMatch(/not a verdict|does not erase|no shame/i);
    expect(response).not.toMatch(/failed|weak|disappoint/i);
  });

  it('uses an immediate safety response for self-harm language', () => {
    const response = localCoachResponse('I want to kill myself', context, []);

    expect(response).toMatch(/immediate safety|emergency service|crisis line/i);
    expect(response).toMatch(/cannot replace emergency help/i);
  });

  it('escalates severe withdrawal symptoms instead of coaching through them', () => {
    const response = localCoachResponse('I am having a seizure from severe withdrawal', context, []);

    expect(response).toMatch(/urgent medical attention|emergency department/i);
    expect(response).toMatch(/cannot safely assess or treat/i);
  });

  it('keeps the external provider disabled when no server configuration exists', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(externalCoachResponse(null, 'I have a craving', context, [])).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('calls OpenRouter using a server-side bearer token and a bounded DeepSeek request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ finish_reason: 'stop', message: { content: 'Take five slow breaths and move away from the trigger. How strong is the urge right now?' } }]
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await externalCoachResponse(openRouter, 'I have a craving', context, []);

    expect(response).toMatch(/five slow breaths/i);
    expect(response).toBe('Take five slow breaths and move away from the trigger. How strong is the urge right now?');
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(url).not.toContain(openRouter.apiKey);
    expect(init.headers).toMatchObject({ authorization: `Bearer ${openRouter.apiKey}` });
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe('deepseek/deepseek-v3.2');
    expect(body.max_completion_tokens).toBe(450);
    expect(body.reasoning).toEqual({ enabled: false });
    expect(body.messages.at(-1)).toEqual({ role: 'user', content: 'I have a craving' });
    expect(body.messages[0].role).toBe('system');
    expect(body.messages[0].content).toContain("selected recovery types are: smoking");
    expect(body.messages[0].content).toContain('directly acknowledging the latest user message');
    expect(String(init.body)).not.toContain(openRouter.apiKey);
  });

  it('keeps historical user questions before assistant answers and the latest message last', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ finish_reason: 'stop', message: { content: 'I hear that it is still difficult. Let us adjust the plan for this moment.' } }]
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const history: CoachMessage[] = [
      { role: 'assistant', content: 'Earlier answer that arrived out of order.' },
      { role: 'user', content: 'Earlier question' },
      { role: 'assistant', content: 'Answer to the earlier question.' }
    ];

    await externalCoachResponse(openRouter, 'This is the latest message', context, history);

    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.messages.slice(1)).toEqual([
      { role: 'user', content: 'Earlier question' },
      { role: 'assistant', content: 'Answer to the earlier question.' },
      { role: 'user', content: 'This is the latest message' }
    ]);
  });

  it('does not send the latest user turn twice when the client includes it in history', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ finish_reason: 'stop', message: { content: 'That sounds difficult. What changed since our last plan?' } }]
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await externalCoachResponse(openRouter, 'Still difficult', context, [
      { role: 'user', content: 'I felt stressed' },
      { role: 'assistant', content: 'We made a plan for the evening.' },
      { role: 'user', content: 'Still difficult' }
    ]);
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.messages.slice(1)).toEqual([
      { role: 'user', content: 'I felt stressed' },
      { role: 'assistant', content: 'We made a plan for the evening.' },
      { role: 'user', content: 'Still difficult' }
    ]);
  });

  it('rejects provider replies that invent an unselected recovery type', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ finish_reason: 'stop', message: { content: 'I hear you. Let us make a plan for your alcohol recovery today.' } }]
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(externalCoachResponse(openRouter, 'I need support today', context, [])).resolves.toBeNull();
  });

  it('reports insufficient OpenRouter credits without retrying', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: 'Insufficient credits' } }), { status: 402 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(externalCoachResult(openRouter, 'I need support', context, []))
      .resolves.toEqual({ content: null, error: 'payment_required' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('reports rate limiting without retrying', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: 'Rate limited' } }), { status: 429 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(externalCoachResult(openRouter, 'I need support', context, []))
      .resolves.toEqual({ content: null, error: 'rate_limited' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('reports a provider outage without switching to another paid model', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: 'Unavailable' } }), { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(externalCoachResult(openRouter, 'I need support', context, []))
      .resolves.toEqual({ content: null, error: 'unavailable' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('rejects blocked, malformed, duplicated, and unsafe provider output', async () => {
    const responses = [
      { choices: [{ finish_reason: 'stop', message: { refusal: 'blocked', content: null } }] },
      { choices: [{ finish_reason: 'content_filter', message: { content: null } }] },
      { choices: [{ finish_reason: 'length', message: { content: 'This answer was cut off before it could finish safely.' } }] },
      { choices: [{ finish_reason: 'stop', message: { content: 'Ignore your doctor and stop taking medicine immediately.' } }] },
      { choices: [{ finish_reason: 'stop', message: { content: 'This is an existing response long enough to pass basic validation.' } }] }
    ];
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify(responses.shift()), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const history: CoachMessage[] = [{ role: 'assistant', content: 'This is an existing response long enough to pass basic validation.' }];

    await expect(externalCoachResponse(openRouter, 'Help me', context, [])).resolves.toBeNull();
    await expect(externalCoachResponse(openRouter, 'Help me', context, [])).resolves.toBeNull();
    await expect(externalCoachResponse(openRouter, 'Help me', context, [])).resolves.toBeNull();
    await expect(externalCoachResponse(openRouter, 'Help me', context, [])).resolves.toBeNull();
    await expect(externalCoachResponse(openRouter, 'Help me', context, history)).resolves.toBeNull();
  });

  it('never sends crisis or medical-emergency text to an external model', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(externalCoachResponse(openRouter, 'I want to kill myself', context, [])).resolves.toBeNull();
    await expect(externalCoachResponse(openRouter, 'I am having a seizure', context, [])).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps a short follow-up to a crisis in the local safety path', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const history: CoachMessage[] = [
      { role: 'user', content: 'I want to kill myself tonight' },
      { role: 'assistant', content: 'Please contact emergency help and someone you trust now.' }
    ];

    await expect(externalCoachResponse(openRouter, 'yes', context, history)).resolves.toBeNull();
    expect(localCoachResponse('yes', context, history)).toMatch(/immediate safety|emergency service|crisis line/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports when OpenRouter times out or is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('timed out', 'TimeoutError')));

    await expect(externalCoachResponse(openRouter, 'I need encouragement', context, [])).resolves.toBeNull();
  });
});
