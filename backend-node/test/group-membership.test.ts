import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';

import { AppError } from '../src/errors.js';
import { joinPrivateGroup } from '../src/modules/community/community.routes.js';

const groupId = '00000000-0000-4000-8000-000000000001';
const ownerId = '00000000-0000-4000-8000-000000000002';
const memberId = '00000000-0000-4000-8000-000000000003';

function groupClient(role: string | null) {
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const groupQuery = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockResolvedValue({ data: { id: groupId, creator_id: ownerId }, error: null }) };
  groupQuery.select.mockReturnValue(groupQuery);
  groupQuery.eq.mockReturnValue(groupQuery);
  const memberQuery = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockResolvedValue({ data: role ? { role } : null, error: null }) };
  memberQuery.select.mockReturnValue(memberQuery);
  memberQuery.eq.mockReturnValue(memberQuery);
  const from = vi.fn((table: string) => table === 'qb_groups' ? groupQuery : { ...memberQuery, upsert });
  return { client: { from } as unknown as SupabaseClient, from, upsert };
}

describe('private group join', () => {
  it('repairs creator ownership and returns the owner role', async () => {
    const { client, upsert } = groupClient(null);
    await expect(joinPrivateGroup(client, groupId, ownerId)).resolves.toEqual({ ok: true, membership_role: 'owner' });
    expect(upsert).toHaveBeenCalledWith({ group_id: groupId, user_id: ownerId, role: 'owner' }, { onConflict: 'group_id,user_id', ignoreDuplicates: true });
  });

  it('accepts an existing invitation without adding another membership', async () => {
    const { client, upsert } = groupClient('admin');
    await expect(joinPrivateGroup(client, groupId, memberId)).resolves.toEqual({ ok: true, membership_role: 'admin' });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('rejects an uninvited user', async () => {
    const { client } = groupClient(null);
    await expect(joinPrivateGroup(client, groupId, memberId)).rejects.toMatchObject<AppError>({ statusCode: 403, code: 'INVITE_ONLY' });
  });
});
