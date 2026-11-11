import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import type { Config } from './config.js';
import { AppError } from './errors.js';

export function createRequestSupabase(config: Config, authorization: string | undefined): SupabaseClient {
  if (!authorization?.startsWith('Bearer ')) {
    throw new AppError(401, 'UNAUTHORIZED', 'A valid bearer token is required');
  }

  return createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { headers: { Authorization: authorization } }
  });
}
