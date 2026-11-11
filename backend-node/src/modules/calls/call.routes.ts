import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { createAuthGuard } from '../../auth.js';
import type { Config } from '../../config.js';
import { AppError } from '../../errors.js';
import {
  databaseError,
  parseInput,
  publicProfile,
  requireFriendship,
  requireUnblocked,
  userClient,
  uuidSchema
} from '../community/community.js';

const createCallSchema = z.object({ callee_id: uuidSchema, mode: z.enum(['audio', 'video']) });
const callActionSchema = z.object({ action: z.enum(['accept', 'decline', 'end']) });
const signalSchema = z.object({
  kind: z.enum(['offer', 'answer', 'ice']),
  payload: z.record(z.string(), z.unknown()).refine((value) => JSON.stringify(value).length <= 16_384)
});
const signalQuerySchema = z.object({ after: z.coerce.number().int().min(0).default(0) });

type CallRow = {
  id: string;
  caller_id: string;
  callee_id: string;
  mode: 'audio' | 'video';
  status: 'ringing' | 'accepted' | 'declined' | 'ended' | 'missed';
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
};

async function loadCall(supabase: ReturnType<typeof userClient>, callId: string, userId: string): Promise<CallRow> {
  const { data, error } = await supabase.from('qb_calls')
    .select('id,caller_id,callee_id,mode,status,created_at,answered_at,ended_at')
    .eq('id', callId)
    .maybeSingle();
  databaseError(error, 'Unable to load call');
  if (!data) throw new AppError(404, 'NOT_FOUND', 'Call not found');
  const call = data as CallRow;
  if (call.caller_id !== userId && call.callee_id !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'You are not a participant in this call');
  }
  return call;
}

async function hydrateCall(supabase: ReturnType<typeof userClient>, call: CallRow, userId: string) {
  const otherId = call.caller_id === userId ? call.callee_id : call.caller_id;
  const { data: profile, error } = await supabase.from('qb_profiles')
    .select('id,username,display_name,avatar_path,country,quit_types,xp')
    .eq('id', otherId)
    .maybeSingle();
  databaseError(error, 'Unable to load call participant');
  return { ...call, is_caller: call.caller_id === userId, participant: profile ? publicProfile(profile) : null };
}

export async function registerCallRoutes(app: FastifyInstance, config: Config): Promise<void> {
  const requireAuth = createAuthGuard(config);

  app.register(async (api) => {
    api.addHook('preHandler', requireAuth);

    api.post('/calls', async (request, reply) => {
      const body = parseInput(createCallSchema, request.body);
      const userId = request.authUser.id;
      if (body.callee_id === userId) throw new AppError(400, 'INVALID_CALL', 'You cannot call yourself');
      const supabase = userClient(config, request);
      await Promise.all([
        requireFriendship(supabase, userId, body.callee_id),
        requireUnblocked(supabase, userId, body.callee_id)
      ]);

      const { data, error } = await supabase.from('qb_calls').insert({
        caller_id: userId,
        callee_id: body.callee_id,
        mode: body.mode,
        status: 'ringing'
      }).select('id,caller_id,callee_id,mode,status,created_at,answered_at,ended_at').single();
      databaseError(error, 'Unable to start call');
      if (!data) throw new AppError(500, 'DATABASE_ERROR', 'The call could not be started');
      return reply.code(201).send(await hydrateCall(supabase, data as CallRow, userId));
    });

    api.get('/calls/incoming', async (request) => {
      const userId = request.authUser.id;
      const supabase = userClient(config, request);
      const cutoff = new Date(Date.now() - 90_000).toISOString();
      const { data, error } = await supabase.from('qb_calls')
        .select('id,caller_id,callee_id,mode,status,created_at,answered_at,ended_at')
        .eq('callee_id', userId).eq('status', 'ringing').gte('created_at', cutoff)
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      databaseError(error, 'Unable to check incoming calls');
      return data ? hydrateCall(supabase, data as CallRow, userId) : null;
    });

    api.get('/calls/:callId', async (request) => {
      const { callId } = parseInput(z.object({ callId: uuidSchema }), request.params);
      const userId = request.authUser.id;
      const supabase = userClient(config, request);
      return hydrateCall(supabase, await loadCall(supabase, callId, userId), userId);
    });

    api.patch('/calls/:callId', async (request) => {
      const { callId } = parseInput(z.object({ callId: uuidSchema }), request.params);
      const { action } = parseInput(callActionSchema, request.body);
      const userId = request.authUser.id;
      const supabase = userClient(config, request);
      const call = await loadCall(supabase, callId, userId);
      if (action === 'accept' && (call.callee_id !== userId || call.status !== 'ringing')) {
        throw new AppError(409, 'INVALID_CALL_STATE', 'This call can no longer be accepted');
      }
      if (action === 'decline' && (call.callee_id !== userId || call.status !== 'ringing')) {
        throw new AppError(409, 'INVALID_CALL_STATE', 'This call can no longer be declined');
      }
      if (action === 'end' && !['ringing', 'accepted'].includes(call.status)) {
        throw new AppError(409, 'INVALID_CALL_STATE', 'This call has already ended');
      }
      const { data, error } = await supabase.rpc('qb_transition_call', { p_call_id: callId, p_action: action });
      databaseError(error, 'Unable to update call');
      if (!data) throw new AppError(409, 'INVALID_CALL_STATE', 'The call changed on another device');
      return hydrateCall(supabase, data as CallRow, userId);
    });

    api.get('/calls/:callId/signals', async (request) => {
      const { callId } = parseInput(z.object({ callId: uuidSchema }), request.params);
      const query = parseInput(signalQuerySchema, request.query);
      const userId = request.authUser.id;
      const supabase = userClient(config, request);
      await loadCall(supabase, callId, userId);
      const { data, error } = await supabase.from('qb_call_signals')
        .select('id,call_id,sender_id,recipient_id,kind,payload,created_at')
        .eq('call_id', callId).eq('recipient_id', userId).gt('id', query.after)
        .order('id', { ascending: true }).limit(200);
      databaseError(error, 'Unable to receive call signal');
      return { items: data ?? [] };
    });

    api.post('/calls/:callId/signals', async (request, reply) => {
      const { callId } = parseInput(z.object({ callId: uuidSchema }), request.params);
      const signal = parseInput(signalSchema, request.body);
      const userId = request.authUser.id;
      const supabase = userClient(config, request);
      const call = await loadCall(supabase, callId, userId);
      if (!['ringing', 'accepted'].includes(call.status)) throw new AppError(409, 'INVALID_CALL_STATE', 'This call has ended');
      const recipientId = call.caller_id === userId ? call.callee_id : call.caller_id;
      const { data, error } = await supabase.from('qb_call_signals').insert({
        call_id: callId,
        sender_id: userId,
        recipient_id: recipientId,
        kind: signal.kind,
        payload: signal.payload
      }).select('id,kind,created_at').single();
      databaseError(error, 'Unable to send call signal');
      return reply.code(201).send(data);
    });
  }, { prefix: '/api' });
}
