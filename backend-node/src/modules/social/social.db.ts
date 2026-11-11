import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { FastifyRequest } from 'fastify';

import type { Config } from '../../config.js';
import { AppError } from '../../errors.js';

export function userDatabase(config: Config, request: FastifyRequest): SupabaseClient {
  const token = /^Bearer ([A-Za-z0-9._~+/=-]+)$/.exec(request.headers.authorization ?? '')?.[1];
  if (!token) throw new AppError(401, 'UNAUTHORIZED', 'A valid bearer token is required');
  return createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
}

export function failDatabase(error: { code?: string; message: string } | null, message: string): never {
  if (error?.code === '23505') throw new AppError(409, 'CONFLICT', message);
  if (error?.code === '23503') throw new AppError(404, 'NOT_FOUND', message);
  if (error?.code === '42501') throw new AppError(403, 'FORBIDDEN', 'You are not allowed to perform this action');
  throw new AppError(500, 'DATABASE_ERROR', message);
}

