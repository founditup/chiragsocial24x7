import { createClient, type User } from '@supabase/supabase-js';
import type { FastifyRequest } from 'fastify';

import type { Config } from './config.js';
import { AppError } from './errors.js';

declare module 'fastify' {
  interface FastifyRequest {
    authUser: User;
  }
}

export function createAuthGuard(config: Config) {
  const supabase = createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    }
  });

  return async function requireAuth(request: FastifyRequest): Promise<void> {
    const token = bearerToken(request.headers.authorization);
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'A valid bearer token is required');
    }

    const { data, error } = await supabase.auth.getClaims(token);
    const userId = data?.claims?.sub;
    if (error || typeof userId !== 'string') {
      request.log.info({ requestId: request.id, reason: error?.message }, 'Rejected invalid access token');
      throw new AppError(401, 'UNAUTHORIZED', 'A valid bearer token is required');
    }

    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'A valid bearer token is required');
    }

    request.authUser = userData.user;
  };
}

function bearerToken(authorization: string | undefined): string | undefined {
  if (!authorization) return undefined;
  const match = /^Bearer ([A-Za-z0-9._~+/=-]+)$/.exec(authorization);
  return match?.[1];
}
