-- Keep navigation targets explicit while retaining reference_id for older clients.
alter table public.qb_notifications
  add column target_type text,
  add column target_id uuid,
  add column milestone_key text;

alter table public.qb_notifications
  add constraint qb_notifications_target_pair_check
  check ((target_type is null) = (target_id is null));

update public.qb_notifications
set target_type = case type
    when 'friend_request' then 'friend_request'
    when 'friend_accept' then 'friend_request'
    when 'message' then 'message'
    when 'like' then 'post'
    when 'reaction' then 'post'
    when 'comment' then 'post'
  end,
  target_id = reference_id
where reference_id is not null
  and type in ('friend_request', 'friend_accept', 'message', 'like', 'reaction', 'comment');

create index qb_notifications_inbox_idx
  on public.qb_notifications(user_id, created_at desc);
create unique index qb_notifications_milestone_once_idx
  on public.qb_notifications(user_id, actor_id, milestone_key)
  where type = 'milestone' and milestone_key is not null;

-- Clients may read, dismiss, or clear their own inbox, but only trusted events create rows.
revoke insert, update on public.qb_notifications from public, anon, authenticated;
grant update (read_at) on public.qb_notifications to authenticated;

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
  notification_target_type text;
  actor_name text;
  group_name text;
begin
  if tg_table_name = 'qb_friend_requests' then
    if tg_op = 'UPDATE' then
      if old.status <> 'pending' or new.status <> 'accepted' then return new; end if;
      target_user := new.from_id;
      actor_user := new.to_id;
      notification_type := 'friend_accept';
    else
      target_user := new.to_id;
      actor_user := new.from_id;
      notification_type := 'friend_request';
    end if;
    notification_reference := new.id;
    notification_target_type := 'friend_request';
  elsif tg_table_name = 'qb_direct_messages' then
    target_user := new.recipient_id;
    actor_user := new.sender_id;
    notification_type := 'message';
    notification_reference := new.id;
    notification_target_type := 'message';
  elsif tg_table_name = 'qb_post_likes' then
    select post.author_id into target_user from public.qb_posts post where post.id = new.post_id;
    actor_user := new.user_id;
    notification_type := 'reaction';
    notification_reference := new.post_id;
    notification_target_type := 'post';
  elsif tg_table_name = 'qb_post_comments' then
    select post.author_id into target_user from public.qb_posts post where post.id = new.post_id;
    actor_user := new.author_id;
    notification_type := 'comment';
    notification_reference := new.post_id;
    notification_target_type := 'post';
  elsif tg_table_name = 'qb_group_members' then
    if new.role = 'owner' then return new; end if;
    actor_user := coalesce(auth.uid(), (select creator_id from public.qb_groups where id = new.group_id));
    target_user := new.user_id;
    notification_type := 'group';
    notification_reference := new.group_id;
    notification_target_type := 'group';
    select name into group_name from public.qb_groups where id = new.group_id;
  elsif tg_table_name = 'qb_posts' then
    if new.visibility = 'private' then return new; end if;
    actor_user := new.author_id;
    select display_name into actor_name from public.qb_profiles where id = actor_user;
    insert into public.qb_notifications
      (user_id, actor_id, type, body, reference_id, target_type, target_id)
    select case when friendship.user_id = actor_user then friendship.friend_id else friendship.user_id end,
      actor_user, 'post', coalesce(actor_name, 'A friend') || ' shared a post',
      new.id, 'post', new.id
    from public.qb_friendships friendship
    where actor_user in (friendship.user_id, friendship.friend_id)
      and not exists (
        select 1 from public.qb_blocks block
        where (block.blocker_id = actor_user and block.blocked_id = case when friendship.user_id = actor_user then friendship.friend_id else friendship.user_id end)
           or (block.blocked_id = actor_user and block.blocker_id = case when friendship.user_id = actor_user then friendship.friend_id else friendship.user_id end)
      );
    return new;
  else
    return new;
  end if;

  if target_user is null or actor_user is null or target_user = actor_user then return new; end if;
  if exists (
    select 1 from public.qb_blocks block
    where (block.blocker_id = actor_user and block.blocked_id = target_user)
       or (block.blocked_id = actor_user and block.blocker_id = target_user)
  ) then return new; end if;

  select profile.display_name into actor_name from public.qb_profiles profile where profile.id = actor_user;
  notification_body := case notification_type
    when 'friend_request' then coalesce(actor_name, 'Someone') || ' sent you a friend request'
    when 'friend_accept' then coalesce(actor_name, 'Someone') || ' accepted your friend request'
    when 'message' then 'New message from ' || coalesce(actor_name, 'a friend')
    when 'reaction' then coalesce(actor_name, 'Someone') || ' liked your post'
    when 'comment' then coalesce(actor_name, 'Someone') || ' commented on your post'
    when 'group' then coalesce(actor_name, 'Someone') || ' added you to ' || coalesce(group_name, 'a group')
  end;

  insert into public.qb_notifications
    (user_id, actor_id, type, body, reference_id, target_type, target_id)
  values
    (target_user, actor_user, notification_type, left(notification_body, 500),
     notification_reference, notification_target_type, notification_reference);
  return new;
end;
$$;

revoke all on function private.qb_emit_social_notification() from public, anon, authenticated;

create trigger qb_notify_friend_accept after update of status on public.qb_friend_requests
  for each row execute function private.qb_emit_social_notification();
create trigger qb_notify_group_member after insert on public.qb_group_members
  for each row execute function private.qb_emit_social_notification();
create trigger qb_notify_friend_post after insert on public.qb_posts
  for each row execute function private.qb_emit_social_notification();

create function private.qb_emit_milestone_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  badge_title text;
  actor_name text;
  actor_privacy jsonb;
begin
  select badge.title into badge_title from public.qb_badge_definitions badge
    where badge.key = new.badge_key and badge.category = 'streak';
  if badge_title is null then return new; end if;

  select display_name, privacy into actor_name, actor_privacy
    from public.qb_profiles where id = new.user_id;
  insert into public.qb_notifications
    (user_id, actor_id, type, body, reference_id, target_type, target_id, milestone_key)
  values
    (new.user_id, new.user_id, 'milestone', 'You reached ' || badge_title || '!',
     new.user_id, 'profile', new.user_id, new.badge_key)
  on conflict do nothing;

  if actor_privacy ->> 'show_streak' is distinct from 'false' then
    insert into public.qb_notifications
      (user_id, actor_id, type, body, reference_id, target_type, target_id, milestone_key)
    select case when friendship.user_id = new.user_id then friendship.friend_id else friendship.user_id end,
      new.user_id, 'milestone', left(coalesce(actor_name, 'A friend') || ' reached ' || badge_title || '!', 500),
      new.user_id, 'profile', new.user_id, new.badge_key
    from public.qb_friendships friendship
    where new.user_id in (friendship.user_id, friendship.friend_id)
      and not exists (
        select 1 from public.qb_blocks block
        where (block.blocker_id = new.user_id and block.blocked_id = case when friendship.user_id = new.user_id then friendship.friend_id else friendship.user_id end)
           or (block.blocked_id = new.user_id and block.blocker_id = case when friendship.user_id = new.user_id then friendship.friend_id else friendship.user_id end)
      )
    on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function private.qb_emit_milestone_notification() from public, anon, authenticated;
create trigger qb_notify_streak_badge after insert on public.qb_user_badges
  for each row execute function private.qb_emit_milestone_notification();

-- An inbox read catches thresholds reached by time passing without a profile write.
create function public.qb_refresh_streak_milestones()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
begin
  if viewer is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  insert into public.qb_user_badges (user_id, badge_key)
  select profile.id, badge.key
  from public.qb_profiles profile
  join public.qb_badge_definitions badge on badge.category = 'streak' and badge.active
  where profile.id = viewer
    and profile.streak_start is not null
    and profile.streak_start <= now() - make_interval(days => badge.threshold)
  on conflict do nothing;
end;
$$;

revoke all on function public.qb_refresh_streak_milestones() from public, anon;
grant execute on function public.qb_refresh_streak_milestones() to authenticated;
