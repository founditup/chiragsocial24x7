-- An owner may leave an established group without orphaning it. The next admin,
-- or the longest-serving member, becomes owner in the same transaction.
create function public.qb_leave_owned_group(p_group_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  successor uuid;
begin
  if caller is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  perform 1 from public.qb_groups
  where id = p_group_id and creator_id = caller
  for update;
  if not found then
    raise exception 'Only the group owner can leave this way' using errcode = '42501';
  end if;

  select user_id into successor
  from public.qb_group_members
  where group_id = p_group_id and user_id <> caller
  order by case role when 'admin' then 0 else 1 end, joined_at, user_id
  limit 1
  for update;

  if successor is null then
    delete from public.qb_groups where id = p_group_id and creator_id = caller;
    return 'deleted';
  end if;

  update public.qb_groups set creator_id = successor where id = p_group_id;
  delete from public.qb_group_members where group_id = p_group_id and user_id = caller;
  update public.qb_group_members set role = 'owner'
    where group_id = p_group_id and user_id = successor;
  return 'transferred';
end;
$$;

revoke all on function public.qb_leave_owned_group(uuid) from public, anon;
grant execute on function public.qb_leave_owned_group(uuid) to authenticated;
