import { describe, expect, it } from 'vitest';

import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

const config = loadConfig({
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  ALLOWED_ORIGINS: 'http://localhost:8081',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
});

describe('operational routes', () => {
  it('serves health and readiness without rate limiting', async () => {
    const app = await buildApp(config);
    try {
      const health = await app.inject({ method: 'GET', url: '/healthz' });
      const readiness = await app.inject({ method: 'GET', url: '/readyz' });

      expect(health.statusCode).toBe(200);
      expect(health.json()).toEqual({ status: 'ok' });
      expect(health.headers['x-ratelimit-limit']).toBeUndefined();
      expect(readiness.statusCode).toBe(200);
      expect(readiness.json()).toEqual({ status: 'ready' });
      expect(readiness.headers['x-ratelimit-limit']).toBeUndefined();
    } finally {
      await app.close();
    }
  });

  it('rejects unauthenticated API requests', async () => {
    const app = await buildApp(config);
    try {
      const response = await app.inject({ method: 'GET', url: '/v1/me' });

      expect(response.statusCode).toBe(401);
      expect(response.json().error).toMatchObject({
        code: 'UNAUTHORIZED',
        message: 'A valid bearer token is required'
      });
    } finally {
      await app.close();
    }
  });
});

describe('security middleware', () => {
  it('adds baseline browser security headers', async () => {
    const app = await buildApp(config);
    try {
      const response = await app.inject({ method: 'GET', url: '/healthz' });

      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
      expect(response.headers['strict-transport-security']).toContain('max-age=31536000');
      expect(response.headers['referrer-policy']).toBe('no-referrer');
      expect(response.headers['x-dns-prefetch-control']).toBe('off');
    } finally {
      await app.close();
    }
  });

  it('allows configured origins and supports credentialed preflight', async () => {
    const app = await buildApp(config);
    try {
      const response = await app.inject({
        method: 'OPTIONS',
        url: '/v1/me',
        headers: {
          origin: 'http://localhost:8081',
          'access-control-request-method': 'GET',
          'access-control-request-headers': 'authorization,x-request-id'
        }
      });

      expect(response.statusCode).toBe(204);
      expect(response.headers['access-control-allow-origin']).toBe('http://localhost:8081');
      expect(response.headers['access-control-allow-credentials']).toBe('true');
      expect(response.headers['access-control-allow-methods']).toContain('GET');
      expect(response.headers['access-control-allow-headers']?.toLowerCase()).toContain('authorization');
    } finally {
      await app.close();
    }
  });

  it('allows the Buddy chat request headers in browser preflight', async () => {
    const app = await buildApp(config);
    try {
      const response = await app.inject({
        method: 'OPTIONS',
        url: '/api/coach/message',
        headers: {
          origin: 'http://localhost:8081',
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'authorization,content-type,cache-control,x-request-id'
        }
      });

      expect(response.statusCode).toBe(204);
      expect(response.headers['access-control-allow-origin']).toBe('http://localhost:8081');
      expect(response.headers['access-control-allow-headers']?.toLowerCase()).toContain('cache-control');
    } finally {
      await app.close();
    }
  });

  it('allows Expo web from a loopback origin on any development port', async () => {
    const app = await buildApp(config);
    try {
      const response = await app.inject({
        method: 'OPTIONS',
        url: '/api/coach/history',
        headers: {
          origin: 'http://localhost:8093',
          'access-control-request-method': 'GET',
          'access-control-request-headers': 'authorization,x-request-id'
        }
      });

      expect(response.statusCode).toBe(204);
      expect(response.headers['access-control-allow-origin']).toBe('http://localhost:8093');
      expect(response.headers['access-control-allow-credentials']).toBe('true');
    } finally {
      await app.close();
    }
  });

  it('rejects origins outside the configured allowlist', async () => {
    const app = await buildApp(config);
    try {
      const response = await app.inject({
        method: 'GET',
        url: '/healthz',
        headers: { origin: 'https://attacker.example' }
      });

      expect(response.statusCode).toBeGreaterThanOrEqual(400);
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
      expect(response.json().error.code).toBe('INTERNAL_ERROR');
    } finally {
      await app.close();
    }
  });

  it('uses a caller request ID and generates one when absent', async () => {
    const app = await buildApp(config);
    try {
      const supplied = await app.inject({
        method: 'GET',
        url: '/v1/me',
        headers: { 'x-request-id': 'trace-test-123' }
      });
      const generated = await app.inject({ method: 'GET', url: '/v1/me' });

      expect(supplied.json().error.requestId).toBe('trace-test-123');
      expect(generated.json().error.requestId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      );
    } finally {
      await app.close();
    }
  });

  it('rejects request bodies larger than one MiB', async () => {
    const app = await buildApp(config);
    try {
      const marker = 'must-not-be-reflected';
      const response = await app.inject({
        method: 'POST',
        url: '/not-a-route',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({ value: marker + 'x'.repeat(1_048_576) })
      });

      expect(response.statusCode).toBeGreaterThanOrEqual(400);
      expect(response.body).not.toContain(marker);
    } finally {
      await app.close();
    }
  });

  it('enforces the request budget for non-operational routes by client address', async () => {
    const app = await buildApp(config);
    try {
      let response = await app.inject({ method: 'GET', url: '/v1/me' });
      for (let requestNumber = 2; requestNumber <= 301; requestNumber += 1) {
        response = await app.inject({ method: 'GET', url: '/v1/me' });
      }

      expect(response.statusCode).toBe(429);
      expect(response.json().error.code).toBe('RATE_LIMITED');
      expect(response.headers['x-ratelimit-limit']).toBe('300');
      expect(response.headers['x-ratelimit-remaining']).toBe('0');
      expect(response.headers['retry-after']).toBeDefined();
    } finally {
      await app.close();
    }
  });
});
