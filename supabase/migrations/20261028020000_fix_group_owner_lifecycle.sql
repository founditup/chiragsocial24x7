-- Keep private groups usable by guaranteeing that every creator is also the owner.
-- Group deletion remains restricted to the creator and cascades through dependent rows.

create unique index if not exists qb_group_members_one_owner_idx
  on public.qb_group_members (group_id)
  where role = 'owner';

create or replace function private.qb_add_group_creator_as_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.qb_group_members (group_id, user_id, role)
  values (new.id, new.creator_id, 'owner')
  on conflict (group_id, user_id) do update set role = 'owner';
  return new;
end;
$$;

revoke all on function private.qb_add_group_creator_as_owner() from public, anon, authenticated;

drop trigger if exists qb_groups_add_creator_owner on public.qb_groups;
create trigger qb_groups_add_creator_owner
after insert on public.qb_groups
for each row execute function private.qb_add_group_creator_as_owner();

insert into public.qb_group_members (group_id, user_id, role)
select groups.id, groups.creator_id, 'owner'
from public.qb_groups groups
on conflict (group_id, user_id) do update set role = 'owner';

drop policy if exists qb_groups_delete_owner on public.qb_groups;
create policy qb_groups_delete_owner
on public.qb_groups
for delete
to authenticated
using (
  creator_id = (select auth.uid())
  and private.qb_owns_group(id, (select auth.uid()))
);

grant delete on public.qb_groups to authenticated;

