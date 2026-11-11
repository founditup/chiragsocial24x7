import type { FastifyInstance } from 'fastify';
import type { ZodType } from 'zod';

import { createAuthGuard } from '../../auth.js';
import type { Config } from '../../config.js';
import { AppError } from '../../errors.js';
import { createRequestSupabase } from '../../supabase.js';
import { challengeParams, challengeTypeSchema, createChallengeBody } from './challenge.schemas.js';
import { failDatabase, profileBaseline, visibleChallenges } from './challenge.service.js';

export async function registerChallengeRoutes(app: FastifyInstance, config: Config): Promise<void> {
  const auth = { preHandler: createAuthGuard(config) };

  app.get('/api/challenges', auth, async (request) => {
    const db = createRequestSupabase(config, request.headers.authorization);
    return visibleChallenges(db, request.authUser.id);
  });

  app.post('/api/challenges', auth, async (request) => {
    const body = parse(createChallengeBody, request.body);
    const parsedType = challengeTypeSchema.safeParse(body.type);
    if (!parsedType.success) throw new AppError(400, 'INVALID_CHALLENGE_TYPE', 'Invalid challenge type');

    const db = createRequestSupabase(config, request.headers.authorization);
    const now = new Date();
    const startsAt = now.toISOString();
    const endsAt = new Date(now.getTime() + body.duration_days * 86_400_000).toISOString();
    const baseline = await profileBaseline(db, request.authUser.id);
    const inserted = await db.from('qb_challenges').insert({
      creator_id: request.authUser.id,
      title: body.title,
      type: parsedType.data,
      duration_days: body.duration_days,
      starts_at: startsAt,
      ends_at: endsAt
    }).select('id,creator_id,title,type,duration_days,starts_at,ends_at,created_at').single();
    if (inserted.error) failDatabase(inserted.error, 'Unable to create challenge');

    const participant = await db.from('qb_challenge_participants').insert({
      challenge_id: inserted.data.id,
      user_id: request.authUser.id,
      baseline
    }).select('user_id,joined_at,baseline').single();
    if (participant.error) failDatabase(participant.error, 'Unable to join the created challenge');

    return {
      id: inserted.data.id,
      title: inserted.data.title,
      type: inserted.data.type,
      duration_days: inserted.data.duration_days,
      creator_id: inserted.data.creator_id,
      participants: [participant.data],
      start_at: inserted.data.starts_at,
      end_at: inserted.data.ends_at,
      created_at: inserted.data.created_at
    };
  });

  app.post('/api/challenges/:challengeId/join', auth, async (request) => {
    const { challengeId } = parse(challengeParams, request.params);
    const db = createRequestSupabase(config, request.headers.authorization);
    const challenge = await db
      .from('qb_challenges')
      .select('id,ends_at')
      .eq('id', challengeId)
      .maybeSingle();
    if (challenge.error) failDatabase(challenge.error, 'Unable to load challenge');
    if (!challenge.data) throw new AppError(404, 'NOT_FOUND', 'Challenge not found');
    if (Date.parse(challenge.data.ends_at) <= Date.now()) {
      throw new AppError(400, 'CHALLENGE_ENDED', 'Challenge has ended');
    }

    const baseline = await profileBaseline(db, request.authUser.id);
    const joined = await db.from('qb_challenge_participants').insert({
      challenge_id: challengeId,
      user_id: request.authUser.id,
      baseline
    });
    if (joined.error) failDatabase(joined.error, 'Unable to join challenge');
    return { ok: true };
  });
}

function parse<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const message = result.error.issues.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`).join('; ');
    throw new AppError(422, 'VALIDATION_ERROR', message);
  }
  return result.data;
}
