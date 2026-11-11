import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { createAuthGuard } from '../../auth.js';
import type { Config } from '../../config.js';
import { AppError } from '../../errors.js';
import { createRequestSupabase } from '../../supabase.js';
import { loadCoachState } from './coach.context.js';
import { loadCoachQuota, recordCoachUse, withCoachUserLock } from './coach.quota.js';
import { externalCoachResult, localCoachResponse } from './coach.service.js';
import type { CoachProviderError } from './openrouter.client.js';

const providerErrors: Record<CoachProviderError, { status: number; code: string; message: string }> = {
  not_configured: { status: 503, code: 'COACH_NOT_CONFIGURED', message: 'Buddy AI is not configured on this server.' },
  rate_limited: { status: 429, code: 'COACH_PROVIDER_RATE_LIMIT', message: 'The AI provider is rate limiting requests. Please try again later.' },
  payment_required: { status: 503, code: 'COACH_PROVIDER_PAYMENT_REQUIRED', message: 'The AI provider account needs more credits before Buddy can reply.' },
  invalid_key: { status: 503, code: 'COACH_PROVIDER_AUTH', message: 'Buddy AI provider credentials are invalid or not authorized.' },
  model_unavailable: { status: 503, code: 'COACH_MODEL_UNAVAILABLE', message: 'The configured AI model is not available to this account.' },
  unavailable: { status: 503, code: 'COACH_PROVIDER_UNAVAILABLE', message: 'The AI provider is temporarily unavailable. Please try again later.' },
  invalid_response: { status: 503, code: 'COACH_INVALID_RESPONSE', message: 'Buddy could not produce a safe response. Please try rephrasing your message.' }
};

const requestSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().trim().min(1).max(2000)
  }).strict()).max(20).default([])
}).strict();

export async function registerCoachRoutes(app: FastifyInstance, config: Config): Promise<void> {
  const auth = createAuthGuard(config);

  // Legacy clients can still reach these endpoints; new chat history is device-local.
  app.get('/api/coach/history', { preHandler: auth }, async (_request, reply) =>
    reply.header('Cache-Control', 'no-store').send({ items: [] }));
  app.delete('/api/coach/history', { preHandler: auth }, async (_request, reply) =>
    reply.header('Cache-Control', 'no-store').code(204).send());
  app.get('/api/coach/quota', { preHandler: auth }, async (request, reply) => {
    const db = createRequestSupabase(config, request.headers.authorization);
    const quota = await loadCoachQuota(db, request.authUser);
    return reply.header('Cache-Control', 'no-store').send(quota);
  });

  const messageHandler = async (request: FastifyRequest, reply: FastifyReply) => {
    const parsed = requestSchema.safeParse(request.body);
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid coaching message or history');
    const { message, history } = parsed.data;
    const db = createRequestSupabase(config, request.headers.authorization);
    const { context } = await loadCoachState(db, request.authUser.id);
    const emergencyPattern = /\b(suicide|suicidal|kill myself|end my life|self[- ]?harm|hurt myself|seizure|chest pain|cannot breathe|can't breathe|severe withdrawal|overdose)\b/i;
    const urgent = emergencyPattern.test(message) || history.slice(-2).some((item) => item.role === 'user' && emergencyPattern.test(item.content));
    const response = urgent ? localCoachResponse(message, context, history) : await withCoachUserLock(request.authUser.id, async () => {
      const quota = await loadCoachQuota(db, request.authUser);
      if (quota.remaining === 0) throw new AppError(402, 'COACH_DAILY_LIMIT', 'Free daily Buddy message limit reached.');
      const result = await externalCoachResult(config.openRouter, message, context, history);
      if (!result.content) {
        const error = providerErrors[result.error ?? 'invalid_response'];
        throw new AppError(error.status, error.code, error.message);
      }
      await recordCoachUse(db, quota.premium);
      return result.content;
    });
    return reply.header('Cache-Control', 'no-store').code(200).send({ content: response, source: urgent ? 'fallback' : 'provider' });
  };

  const options = { preHandler: auth, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } };
  app.post('/api/coach/message', options, messageHandler);
  app.post('/api/coach/chat', options, messageHandler);
}
