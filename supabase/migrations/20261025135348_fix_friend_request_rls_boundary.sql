create or replace function public.qb_send_friend_request(target_user_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  requester_id uuid := auth.uid();
  target_privacy jsonb;
begin
  if requester_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;
  if requester_id = target_user_id then
    return 'self';
  end if;

  select profile.privacy into target_privacy
  from public.qb_profiles as profile
  where profile.id = target_user_id
    and coalesce(profile.privacy ->> 'profile_visibility', 'friends') <> 'private';
  if not found then
    return 'not_found';
  end if;
  if coalesce((target_privacy ->> 'allow_requests')::boolean, true) = false then
    return 'requests_disabled';
  end if;
  if exists (
    select 1 from public.qb_blocks as block
    where (block.blocker_id = requester_id and block.blocked_id = target_user_id)
       or (block.blocker_id = target_user_id and block.blocked_id = requester_id)
  ) then
    return 'blocked';
  end if;
  if exists (
    select 1 from public.qb_friendships as friendship
    where (friendship.user_id = requester_id and friendship.friend_id = target_user_id)
       or (friendship.user_id = target_user_id and friendship.friend_id = requester_id)
  ) then
    return 'friends';
  end if;
  if exists (
    select 1 from public.qb_friend_requests as request
    where request.from_id = requester_id and request.to_id = target_user_id and request.status = 'pending'
  ) then
    return 'pending_sent';
  end if;
  if exists (
    select 1 from public.qb_friend_requests as request
    where request.from_id = target_user_id and request.to_id = requester_id and request.status = 'pending'
  ) then
    return 'pending_received';
  end if;

  insert into public.qb_friend_requests (from_id, to_id)
  values (requester_id, target_user_id);
  return 'pending_sent';
exception
  when unique_violation then return 'pending_sent';
end;
$$;

create or replace function public.qb_friend_request_inbox()
returns table (
  request_id uuid,
  id uuid,
  username text,
  display_name text,
  avatar text,
  country text,
  quit_types text[],
  streak_days integer,
  level integer,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    request.id as request_id,
    profile.id,
    profile.username,
    profile.display_name,
    profile.avatar_path as avatar,
    ''::text as country,
    array[]::text[] as quit_types,
    null::integer as streak_days,
    greatest(1, floor(sqrt(greatest(0, profile.xp)::numeric / 100))::integer + 1) as level,
    request.created_at
  from public.qb_friend_requests as request
  join public.qb_profiles as profile on profile.id = request.from_id
  where auth.uid() is not null
    and request.to_id = auth.uid()
    and request.status = 'pending'
  order by request.created_at desc
  limit 50;
$$;

revoke all on function public.qb_send_friend_request(uuid) from public;
revoke execute on function public.qb_send_friend_request(uuid) from anon;
grant execute on function public.qb_send_friend_request(uuid) to authenticated;

revoke all on function public.qb_friend_request_inbox() from public;
revoke execute on function public.qb_friend_request_inbox() from anon;
grant execute on function public.qb_friend_request_inbox() to authenticated;
