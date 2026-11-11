import type { FastifyInstance } from 'fastify';

import type { Config } from '../../config.js';
import { AppError } from '../../errors.js';
import { loginBody, registerBody } from './auth-compat.schemas.js';
import {
  authenticatedUserResponse,
  authFailure,
  confirmationRequiredResponse,
  createPublicAuthClient,
  parseAuthBody
} from './auth-compat.service.js';

export async function registerAuthCompatibilityRoutes(app: FastifyInstance, config: Config): Promise<void> {
  app.post('/api/auth/register', {
    config: { rateLimit: { max: 3, timeWindow: '15 minutes' } }
  }, async (request, reply) => {
    const body = parseAuthBody(registerBody, request.body);
    const client = createPublicAuthClient(config);
    const { data, error } = await client.auth.signUp({
      email: body.email,
      password: body.password,
      options: {
        data: {
          username: body.username,
          display_name: body.display_name
        }
      }
    });

    if (error) throw authFailure(error);
    if (!data.user) throw new AppError(502, 'AUTH_REQUEST_FAILED', 'Registration did not return a user');
    if (!data.session) return reply.status(202).send(confirmationRequiredResponse(data.user));
    return authenticatedUserResponse(config, data.session, data.user);
  });

  app.post('/api/auth/login', {
    config: { rateLimit: { max: 5, timeWindow: '5 minutes' } }
  }, async (request) => {
    const body = parseAuthBody(loginBody, request.body);
    const client = createPublicAuthClient(config);
    const { data, error } = await client.auth.signInWithPassword(body);

    if (error) throw authFailure(error);
    if (!data.session || !data.user) throw new AppError(502, 'AUTH_REQUEST_FAILED', 'Login did not return a session');
    return authenticatedUserResponse(config, data.session, data.user);
  });

}
