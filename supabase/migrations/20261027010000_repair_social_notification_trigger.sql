-- Restore the shared notification trigger after the friend-request repair
-- accidentally replaced it with a function that only handled friend requests.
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

revoke all on function private.qb_emit_social_notification() from public, anon, authenticated;
