create index if not exists qb_blocks_blocked_idx on public.qb_blocks(blocked_id);
create index if not exists qb_friend_requests_to_status_idx on public.qb_friend_requests(to_id, status, created_at desc);
create index if not exists qb_group_members_user_idx on public.qb_group_members(user_id);
create index if not exists qb_group_messages_sender_idx on public.qb_group_messages(sender_id);
create index if not exists qb_groups_creator_idx on public.qb_groups(creator_id);
create index if not exists qb_notifications_actor_idx on public.qb_notifications(actor_id) where actor_id is not null;
create index if not exists qb_post_comments_author_idx on public.qb_post_comments(author_id);
create index if not exists qb_post_likes_user_idx on public.qb_post_likes(user_id);
create index if not exists qb_posts_author_created_idx on public.qb_posts(author_id, created_at desc);
create index if not exists qb_relapses_user_created_idx on public.qb_relapses(user_id, created_at desc);
create index if not exists qb_reports_reported_idx on public.qb_reports(reported_id, created_at desc);
create index if not exists qb_reports_reporter_idx on public.qb_reports(reporter_id, created_at desc);

drop policy if exists qb_profiles_self on public.qb_profiles;
drop policy if exists qb_profiles_read on public.qb_profiles;
create policy qb_profiles_select on public.qb_profiles for select to authenticated
using (
  id = (select auth.uid())
  or coalesce(privacy ->> 'profile_visibility', 'friends') = 'public'
  or (
    coalesce(privacy ->> 'profile_visibility', 'friends') = 'friends'
    and exists (
      select 1 from public.qb_friendships f
      where (f.user_id = (select auth.uid()) and f.friend_id = qb_profiles.id)
         or (f.friend_id = (select auth.uid()) and f.user_id = qb_profiles.id)
    )
  )
);
create policy qb_profiles_insert on public.qb_profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy qb_profiles_update on public.qb_profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy qb_profiles_delete on public.qb_profiles for delete to authenticated using ((select auth.uid()) = id);
