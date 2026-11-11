import type { FastifyPluginAsync, FastifyRequest } from 'fastify';

import { createAuthGuard } from '../../auth.js';
import type { Config } from '../../config.js';
import { AppError } from '../../errors.js';
import { createRequestSupabase } from '../../supabase.js';
import { onboardingBody, privacyUpdateBody, profileUpdateBody } from './profile.schemas.js';
import {
  databaseError,
  getOwnProfile,
  parseBody,
  privacyResponse,
  profileResponse
} from './profile.service.js';

export const profileRoutes: FastifyPluginAsync<{ config: Config }> = async (app, { config }) => {
  app.addHook('preHandler', createAuthGuard(config));

  app.get('/auth/me', async (request) => {
    const profile = await getOwnProfile(database(config, request), request.authUser.id);
    return profileResponse(profile, request.authUser);
  });

  app.post('/onboarding', async (request) => {
    const body = parseBody(onboardingBody, request.body);
    const client = database(config, request);
    const current = await getOwnProfile(client, request.authUser.id);
    const now = new Date().toISOString();
    const { triggers, high_risk_time, previous_attempt, ...profileFields } = body;
    const plan = {
      user_id: request.authUser.id,
      target_quit_date: body.quit_date.slice(0, 10),
      quit_types: body.quit_types,
      triggers,
      high_risk_times: high_risk_time ? [high_risk_time] : [],
      previous_attempt_notes: previous_attempt,
      reasons: body.reasons,
      age: body.age,
      gender: body.gender,
      country: body.country,
      daily_count: body.daily_count,
      cost_per_day: body.cost_per_day,
      years_addicted: body.years_addicted,
      updated_at: now
    };
    const { error: planError } = await client.from('qb_quit_plans').upsert(plan, { onConflict: 'user_id' });
    if (planError) throw databaseError(planError, 'Unable to save quit plan');
    const update = {
      ...profileFields,
      streak_start: body.quit_date,
      onboarded: true,
      xp: current.onboarded ? current.xp : current.xp + 50,
      updated_at: now
    };

    const { data, error } = await client
      .from('qb_profiles')
      .update(update)
      .eq('id', request.authUser.id)
      .eq('updated_at', current.updated_at)
      .select()
      .maybeSingle();

    if (error) throw databaseError(error, 'Unable to complete onboarding');
    if (!data) throw new AppError(409, 'CONCURRENT_UPDATE', 'Profile changed; please try again');
    return profileResponse(data, request.authUser);
  });

  app.patch('/profile', async (request) => {
    const body = parseBody(profileUpdateBody, request.body);
    const client = database(config, request);
    const { avatar, ...fields } = body;
    const update = {
      ...fields,
      ...(avatar !== undefined ? { avatar_path: avatar } : {}),
      updated_at: new Date().toISOString()
    };

    const { data, error } = await client
      .from('qb_profiles')
      .update(update)
      .eq('id', request.authUser.id)
      .select()
      .maybeSingle();

    if (error) throw databaseError(error, 'Unable to update profile');
    if (!data) throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profile not found');
    return profileResponse(data, request.authUser);
  });

  app.get('/privacy', async (request) => {
    const profile = await getOwnProfile(database(config, request), request.authUser.id);
    return privacyResponse(profile.privacy);
  });

  app.patch('/privacy', async (request) => {
    const patch = parseBody(privacyUpdateBody, request.body);
    const client = database(config, request);
    const profile = await getOwnProfile(client, request.authUser.id);
    const privacy = { ...privacyResponse(profile.privacy), ...patch };
    const { data, error } = await client
      .from('qb_profiles')
      .update({ privacy, updated_at: new Date().toISOString() })
      .eq('id', request.authUser.id)
      .eq('updated_at', profile.updated_at)
      .select('privacy')
      .maybeSingle();

    if (error) throw databaseError(error, 'Unable to update privacy settings');
    if (!data) throw new AppError(409, 'CONCURRENT_UPDATE', 'Privacy settings changed; please try again');
    return privacyResponse(data.privacy as Record<string, unknown> | null);
  });
};

function database(config: Config, request: FastifyRequest) {
  return createRequestSupabase(config, request.headers.authorization);
}
