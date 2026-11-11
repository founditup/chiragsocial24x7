import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

describe('database migration contracts', () => {
  it('keeps the shared social notification trigger compatible with every source table', () => {
    const directory = resolve(import.meta.dirname, '../../supabase/migrations');
    const sql = readdirSync(directory)
      .filter((name) => name.endsWith('.sql'))
      .sort()
      .map((name) => readFileSync(resolve(directory, name), 'utf8'))
      .join('\n');
    const definitions = [...sql.matchAll(
      /create or replace function private\.qb_emit_social_notification\(\)[\s\S]*?\$\$;/gi
    )];
    const latest = definitions.at(-1)?.[0] ?? '';

    expect(latest).toContain("tg_table_name = 'qb_friend_requests'");
    expect(latest).toContain("tg_table_name = 'qb_direct_messages'");
    expect(latest).toContain("tg_table_name = 'qb_post_likes'");
    expect(latest).toContain("tg_table_name = 'qb_post_comments'");
    expect(latest).toContain("tg_table_name = 'qb_group_members'");
    expect(latest).toContain("tg_table_name = 'qb_posts'");
    expect(latest).toContain("old.status <> 'pending' or new.status <> 'accepted'");
  });

  it('delivers typed notification targets and idempotent streak celebrations', () => {
    const migration = readFileSync(resolve(
      import.meta.dirname,
      '../../supabase/migrations/20261029020000_notification_events_and_targets.sql',
    ), 'utf8');
    const routes = readFileSync(resolve(import.meta.dirname, '../src/modules/social/social.routes.ts'), 'utf8');

    expect(migration).toContain('add column target_type text');
    expect(migration).toContain('add column target_id uuid');
    expect(migration).toContain('update public.qb_notifications');
    expect(migration).toContain('qb_notify_friend_accept after update of status');
    expect(migration).toContain('qb_notify_group_member after insert');
    expect(migration).toContain('qb_notify_friend_post after insert');
    expect(migration).toContain('qb_notify_streak_badge after insert');
    expect(migration).toContain('qb_notifications_milestone_once_idx');
    expect(migration).toContain("actor_privacy ->> 'show_streak'");
    expect(migration).toContain('on conflict do nothing');
    expect(migration).toContain('profile.id = viewer');
    expect(migration).toContain("new.visibility = 'private'");
    expect(routes).toContain("db.rpc('qb_refresh_streak_milestones')");
    expect(routes).toContain('target_type: item.target_type, target_id: item.target_id');
    expect(migration).toContain('revoke insert, update on public.qb_notifications');
  });

  it('keeps message receipts recipient-owned and supports secure comment moderation', () => {
    const migration = readFileSync(resolve(
      import.meta.dirname,
      '../../supabase/migrations/20261027020000_community_receipts_and_comment_delete.sql',
    ), 'utf8');

    expect(migration).toContain('add column if not exists delivered_at timestamptz');
    expect(migration).toContain('add column if not exists read_at timestamptz');
    expect(migration).toContain('using ((select auth.uid()) = recipient_id)');
    expect(migration).toContain('grant update (delivered_at, read_at)');
    expect(migration).toContain('using ((select auth.uid()) = author_id)');

    const moderation = readFileSync(resolve(
      import.meta.dirname,
      '../../supabase/migrations/20261027030000_allow_post_owner_comment_moderation.sql',
    ), 'utf8');
    expect(moderation).toContain('(select auth.uid()) = author_id');
    expect(moderation).toContain('qb_posts.id = qb_post_comments.post_id');
    expect(moderation).toContain('qb_posts.author_id = (select auth.uid())');
  });

  it('keeps group membership invite-only and admin controlled', () => {
    const migration = readFileSync(resolve(
      import.meta.dirname,
      '../../supabase/migrations/20261028010000_private_group_administration.sql',
    ), 'utf8');

    expect(migration).toContain('drop policy if exists qb_members_join');
    expect(migration).toContain("role in ('owner', 'admin', 'member')");
    expect(migration).toContain("role = 'owner'");
    expect(migration).toContain("role in ('owner', 'admin')");
    expect(migration).toContain('create policy qb_members_manager_delete');
  });

  it('guarantees creator ownership and owner-only group deletion', () => {
    const migration = readFileSync(resolve(
      import.meta.dirname,
      '../../supabase/migrations/20261028020000_fix_group_owner_lifecycle.sql',
    ), 'utf8');

    expect(migration).toContain('qb_groups_add_creator_owner');
    expect(migration).toContain("on conflict (group_id, user_id) do update set role = 'owner'");
    expect(migration).toContain('create policy qb_groups_delete_owner');
    expect(migration).toContain('creator_id = (select auth.uid())');
    expect(migration).toContain('private.qb_owns_group(id, (select auth.uid()))');
  });

  it('keeps group and room identities fixed and closes presence on membership removal', () => {
    const migration = readFileSync(resolve(
      import.meta.dirname,
      '../../supabase/migrations/20261029010000_group_membership_room_lifecycle.sql',
    ), 'utf8');

    expect(migration).toContain('new.group_id is distinct from old.group_id');
    expect(migration).toContain('new.user_id is distinct from old.user_id');
    expect(migration).toContain('new.room_id is distinct from old.room_id');
    expect(migration).toContain('grant update (status, ended_at) on public.qb_group_rooms');
    expect(migration).toContain("status = 'ended' and ended_at is not null");
    expect(migration).toContain('after delete on public.qb_group_members');
    expect(migration).toContain('delete from public.qb_group_room_signals signal');
    expect(migration).toContain('drop policy if exists qb_room_signals_receive');
    expect(migration).toContain('drop policy if exists qb_room_participants_self_update');
    expect(migration).toContain("set status = 'ended', ended_at = now()");
    expect(migration).toContain('set left_at = now()');
  });
});
