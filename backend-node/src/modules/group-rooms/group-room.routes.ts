import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { createAuthGuard } from '../../auth.js';
import type { Config } from '../../config.js';
import { AppError } from '../../errors.js';
import { databaseError, parseInput, publicProfile, requireGroupMember, userClient, uuidSchema } from '../community/community.js';

const MAX_ROOM_PARTICIPANTS = 12;
const roomParams = z.object({ roomId: uuidSchema });
const groupParams = z.object({ groupId: uuidSchema });
const createRoomSchema = z.object({ title: z.string().trim().min(1).max(80).default('Support circle') });
const signalQuerySchema = z.object({ after: z.coerce.number().int().min(0).default(0) });
const signalSchema = z.object({
  recipient_id: uuidSchema,
  kind: z.enum(['offer', 'answer', 'ice']),
  payload: z.record(z.string(), z.unknown()).refine((value) => JSON.stringify(value).length <= 16_384)
});

async function loadRoom(supabase: ReturnType<typeof userClient>, roomId: string, userId: string) {
  const { data, error } = await supabase.from('qb_group_rooms')
    .select('id,group_id,host_id,title,status,created_at,ended_at')
    .eq('id', roomId).maybeSingle();
  databaseError(error, 'Unable to load audio room');
  if (!data) throw new AppError(404, 'NOT_FOUND', 'Audio room not found');
  await requireGroupMember(supabase, data.group_id, userId, 'Join the group to enter this audio room');
  return data;
}

async function hydrateRoom(supabase: ReturnType<typeof userClient>, room: any) {
  const { data: participants, error } = await supabase.from('qb_group_room_participants')
    .select('user_id,joined_at,muted').eq('room_id', room.id).is('left_at', null)
    .order('joined_at').limit(MAX_ROOM_PARTICIPANTS);
  databaseError(error, 'Unable to load audio room participants');
  const ids = (participants ?? []).map((row) => row.user_id);
  const { data: profiles, error: profileError } = ids.length
    ? await supabase.from('qb_profiles').select('id,username,display_name,avatar_path,country,quit_types,xp').in('id', ids)
    : { data: [], error: null };
  databaseError(profileError, 'Unable to load audio room participants');
  const byId = new Map((profiles ?? []).map((profile) => [profile.id, publicProfile(profile)]));
  return {
    ...room,
    participant_count: ids.length,
    capacity: MAX_ROOM_PARTICIPANTS,
    participants: (participants ?? []).map((participant) => ({ ...byId.get(participant.user_id), joined_at: participant.joined_at, muted: participant.muted }))
  };
}

export async function enterRoom(supabase: ReturnType<typeof userClient>, roomId: string, userId: string) {
  const { data: active, error: activeError } = await supabase.from('qb_group_room_participants')
    .select('user_id').eq('room_id', roomId).eq('user_id', userId).is('left_at', null).maybeSingle();
  databaseError(activeError, 'Unable to enter audio room');
  if (active) return;

  const { count, error: countError } = await supabase.from('qb_group_room_participants')
    .select('*', { count: 'exact', head: true }).eq('room_id', roomId).is('left_at', null);
  databaseError(countError, 'Unable to enter audio room');
  if ((count ?? 0) >= MAX_ROOM_PARTICIPANTS) throw new AppError(409, 'ROOM_FULL', 'This audio room is full');

  const { error } = await supabase.from('qb_group_room_participants')
    .upsert({ room_id: roomId, user_id: userId, left_at: null, muted: false }, { onConflict: 'room_id,user_id' });
  databaseError(error, 'Unable to enter audio room');
}

export async function registerGroupRoomRoutes(app: FastifyInstance, config: Config): Promise<void> {
  const requireAuth = createAuthGuard(config);
  app.register(async (api) => {
    api.addHook('preHandler', requireAuth);

    api.get('/groups/:groupId/room', async (request) => {
      const { groupId } = parseInput(groupParams, request.params);
      const supabase = userClient(config, request);
      await requireGroupMember(supabase, groupId, request.authUser.id, 'Join the group to see its audio room');
      const { data, error } = await supabase.from('qb_group_rooms')
        .select('id,group_id,host_id,title,status,created_at,ended_at')
        .eq('group_id', groupId).eq('status', 'live').maybeSingle();
      databaseError(error, 'Unable to load audio room');
      return data ? hydrateRoom(supabase, data) : null;
    });

    api.post('/groups/:groupId/room', async (request, reply) => {
      const { groupId } = parseInput(groupParams, request.params);
      const body = parseInput(createRoomSchema, request.body ?? {});
      const userId = request.authUser.id;
      const supabase = userClient(config, request);
      await requireGroupMember(supabase, groupId, userId, 'Join the group to start an audio room');
      let { data: room, error } = await supabase.from('qb_group_rooms').insert({ group_id: groupId, host_id: userId, title: body.title })
        .select('id,group_id,host_id,title,status,created_at,ended_at').single();
      if (error?.code === '23505') {
        const current = await supabase.from('qb_group_rooms').select('id,group_id,host_id,title,status,created_at,ended_at')
          .eq('group_id', groupId).eq('status', 'live').maybeSingle();
        databaseError(current.error, 'Unable to load audio room');
        room = current.data;
        error = null;
      }
      databaseError(error, 'Unable to start audio room');
      if (!room) throw new AppError(500, 'DATABASE_ERROR', 'The audio room could not be started');
      await enterRoom(supabase, room.id, userId);
      return reply.code(201).send(await hydrateRoom(supabase, room));
    });

    api.get('/group-rooms/:roomId', async (request) => {
      const { roomId } = parseInput(roomParams, request.params);
      const supabase = userClient(config, request);
      return hydrateRoom(supabase, await loadRoom(supabase, roomId, request.authUser.id));
    });

    api.post('/group-rooms/:roomId/join', async (request) => {
      const { roomId } = parseInput(roomParams, request.params);
      const userId = request.authUser.id;
      const supabase = userClient(config, request);
      const room = await loadRoom(supabase, roomId, userId);
      if (room.status !== 'live') throw new AppError(409, 'ROOM_ENDED', 'This audio room has ended');
      await enterRoom(supabase, roomId, userId);
      return hydrateRoom(supabase, room);
    });

    api.post('/group-rooms/:roomId/leave', async (request) => {
      const { roomId } = parseInput(roomParams, request.params);
      const userId = request.authUser.id;
      const supabase = userClient(config, request);
      await loadRoom(supabase, roomId, userId);
      const { error } = await supabase.from('qb_group_room_participants').update({ left_at: new Date().toISOString() })
        .eq('room_id', roomId).eq('user_id', userId);
      databaseError(error, 'Unable to leave audio room');
      return { ok: true };
    });

    api.post('/group-rooms/:roomId/end', async (request) => {
      const { roomId } = parseInput(roomParams, request.params);
      const userId = request.authUser.id;
      const supabase = userClient(config, request);
      const room = await loadRoom(supabase, roomId, userId);
      if (room.host_id !== userId) throw new AppError(403, 'FORBIDDEN', 'Only the host can end this room');
      const { error } = await supabase.from('qb_group_rooms').update({ status: 'ended', ended_at: new Date().toISOString() })
        .eq('id', roomId).eq('status', 'live');
      databaseError(error, 'Unable to end audio room');
      return { ok: true };
    });

    api.get('/group-rooms/:roomId/signals', async (request) => {
      const { roomId } = parseInput(roomParams, request.params);
      const query = parseInput(signalQuerySchema, request.query);
      const userId = request.authUser.id;
      const supabase = userClient(config, request);
      await loadRoom(supabase, roomId, userId);
      const { data, error } = await supabase.from('qb_group_room_signals')
        .select('id,room_id,sender_id,recipient_id,kind,payload,created_at')
        .eq('room_id', roomId).eq('recipient_id', userId).gt('id', query.after)
        .order('id').limit(300);
      databaseError(error, 'Unable to receive audio room signal');
      return { items: data ?? [] };
    });

    api.post('/group-rooms/:roomId/signals', async (request, reply) => {
      const { roomId } = parseInput(roomParams, request.params);
      const signal = parseInput(signalSchema, request.body);
      const userId = request.authUser.id;
      const supabase = userClient(config, request);
      const room = await loadRoom(supabase, roomId, userId);
      if (room.status !== 'live') throw new AppError(409, 'ROOM_ENDED', 'This audio room has ended');
      const { data: recipient, error: recipientError } = await supabase.from('qb_group_room_participants')
        .select('user_id').eq('room_id', roomId).eq('user_id', signal.recipient_id).is('left_at', null).maybeSingle();
      databaseError(recipientError, 'Unable to verify audio room participant');
      if (!recipient) throw new AppError(409, 'PARTICIPANT_LEFT', 'That participant has left the room');
      const { data, error } = await supabase.from('qb_group_room_signals').insert({
        room_id: roomId, sender_id: userId, recipient_id: signal.recipient_id, kind: signal.kind, payload: signal.payload
      }).select('id,kind,created_at').single();
      databaseError(error, 'Unable to send audio room signal');
      return reply.code(201).send(data);
    });
  }, { prefix: '/api' });
}
