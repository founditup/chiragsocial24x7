import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';

import { enterRoom } from '../src/modules/group-rooms/group-room.routes.js';

const roomId = '00000000-0000-4000-8000-000000000001';
const userId = '00000000-0000-4000-8000-000000000002';

function roomClient(active: boolean, count: number) {
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const query = {
    select: vi.fn(), eq: vi.fn(), is: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue({ data: active ? { user_id: userId } : null, error: null }),
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(resolve({ count, error: null }))
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.is.mockReturnValue(query);
  const client = { from: vi.fn().mockReturnValue({ ...query, upsert }) } as unknown as SupabaseClient;
  return { client, upsert };
}

describe('audio room entry', () => {
  it('allows an active participant to rejoin even when the room is full', async () => {
    const { client, upsert } = roomClient(true, 12);
    await expect(enterRoom(client, roomId, userId)).resolves.toBeUndefined();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('does not add a new participant to a full room', async () => {
    const { client, upsert } = roomClient(false, 12);
    await expect(enterRoom(client, roomId, userId)).rejects.toMatchObject({ statusCode: 409, code: 'ROOM_FULL' });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('adds a participant when capacity remains', async () => {
    const { client, upsert } = roomClient(false, 11);
    await enterRoom(client, roomId, userId);
    expect(upsert).toHaveBeenCalledWith({ room_id: roomId, user_id: userId, left_at: null, muted: false }, { onConflict: 'room_id,user_id' });
  });
});
