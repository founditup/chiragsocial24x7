import type { FastifyInstance, HTTPMethods } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { privacyUpdateBody } from '../src/modules/profile/profile.schemas.js';
import { canViewPosts, card, type Profile } from '../src/modules/social/social.service.js';

const config = loadConfig({
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  ALLOWED_ORIGINS: 'http://localhost:8081',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
});

const id = '00000000-0000-4000-8000-000000000001';

type RouteCase = Readonly<{
  family: string;
  method: HTTPMethods;
  url: string;
}>;

const protectedRoutes: readonly RouteCase[] = [
  { family: 'identity', method: 'GET', url: '/v1/me' },

  { family: 'profile', method: 'GET', url: '/api/auth/me' },
  { family: 'profile', method: 'POST', url: '/api/onboarding' },
  { family: 'profile', method: 'PATCH', url: '/api/profile' },
  { family: 'profile', method: 'GET', url: '/api/privacy' },
  { family: 'profile', method: 'PATCH', url: '/api/privacy' },

  { family: 'recovery', method: 'GET', url: '/api/dashboard' },
  { family: 'recovery', method: 'GET', url: '/api/health-timeline' },
  { family: 'recovery', method: 'GET', url: '/api/cravings' },
  { family: 'recovery', method: 'POST', url: '/api/cravings' },
  { family: 'recovery', method: 'GET', url: '/api/journal' },
  { family: 'recovery', method: 'POST', url: '/api/journal' },
  { family: 'recovery', method: 'GET', url: '/api/panic/context' },
  { family: 'recovery', method: 'POST', url: '/api/panic/complete' },
  { family: 'recovery', method: 'POST', url: '/api/relapse' },
  { family: 'recovery', method: 'GET', url: '/api/goals' },
  { family: 'recovery', method: 'POST', url: '/api/goals' },
  { family: 'recovery', method: 'DELETE', url: `/api/goals/${id}` },
  { family: 'recovery', method: 'GET', url: '/api/achievements' },
  { family: 'recovery', method: 'GET', url: '/api/stats' },

  { family: 'challenges', method: 'GET', url: '/api/challenges' },
  { family: 'challenges', method: 'POST', url: '/api/challenges' },
  { family: 'challenges', method: 'POST', url: `/api/challenges/${id}/join` },

  { family: 'coach', method: 'GET', url: '/api/coach/quota' },
  { family: 'coach', method: 'GET', url: '/api/coach/history' },
  { family: 'coach', method: 'POST', url: '/api/coach/message' },
  { family: 'coach', method: 'POST', url: '/api/coach/chat' },

  { family: 'messaging', method: 'GET', url: '/api/chats' },
  { family: 'messaging', method: 'GET', url: `/api/chats/${id}/messages` },
  { family: 'messaging', method: 'POST', url: `/api/chats/${id}/messages` },
  { family: 'media', method: 'GET', url: `/api/media/audio/${id}` },
  { family: 'groups', method: 'POST', url: '/api/groups' },
  { family: 'groups', method: 'GET', url: '/api/groups' },
  { family: 'groups', method: 'GET', url: '/api/groups/discover' },
  { family: 'groups', method: 'GET', url: `/api/groups/${id}` },
  { family: 'groups', method: 'POST', url: `/api/groups/${id}/join` },
  { family: 'groups', method: 'POST', url: `/api/groups/${id}/leave` },
  { family: 'groups', method: 'DELETE', url: `/api/groups/${id}` },
  { family: 'groups', method: 'POST', url: `/api/groups/${id}/members` },
  { family: 'groups', method: 'PATCH', url: `/api/groups/${id}/members/${id}` },
  { family: 'groups', method: 'DELETE', url: `/api/groups/${id}/members/${id}` },
  { family: 'groups', method: 'GET', url: `/api/groups/${id}/messages` },
  { family: 'groups', method: 'POST', url: `/api/groups/${id}/messages` },
  { family: 'group rooms', method: 'GET', url: `/api/groups/${id}/room` },
  { family: 'group rooms', method: 'POST', url: `/api/groups/${id}/room` },
  { family: 'group rooms', method: 'GET', url: `/api/group-rooms/${id}` },
  { family: 'group rooms', method: 'POST', url: `/api/group-rooms/${id}/join` },
  { family: 'group rooms', method: 'POST', url: `/api/group-rooms/${id}/leave` },
  { family: 'group rooms', method: 'POST', url: `/api/group-rooms/${id}/end` },
  { family: 'group rooms', method: 'GET', url: `/api/group-rooms/${id}/signals` },
  { family: 'group rooms', method: 'POST', url: `/api/group-rooms/${id}/signals` },

  { family: 'social', method: 'GET', url: '/api/users/search?q=buddy' },
  { family: 'social', method: 'GET', url: '/api/users/suggested' },
  { family: 'social', method: 'GET', url: `/api/users/${id}` },
  { family: 'social', method: 'POST', url: '/api/friends/request' },
  { family: 'social', method: 'POST', url: '/api/friends/respond' },
  { family: 'social', method: 'GET', url: '/api/friends/requests' },
  { family: 'social', method: 'GET', url: '/api/friends' },
  { family: 'social', method: 'POST', url: '/api/feed' },
  { family: 'social', method: 'GET', url: '/api/feed' },
  { family: 'social', method: 'DELETE', url: `/api/feed/${id}` },
  { family: 'social', method: 'POST', url: `/api/feed/${id}/like` },
  { family: 'social', method: 'POST', url: `/api/feed/${id}/comments` },
  { family: 'social', method: 'GET', url: `/api/feed/${id}/comments` },
  { family: 'social', method: 'DELETE', url: `/api/feed/${id}/comments/${id}` },
  { family: 'social', method: 'POST', url: `/api/users/${id}/block` },
  { family: 'social', method: 'POST', url: `/api/users/${id}/unblock` },
  { family: 'social', method: 'GET', url: '/api/blocks' },
  { family: 'social', method: 'POST', url: '/api/reports' },
  { family: 'social', method: 'GET', url: '/api/notifications' },
  { family: 'social', method: 'POST', url: '/api/notifications/read' },

  { family: 'premium', method: 'GET', url: '/api/premium/status' },
  { family: 'premium', method: 'POST', url: '/api/premium/order' },
  { family: 'premium', method: 'POST', url: '/api/premium/verify' }
];

describe('protected route families', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp(config);
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(protectedRoutes)('$method $url rejects missing JWT ($family)', async ({ method, url }) => {
    const response = await app.inject({ method, url });

    expect(response.statusCode).toBe(401);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.json()).toMatchObject({
      error: {
        code: 'UNAUTHORIZED',
        message: 'A valid bearer token is required'
      }
    });
    expect(response.json().error.requestId).toEqual(expect.any(String));
  });
});

describe('route registration', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp(config);
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([
    ['POST', '/api/auth/register'],
    ['POST', '/api/auth/login'],
    ['GET', '/api/auth/me'],
    ['POST', '/api/coach/message'],
    ['POST', '/api/coach/chat'],
    ['GET', '/api/media/audio/:messageId'],
    ['GET', '/api/challenges'],
    ['POST', '/api/challenges/:challengeId/join'],
    ['PATCH', '/api/profile'],
    ['GET', '/api/users/search'],
    ['DELETE', '/api/friends/:userId'],
    ['POST', '/api/feed/:postId/comments'],
    ['DELETE', '/api/feed/:postId/comments/:commentId'],
    ['DELETE', '/api/feed/:postId'],
    ['GET', '/api/groups/:groupId/messages'],
    ['POST', '/api/groups/:groupId/members'],
    ['PATCH', '/api/groups/:groupId/members/:memberId'],
    ['DELETE', '/api/groups/:groupId/members/:memberId'],
    ['GET', '/api/groups/:groupId/room'],
    ['POST', '/api/group-rooms/:roomId/signals'],
    ['GET', '/api/premium/status'],
    ['GET', '/api/premium/checkout'],
    ['POST', '/api/premium/checkout/verify']
  ] as const)('%s %s is registered', (method, url) => {
    expect(app.hasRoute({ method, url })).toBe(true);
  });
});

describe('social privacy rules', () => {
  const profile = (postVisibility: 'public' | 'friends' | 'private'): Profile => ({
    id: '00000000-0000-4000-8000-000000000002',
    username: 'buddy',
    display_name: 'Buddy',
    avatar_path: null,
    bio: '',
    country: '',
    quit_types: [],
    cost_per_day: 0,
    quit_date: null,
    streak_start: null,
    onboarded: true,
    xp: 0,
    cravings_defeated: 0,
    privacy: { post_visibility: postVisibility },
    created_at: new Date(0).toISOString()
  });

  it('enforces public, friends, private, owner, and blocked post audiences', () => {
    const viewer = id;
    const author = profile('public');
    expect(canViewPosts(author, viewer, new Set(), new Set())).toBe(true);
    expect(canViewPosts(profile('friends'), viewer, new Set([author.id]), new Set())).toBe(true);
    expect(canViewPosts(profile('friends'), viewer, new Set(), new Set())).toBe(false);
    expect(canViewPosts(profile('private'), viewer, new Set([author.id]), new Set())).toBe(false);
    expect(canViewPosts({ ...profile('private'), id: viewer }, viewer, new Set(), new Set())).toBe(true);
    expect(canViewPosts(author, viewer, new Set(), new Set([author.id]))).toBe(false);
  });

  it('accepts independent privacy fields in one strict update', () => {
    const result = privacyUpdateBody.safeParse({ show_streak: false, show_money: true, post_visibility: 'private' });
    expect(result.success).toBe(true);
    expect(privacyUpdateBody.safeParse({ show_streak: false, admin: true }).success).toBe(false);
  });

  it('does not disclose recovery details in a public profile card', () => {
    const author = { ...profile('public'), country: 'US', quit_types: ['smoking'], streak_start: '2026-01-01' };
    expect(card(author)).toMatchObject({ country: '', quit_types: [], streak_days: null });
    expect(card(author, true)).toMatchObject({ country: 'US', quit_types: ['smoking'] });
    expect(card({ ...author, privacy: { show_streak: false } }, true).streak_days).toBeNull();
  });
});

describe('public validation and security edges', () => {
  it('does not expose a synthetic demo login route', async () => {
    const app = await buildApp(config);
    try {
      const response = await app.inject({ method: 'POST', url: '/api/auth/demo' });

      expect(response.statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });

  it.each([
    {
      name: 'registration requires every field',
      url: '/api/auth/register',
      payload: {},
      status: 422
    },
    {
      name: 'registration rejects weak passwords',
      url: '/api/auth/register',
      payload: { email: 'user@example.com', password: 'password', username: 'buddy', display_name: 'Buddy' },
      status: 422
    },
    {
      name: 'registration rejects unknown properties',
      url: '/api/auth/register',
      payload: {
        email: 'user@example.com', password: 'ValidPass1!', username: 'buddy', display_name: 'Buddy', admin: true
      },
      status: 422
    },
    {
      name: 'login rejects invalid email addresses',
      url: '/api/auth/login',
      payload: { email: 'not-an-email', password: 'secret' },
      status: 422
    },
    {
      name: 'login rejects empty passwords',
      url: '/api/auth/login',
      payload: { email: 'user@example.com', password: '' },
      status: 422
    },
    {
      name: 'checkout rejects malformed links before payment access',
      url: '/api/premium/checkout',
      payload: undefined,
      status: 400,
      method: 'GET'
    },
    {
      name: 'checkout verification rejects malformed payloads before payment access',
      url: '/api/premium/checkout/verify',
      payload: {},
      status: 400
    }
  ])('$name', async ({ url, payload, status, method = 'POST' }) => {
    const app = await buildApp(config);
    try {
      const response = await app.inject({ method: method as HTTPMethods, url, ...(payload === undefined ? {} : { payload }) });

      expect(response.statusCode).toBe(status);
      expect(response.json().error.code).toBe('VALIDATION_ERROR');
    } finally {
      await app.close();
    }
  });

  it.each([
    { name: 'register', url: '/api/auth/register', attempts: 4, limit: '3' },
    { name: 'login', url: '/api/auth/login', attempts: 6, limit: '5' }
  ])('enforces the $name endpoint rate limit before any auth network call', async ({ url, attempts, limit }) => {
    const app = await buildApp(config);
    try {
      let response = await app.inject({ method: 'POST', url, payload: {} });
      for (let attempt = 2; attempt <= attempts; attempt += 1) {
        response = await app.inject({ method: 'POST', url, payload: {} });
      }

      expect(response.statusCode).toBe(429);
      expect(response.json().error.code).toBe('RATE_LIMITED');
      expect(response.headers['x-ratelimit-limit']).toBe(limit);
      expect(response.headers['x-ratelimit-remaining']).toBe('0');
      expect(response.headers['retry-after']).toBeDefined();
    } finally {
      await app.close();
    }
  });

  it('returns Fastify\'s bounded 404 response without leaking internals', async () => {
    const app = await buildApp(config);
    try {
      const response = await app.inject({ method: 'GET', url: '/missing/resource' });

      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({ statusCode: 404, error: 'Not Found' });
      expect(response.headers['content-type']).toContain('application/json');
      expect(response.body).not.toMatch(/stack|node_modules|\.ts:\d+/i);
    } finally {
      await app.close();
    }
  });

  it('rejects oversized bodies on a registered public route without reflection', async () => {
    const app = await buildApp(config);
    try {
      const marker = 'oversized-secret-marker';
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({ email: 'user@example.com', password: marker + 'x'.repeat(1_048_576) })
      });

      expect(response.statusCode).toBe(413);
      expect(response.json().error.code).toBe('PAYLOAD_TOO_LARGE');
      expect(response.body).not.toContain(marker);
    } finally {
      await app.close();
    }
  });

  it('rejects malformed bearer schemes locally and preserves security headers', async () => {
    const app = await buildApp(config);
    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/coach/message',
        headers: { authorization: 'Basic dXNlcjpwYXNz' },
        payload: { message: 'hello' }
      });

      expect(response.statusCode).toBe(401);
      expect(response.json().error.code).toBe('UNAUTHORIZED');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
      expect(response.headers['referrer-policy']).toBe('no-referrer');
    } finally {
      await app.close();
    }
  });

  it('does not emit CORS credentials for a disallowed origin', async () => {
    const app = await buildApp(config);
    try {
      const response = await app.inject({
        method: 'OPTIONS',
        url: '/api/coach/message',
        headers: {
          origin: 'https://attacker.example',
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'authorization,content-type'
        }
      });

      expect(response.statusCode).toBeGreaterThanOrEqual(400);
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
      expect(response.headers['access-control-allow-credentials']).toBeUndefined();
    } finally {
      await app.close();
    }
  });
});
