import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';

import { createAuthGuard } from './auth.js';
import type { Config } from './config.js';
import { errorHandler } from './errors.js';
import { registerAuthCompatibilityRoutes } from './modules/auth-compat/auth-compat.routes.js';
import { registerChallengeRoutes } from './modules/challenges/challenge.routes.js';
import { registerCoachRoutes } from './modules/coach/coach.routes.js';
import { registerCallRoutes } from './modules/calls/call.routes.js';
import { registerGroupRoomRoutes } from './modules/group-rooms/group-room.routes.js';
import { registerCommunityRoutes } from './modules/community/community.routes.js';
import { registerPremiumRoutes } from './modules/premium/premium.routes.js';
import { profileRoutes } from './modules/profile/profile.routes.js';
import { recoveryRoutes } from './modules/recovery/routes.js';
import { registerSocialRoutes } from './modules/social/social.routes.js';

function isAllowedOrigin(origin: string | undefined, allowedOrigins: readonly string[]): boolean {
  if (!origin || allowedOrigins.includes(origin)) return true;
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

export async function buildApp(config: Config): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: config.logLevel,
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'res.headers.set-cookie',
          'request.headers.authorization',
          'request.headers.cookie'
        ],
        censor: '[REDACTED]'
      },
      ...(config.nodeEnv === 'development' ? { transport: { target: 'pino-pretty' } } : {})
    },
    requestIdHeader: 'x-request-id',
    genReqId: () => crypto.randomUUID(),
    bodyLimit: 1_048_576,
    connectionTimeout: config.requestTimeoutMs,
    requestTimeout: config.requestTimeoutMs,
    trustProxy: config.nodeEnv === 'production'
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
  });
  await app.register(cors, {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin, config.allowedOrigins)) return callback(null, true);
      callback(new Error('Origin is not allowed by CORS'), false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id', 'Cache-Control'],
    maxAge: 86400
  });
  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: '1 minute',
    ban: 2,
    keyGenerator: (request) => request.ip,
    errorResponseBuilder: (_request, context) => ({
      statusCode: 429,
      code: 'RATE_LIMITED',
      error: 'Too Many Requests',
      message: `Too many requests. Retry in ${context.after}.`
    })
  });

  app.setErrorHandler(errorHandler);
  app.get('/healthz', { config: { rateLimit: false } }, async () => ({ status: 'ok' }));
  app.get('/readyz', { config: { rateLimit: false } }, async () => ({ status: 'ready' }));
  app.get('/v1/me', { preHandler: createAuthGuard(config) }, async (request) => ({
    id: request.authUser.id,
    email: request.authUser.email ?? null
  }));
  await registerAuthCompatibilityRoutes(app, config);
  await registerChallengeRoutes(app, config);
  await registerCoachRoutes(app, config);
  await registerCallRoutes(app, config);
  await registerGroupRoomRoutes(app, config);
  await registerCommunityRoutes(app, config);
  await registerPremiumRoutes(app, config);
  await app.register(profileRoutes, { prefix: '/api', config });
  await app.register(recoveryRoutes, { prefix: '/api', config });
  await registerSocialRoutes(app, config);

  return app;
}
