-- Social mutations that must remain possible through user-scoped JWT clients.
drop policy if exists qb_requests_access on public.qb_friend_requests;
create policy qb_requests_select on public.qb_friend_requests
  for select to authenticated
  using ((select auth.uid()) in (from_id, to_id));
create policy qb_requests_insert on public.qb_friend_requests
  for insert to authenticated
  with check ((select auth.uid()) = from_id);
create policy qb_requests_update_recipient on public.qb_friend_requests
  for update to authenticated
  using ((select auth.uid()) = to_id)
  with check ((select auth.uid()) = to_id);
create policy qb_requests_delete_participant on public.qb_friend_requests
  for delete to authenticated
  using ((select auth.uid()) in (from_id, to_id));

create policy qb_friendship_accept_insert on public.qb_friendships
  for insert to authenticated
  with check (
    (select auth.uid()) in (user_id, friend_id)
    and exists (
      select 1
      from public.qb_friend_requests request
      where request.status = 'accepted'
        and (
          (request.from_id = qb_friendships.user_id and request.to_id = qb_friendships.friend_id)
          or (request.from_id = qb_friendships.friend_id and request.to_id = qb_friendships.user_id)
        )
    )
  );

create policy qb_members_leave on public.qb_group_members
  for delete to authenticated
  using ((select auth.uid()) = user_id and role = 'member');

-- Notifications are derived from trusted table mutations instead of accepting
-- arbitrary target user IDs from the API.
create or replace function private.qb_emit_social_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_user uuid;
  actor_user uuid;
  notification_type text;
  notification_body text;
  notification_reference uuid;
  actor_name text;
begin
  if tg_table_name = 'qb_friend_requests' then
    target_user := new.to_id;
    actor_user := new.from_id;
    notification_type := 'friend_request';
    notification_reference := new.id;
  elsif tg_table_name = 'qb_direct_messages' then
    target_user := new.recipient_id;
    actor_user := new.sender_id;
    notification_type := 'message';
    notification_reference := new.id;
  elsif tg_table_name = 'qb_post_likes' then
    select post.author_id into target_user
      from public.qb_posts post where post.id = new.post_id;
    actor_user := new.user_id;
    notification_type := 'like';
    notification_reference := new.post_id;
  elsif tg_table_name = 'qb_post_comments' then
    select post.author_id into target_user
      from public.qb_posts post where post.id = new.post_id;
    actor_user := new.author_id;
    notification_type := 'comment';
    notification_reference := new.post_id;
  else
    return new;
  end if;

  if target_user is null or actor_user is null or target_user = actor_user then
    return new;
  end if;

  select profile.display_name into actor_name
    from public.qb_profiles profile where profile.id = actor_user;
  notification_body := case notification_type
    when 'friend_request' then coalesce(actor_name, 'Someone') || ' sent you a friend request'
    when 'message' then 'New message from ' || coalesce(actor_name, 'a friend')
    when 'like' then coalesce(actor_name, 'Someone') || ' liked your post'
    when 'comment' then coalesce(actor_name, 'Someone') || ' commented on your post'
  end;

  insert into public.qb_notifications
    (user_id, actor_id, type, body, reference_id)
  values
    (target_user, actor_user, notification_type, notification_body, notification_reference);
  return new;
end;
$$;

revoke execute on function private.qb_emit_social_notification() from public, anon, authenticated;

drop trigger if exists qb_notify_friend_request on public.qb_friend_requests;
create trigger qb_notify_friend_request after insert on public.qb_friend_requests
  for each row execute function private.qb_emit_social_notification();
drop trigger if exists qb_notify_direct_message on public.qb_direct_messages;
create trigger qb_notify_direct_message after insert on public.qb_direct_messages
  for each row execute function private.qb_emit_social_notification();
drop trigger if exists qb_notify_post_like on public.qb_post_likes;
create trigger qb_notify_post_like after insert on public.qb_post_likes
  for each row execute function private.qb_emit_social_notification();
drop trigger if exists qb_notify_post_comment on public.qb_post_comments;
create trigger qb_notify_post_comment after insert on public.qb_post_comments
  for each row execute function private.qb_emit_social_notification();
