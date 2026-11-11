-- Make friend requests, acceptance, inbox delivery, and notifications reliable
-- for user-scoped clients. All objects are idempotent for existing deployments.
create index if not exists qb_friend_requests_to_status_idx
  on public.qb_friend_requests(to_id, status, created_at desc);
create index if not exists qb_friendships_friend_idx
  on public.qb_friendships(friend_id);

drop policy if exists qb_requests_access on public.qb_friend_requests;
drop policy if exists qb_requests_select on public.qb_friend_requests;
drop policy if exists qb_requests_insert on public.qb_friend_requests;
drop policy if exists qb_requests_update_recipient on public.qb_friend_requests;
drop policy if exists qb_requests_delete_participant on public.qb_friend_requests;
create policy qb_requests_select on public.qb_friend_requests
  for select to authenticated using ((select auth.uid()) in (from_id, to_id));
create policy qb_requests_insert on public.qb_friend_requests
  for insert to authenticated with check ((select auth.uid()) = from_id);
create policy qb_requests_update_recipient on public.qb_friend_requests
  for update to authenticated
  using ((select auth.uid()) = to_id) with check ((select auth.uid()) = to_id);
create policy qb_requests_delete_participant on public.qb_friend_requests
  for delete to authenticated using ((select auth.uid()) in (from_id, to_id));

drop policy if exists qb_friendship_accept_insert on public.qb_friendships;
create policy qb_friendship_accept_insert on public.qb_friendships
  for insert to authenticated
  with check (
    (select auth.uid()) in (user_id, friend_id)
    and exists (
      select 1 from public.qb_friend_requests request
      where request.status = 'accepted'
        and ((request.from_id = qb_friendships.user_id and request.to_id = qb_friendships.friend_id)
          or (request.from_id = qb_friendships.friend_id and request.to_id = qb_friendships.user_id))
    )
  );

create or replace function public.qb_send_friend_request(target_user_id uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  requester_id uuid := auth.uid();
  target_privacy jsonb;
begin
  if requester_id is null then raise insufficient_privilege using message = 'Authentication required'; end if;
  if requester_id = target_user_id then return 'self'; end if;
  select profile.privacy into target_privacy from public.qb_profiles profile
    where profile.id = target_user_id
      and coalesce(profile.privacy ->> 'profile_visibility', 'friends') <> 'private';
  if not found then return 'not_found'; end if;
  if coalesce((target_privacy ->> 'allow_requests')::boolean, true) = false then return 'requests_disabled'; end if;
  if exists (select 1 from public.qb_blocks block where
    (block.blocker_id = requester_id and block.blocked_id = target_user_id)
    or (block.blocker_id = target_user_id and block.blocked_id = requester_id)) then return 'blocked'; end if;
  if exists (select 1 from public.qb_friendships friendship where
    (friendship.user_id = requester_id and friendship.friend_id = target_user_id)
    or (friendship.user_id = target_user_id and friendship.friend_id = requester_id)) then return 'friends'; end if;
  if exists (select 1 from public.qb_friend_requests request where
    request.from_id = requester_id and request.to_id = target_user_id and request.status = 'pending') then return 'pending_sent'; end if;
  if exists (select 1 from public.qb_friend_requests request where
    request.from_id = target_user_id and request.to_id = requester_id and request.status = 'pending') then return 'pending_received'; end if;
  insert into public.qb_friend_requests (from_id, to_id) values (requester_id, target_user_id);
  return 'pending_sent';
exception when unique_violation then return 'pending_sent';
end;
$$;

create or replace function public.qb_friend_request_inbox()
returns table (request_id uuid, id uuid, username text, display_name text, avatar text,
  country text, quit_types text[], streak_days integer, level integer, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select request.id, profile.id, profile.username, profile.display_name, profile.avatar_path,
    ''::text, array[]::text[], null::integer,
    greatest(1, floor(sqrt(greatest(0, profile.xp)::numeric / 100))::integer + 1), request.created_at
  from public.qb_friend_requests request
  join public.qb_profiles profile on profile.id = request.from_id
  where auth.uid() is not null and request.to_id = auth.uid() and request.status = 'pending'
  order by request.created_at desc limit 50;
$$;

revoke all on function public.qb_send_friend_request(uuid) from public;
revoke execute on function public.qb_send_friend_request(uuid) from anon;
grant execute on function public.qb_send_friend_request(uuid) to authenticated;
revoke all on function public.qb_friend_request_inbox() from public;
revoke execute on function public.qb_friend_request_inbox() from anon;
grant execute on function public.qb_friend_request_inbox() to authenticated;

create or replace function private.qb_emit_social_notification()
returns trigger language plpgsql security definer set search_path = '' as $$
declare actor_name text;
begin
  if new.from_id = new.to_id then return new; end if;
  select profile.display_name into actor_name from public.qb_profiles profile where profile.id = new.from_id;
  insert into public.qb_notifications(user_id, actor_id, type, body, reference_id)
  values (new.to_id, new.from_id, 'friend_request', coalesce(actor_name, 'Someone') || ' sent you a friend request', new.id);
  return new;
end;
$$;
revoke execute on function private.qb_emit_social_notification() from public, anon, authenticated;
drop trigger if exists qb_notify_friend_request on public.qb_friend_requests;
create trigger qb_notify_friend_request after insert on public.qb_friend_requests
  for each row execute function private.qb_emit_social_notification();

do $$
declare table_name text;
begin
  foreach table_name in array array['qb_friend_requests', 'qb_friendships', 'qb_notifications'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = table_name) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end;
$$;
