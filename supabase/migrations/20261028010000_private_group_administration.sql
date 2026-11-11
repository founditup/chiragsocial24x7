-- Make support groups invite-only and give owners/admins explicit membership controls.

alter table public.qb_group_members
  drop constraint if exists qb_group_members_role_check;
alter table public.qb_group_members
  add constraint qb_group_members_role_check
  check (role in ('owner', 'admin', 'member'));

create or replace function private.qb_can_manage_group(p_group_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.qb_group_members membership
    where membership.group_id = p_group_id
      and membership.user_id = p_user_id
      and membership.role in ('owner', 'admin')
  );
$$;

create or replace function private.qb_owns_group(p_group_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.qb_group_members membership
    where membership.group_id = p_group_id
      and membership.user_id = p_user_id
      and membership.role = 'owner'
  );
$$;

revoke all on function private.qb_can_manage_group(uuid, uuid) from public, anon;
revoke all on function private.qb_owns_group(uuid, uuid) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.qb_can_manage_group(uuid, uuid) to authenticated;
grant execute on function private.qb_owns_group(uuid, uuid) to authenticated;

drop policy if exists qb_members_join on public.qb_group_members;
drop policy if exists qb_members_invite_friend on public.qb_group_members;
drop policy if exists qb_members_leave on public.qb_group_members;
drop policy if exists qb_members_manager_insert on public.qb_group_members;
drop policy if exists qb_members_manager_update on public.qb_group_members;
drop policy if exists qb_members_manager_delete on public.qb_group_members;

create policy qb_members_manager_insert
on public.qb_group_members
for insert
to authenticated
with check (
  (
    role = 'owner'
    and user_id = (select auth.uid())
    and exists (
      select 1 from public.qb_groups group_record
      where group_record.id = group_id
        and group_record.creator_id = (select auth.uid())
    )
  )
  or (
    role = 'member'
    and private.qb_can_manage_group(group_id, (select auth.uid()))
    and public.qb_are_friends((select auth.uid()), user_id)
  )
);

create policy qb_members_manager_update
on public.qb_group_members
for update
to authenticated
using (
  role <> 'owner'
  and private.qb_owns_group(group_id, (select auth.uid()))
)
with check (
  role in ('admin', 'member')
  and private.qb_owns_group(group_id, (select auth.uid()))
);

create policy qb_members_manager_delete
on public.qb_group_members
for delete
to authenticated
using (
  (
    user_id = (select auth.uid())
    and role <> 'owner'
  )
  or (
    role = 'member'
    and private.qb_can_manage_group(group_id, (select auth.uid()))
  )
  or (
    role = 'admin'
    and private.qb_owns_group(group_id, (select auth.uid()))
  )
);

grant select, insert, update, delete on public.qb_group_members to authenticated;
