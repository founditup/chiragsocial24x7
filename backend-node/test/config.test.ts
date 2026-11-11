import { describe, expect, it } from 'vitest';

import { loadConfig } from '../src/config.js';

const required = {
  ALLOWED_ORIGINS: 'https://app.quitbuddy.example',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
};
const openRouterKey = `sk-or-v1-${'a'.repeat(40)}`;

describe('security configuration', () => {
  it('rejects wildcard CORS in production', () => {
    expect(() => loadConfig({ ...required, NODE_ENV: 'production', ALLOWED_ORIGINS: '*' })).toThrow(
      'ALLOWED_ORIGINS must not contain * in production'
    );
  });

  it('rejects missing Supabase credentials and invalid timeouts', () => {
    expect(() => loadConfig({ ALLOWED_ORIGINS: required.ALLOWED_ORIGINS })).toThrow(
      'Invalid environment configuration'
    );
    expect(() => loadConfig({ ...required, REQUEST_TIMEOUT_MS: '999' })).toThrow(
      'Invalid environment configuration'
    );
  });

  it('normalizes an explicit origin allowlist', () => {
    const config = loadConfig({
      ...required,
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'https://app.quitbuddy.example, https://admin.quitbuddy.example'
    });

    expect(config.allowedOrigins).toEqual([
      'https://app.quitbuddy.example',
      'https://admin.quitbuddy.example'
    ]);
    expect(Object.isFrozen(config)).toBe(true);
  });

  it('validates optional OpenRouter settings and uses a provider/model slug', () => {
    const disabled = loadConfig(required);
    const enabled = loadConfig({
      ...required,
      OPENROUTER_API_KEY: openRouterKey,
      OPENROUTER_MODEL: 'deepseek/deepseek-v3.2'
    });

    expect(disabled.openRouter).toBeNull();
    expect(enabled.openRouter).toEqual({
      apiKey: openRouterKey,
      baseUrl: 'https://openrouter.ai/api/v1',
      model: 'deepseek/deepseek-v3.2',
      timeoutMs: 8000
    });
    expect(Object.isFrozen(enabled.openRouter)).toBe(true);
    expect(() => loadConfig({
      ...required,
      OPENROUTER_API_KEY: openRouterKey,
      OPENROUTER_MODEL: '../unsafe-model'
    })).toThrow('Invalid environment configuration');
    expect(() => loadConfig({
      ...required,
      OPENROUTER_API_KEY: 'not-a-key'
    })).toThrow('Invalid environment configuration');
  });
});
