import Fastify from 'fastify';
import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadConfig } from '../src/config.js';
import { errorHandler } from '../src/errors.js';

const groupId = '00000000-0000-4000-8000-000000000001';
const ownerId = '00000000-0000-4000-8000-000000000002';
const adminId = '00000000-0000-4000-8000-000000000003';
const memberId = '00000000-0000-4000-8000-000000000004';

const state = vi.hoisted(() => ({ client: null as SupabaseClient | null }));

vi.mock('../src/auth.js', () => ({
  createAuthGuard: () => async (request: { headers: Record<string, string | undefined>; authUser: unknown }) => {
    request.authUser = { id: request.headers['x-test-user'] };
  }
}));

vi.mock('../src/modules/community/community.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/modules/community/community.js')>(),
  userClient: () => state.client
}));

import { registerCommunityRoutes } from '../src/modules/community/community.routes.js';

type Role = 'owner' | 'admin' | 'member';

function createGroupClient(roles: Map<string, Role>) {
  const mutations: Array<{ table: string; operation: string; values?: unknown; filters: Record<string, unknown> }> = [];
  const rpc = vi.fn(async (name: string, args: unknown) => {
    mutations.push({ table: name, operation: 'rpc', values: args, filters: {} });
    return { data: 'transferred', error: null };
  });
  const from = vi.fn((table: string) => {
    const filters: Record<string, unknown> = {};
    let operation = 'select';
    let values: unknown;
    const query = {
      select: () => query,
      eq: (column: string, value: unknown) => { filters[column] = value; return query; },
      maybeSingle: async () => {
        if (table === 'qb_groups') return { data: filters.id === groupId ? { id: groupId, creator_id: ownerId } : null, error: null };
        if (table === 'qb_group_members') {
          const role = roles.get(String(filters.user_id));
          return { data: filters.group_id === groupId && role ? { role } : null, error: null };
        }
        return { data: null, error: null };
      },
      update: (next: unknown) => { operation = 'update'; values = next; return query; },
      delete: () => { operation = 'delete'; return query; },
      then: (resolve: (result: { error: null }) => unknown) => {
        mutations.push({ table, operation, values, filters: { ...filters } });
        return Promise.resolve({ error: null }).then(resolve);
      }
    };
    return query;
  });
  return { client: { from, rpc } as unknown as SupabaseClient, mutations };
}

const config = loadConfig({
  NODE_ENV: 'test', LOG_LEVEL: 'silent', ALLOWED_ORIGINS: 'http://localhost:8081',
  SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
});

async function request(method: 'PATCH' | 'DELETE' | 'POST', path: string, actor: string, roles: Map<string, Role>, payload?: object) {
  const { client, mutations } = createGroupClient(roles);
  state.client = client;
  const app = Fastify({ logger: false });
  app.setErrorHandler(errorHandler);
  try {
    await registerCommunityRoutes(app, config);
    const response = await app.inject({ method, url: `/api/groups/${groupId}${path}`, headers: { 'x-test-user': actor }, payload });
    return { response, mutations };
  } finally {
    await app.close();
  }
}

beforeEach(() => { state.client = null; });

describe('group administration endpoints', () => {
  it('lets the owner promote and demote a member', async () => {
    for (const role of ['admin', 'member'] as const) {
      const { response, mutations } = await request('PATCH', `/members/${memberId}`, ownerId,
        new Map([[ownerId, 'owner'], [memberId, 'member']]), { role });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ ok: true, role });
      expect(mutations).toEqual([{ table: 'qb_group_members', operation: 'update', values: { role },
        filters: { group_id: groupId, user_id: memberId } }]);
    }
  });

  it('does not let an admin change roles or an owner role be changed', async () => {
    const admin = await request('PATCH', `/members/${memberId}`, adminId,
      new Map([[adminId, 'admin'], [memberId, 'member']]), { role: 'admin' });
    expect(admin.response.statusCode).toBe(403);
    expect(admin.mutations).toEqual([]);

    const owner = await request('PATCH', `/members/${ownerId}`, ownerId,
      new Map([[ownerId, 'owner']]), { role: 'member' });
    expect(owner.response.statusCode).toBe(409);
    expect(owner.mutations).toEqual([]);
  });

  it('lets an admin remove a member, but not another admin or the owner', async () => {
    const removed = await request('DELETE', `/members/${memberId}`, adminId,
      new Map([[adminId, 'admin'], [memberId, 'member']]));
    expect(removed.response.statusCode).toBe(200);
    expect(removed.mutations).toEqual([{ table: 'qb_group_members', operation: 'delete',
      values: undefined, filters: { group_id: groupId, user_id: memberId } }]);

    for (const [targetId, role, status] of [[ownerId, 'owner', 409], [memberId, 'admin', 403]] as const) {
      const result = await request('DELETE', `/members/${targetId}`, adminId,
        new Map([[adminId, 'admin'], [targetId, role]]));
      expect(result.response.statusCode).toBe(status);
      expect(result.mutations).toEqual([]);
    }
  });

  it('allows only the creator-owner to delete the group', async () => {
    const owner = await request('DELETE', '', ownerId, new Map([[ownerId, 'owner']]));
    expect(owner.response.statusCode).toBe(200);
    expect(owner.mutations).toEqual([{ table: 'qb_groups', operation: 'delete', values: undefined,
      filters: { id: groupId, creator_id: ownerId } }]);

    const admin = await request('DELETE', '', adminId, new Map([[adminId, 'admin']]));
    expect(admin.response.statusCode).toBe(403);
    expect(admin.mutations).toEqual([]);
  });

  it('hands ownership to another member when the owner leaves', async () => {
    const result = await request('POST', '/leave', ownerId, new Map([[ownerId, 'owner'], [adminId, 'admin']]));
    expect(result.response.statusCode).toBe(200);
    expect(result.response.json()).toEqual({ ok: true, ownership: 'transferred' });
    expect(result.mutations).toEqual([{ table: 'qb_leave_owned_group', operation: 'rpc',
      values: { p_group_id: groupId }, filters: {} }]);
  });
});
