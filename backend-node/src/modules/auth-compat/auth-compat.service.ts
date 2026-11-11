import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { ZodType } from 'zod';

import type { Config } from '../../config.js';
import { AppError } from '../../errors.js';
import {
  getOwnProfile,
  profileResponse,
  type ProfileRow
} from '../profile/profile.service.js';

type AuthFailure = Readonly<{
  code?: string | undefined;
  message: string;
  status?: number | undefined;
}>;

export function parseAuthBody<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;

  const message = result.error.issues
    .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
    .join('; ');
  throw new AppError(422, 'VALIDATION_ERROR', message);
}

export function createPublicAuthClient(config: Config): SupabaseClient {
  return createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    }
  });
}

export async function authenticatedUserResponse(
  config: Config,
  session: Session,
  user: User
) {
  const client = createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    },
    global: { headers: { Authorization: `Bearer ${session.access_token}` } }
  });
  const profile = await loadCreatedProfile(client, user.id);

  return {
    token: session.access_token,
    refresh_token: session.refresh_token,
    user: profileResponse(profile, user)
  };
}

export function confirmationRequiredResponse(user: User) {
  const username = stringMetadata(user, 'username', `user_${user.id.slice(0, 8)}`);
  const displayName = stringMetadata(user, 'display_name', 'QuitBuddy');

  return {
    token: null,
    user: {
      id: user.id,
      email: user.email ?? null,
      username,
      display_name: displayName,
      is_guest: false,
      avatar: null,
      bio: '',
      country: '',
      age: null,
      gender: '',
      quit_types: [],
      daily_count: 0,
      cost_per_day: 0,
      years_addicted: 0,
      reasons: [],
      quit_date: null,
      streak_start: null,
      onboarded: false,
      xp: 0,
      cravings_defeated: 0,
      relapse_count: 0,
      created_at: user.created_at,
      updated_at: user.updated_at ?? user.created_at
    },
    email_confirmation_required: true
  };
}

export function authFailure(error: AuthFailure): AppError {
  switch (error.code) {
    case 'invalid_credentials':
      return new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    case 'email_not_confirmed':
      return new AppError(403, 'EMAIL_NOT_CONFIRMED', 'Confirm your email before signing in');
    case 'email_exists':
    case 'user_already_exists':
    case 'identity_already_exists':
      return new AppError(409, 'ACCOUNT_EXISTS', 'An account with this email already exists');
    case 'weak_password':
      return new AppError(422, 'WEAK_PASSWORD', 'Password does not meet the configured security policy');
    case 'anonymous_provider_disabled':
      return new AppError(503, 'ANONYMOUS_PROVIDER_DISABLED', 'Anonymous sign-ins are disabled for this Supabase project');
    case 'signup_disabled':
    case 'email_provider_disabled':
    case 'provider_disabled':
      return new AppError(503, 'AUTH_PROVIDER_DISABLED', 'This authentication provider is disabled');
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return new AppError(429, 'AUTH_RATE_LIMITED', 'Too many authentication attempts. Please try again later.');
    case 'email_address_invalid':
    case 'email_address_not_authorized':
    case 'validation_failed':
      return new AppError(422, 'VALIDATION_ERROR', 'The supplied account details are invalid');
    default:
      return new AppError(
        safeAuthStatus(error.status),
        'AUTH_REQUEST_FAILED',
        'Authentication could not be completed'
      );
  }
}

async function loadCreatedProfile(client: SupabaseClient, userId: string): Promise<ProfileRow> {
  // The auth trigger is transactional, but short retries make the compatibility route
  // resilient if profile creation is later moved to an asynchronous hook.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await getOwnProfile(client, userId);
    } catch (error) {
      if (!(error instanceof AppError) || error.code !== 'PROFILE_NOT_FOUND' || attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 40 * (attempt + 1)));
    }
  }
  throw new AppError(500, 'PROFILE_NOT_FOUND', 'Profile was not created');
}

function stringMetadata(user: User, key: string, fallback: string): string {
  const value = user.user_metadata[key];
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function safeAuthStatus(status: number | undefined): number {
  if (status === 400 || status === 401 || status === 403 || status === 409 || status === 422 || status === 429) {
    return status;
  }
  return 502;
}
