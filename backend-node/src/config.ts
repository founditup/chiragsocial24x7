import { z } from 'zod';

const modelName = z.string().trim().min(3).max(160).regex(
  /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:-]*$/i,
  'OpenRouter models must use a provider/model slug'
);

const openRouterSecret = z.preprocess(
  (value) => typeof value === 'string' && value.trim() === '' ? undefined : value,
  z.string().trim().regex(/^sk-or-v1-[a-z0-9_-]{20,}$/i, 'OpenRouter key must use the sk-or-v1- format').optional()
);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  ALLOWED_ORIGINS: z.string().min(1),
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  OPENROUTER_API_KEY: openRouterSecret,
  OPENROUTER_MODEL: modelName.default('deepseek/deepseek-v3.2'),
  OPENROUTER_TIMEOUT_MS: z.coerce.number().int().min(1000).max(9000).default(8000)
});

export type OpenRouterConfig = Readonly<{
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
}>;

export type Config = Readonly<{
  nodeEnv: 'development' | 'test' | 'production';
  host: string;
  port: number;
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  allowedOrigins: readonly string[];
  supabaseUrl: string;
  supabasePublishableKey: string;
  requestTimeoutMs: number;
  openRouter: OpenRouterConfig | null;
}>;

export function loadConfig(input: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const allowedOrigins = parsed.data.ALLOWED_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean);
  if (parsed.data.NODE_ENV === 'production' && allowedOrigins.includes('*')) {
    throw new Error('ALLOWED_ORIGINS must not contain * in production');
  }
  const openRouter = parsed.data.OPENROUTER_API_KEY ? Object.freeze({
    apiKey: parsed.data.OPENROUTER_API_KEY,
    baseUrl: 'https://openrouter.ai/api/v1',
    model: parsed.data.OPENROUTER_MODEL,
    timeoutMs: parsed.data.OPENROUTER_TIMEOUT_MS
  }) : null;

  return Object.freeze({
    nodeEnv: parsed.data.NODE_ENV,
    host: parsed.data.HOST,
    port: parsed.data.PORT,
    logLevel: parsed.data.LOG_LEVEL,
    allowedOrigins,
    supabaseUrl: parsed.data.SUPABASE_URL,
    supabasePublishableKey: parsed.data.SUPABASE_PUBLISHABLE_KEY,
    requestTimeoutMs: parsed.data.REQUEST_TIMEOUT_MS,
    openRouter
  });
}
