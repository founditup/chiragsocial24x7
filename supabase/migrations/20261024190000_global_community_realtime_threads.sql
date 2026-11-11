-- Global community posts, secure per-post visibility, realtime delivery, and group threads.

alter table public.qb_posts add column if not exists visibility text;

update public.qb_posts post
set visibility = case
  when profile.privacy ->> 'post_visibility' in ('public', 'friends', 'private')
    then profile.privacy ->> 'post_visibility'
  else 'friends'
end
from public.qb_profiles profile
where profile.id = post.author_id
  and post.visibility is null;

update public.qb_posts set visibility = 'friends' where visibility is null;
alter table public.qb_posts alter column visibility set default 'public';
alter table public.qb_posts alter column visibility set not null;
alter table public.qb_posts drop constraint if exists qb_posts_visibility_check;
alter table public.qb_posts add constraint qb_posts_visibility_check
  check (visibility in ('public', 'friends', 'private'));
create index if not exists qb_posts_visibility_created_idx
  on public.qb_posts(visibility, created_at desc);

alter table public.qb_group_messages
  add column if not exists parent_message_id uuid references public.qb_group_messages(id) on delete set null;
create index if not exists qb_group_messages_thread_idx
  on public.qb_group_messages(group_id, parent_message_id, created_at);

create or replace function private.qb_can_view_post(post_author uuid, post_visibility text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) = post_author
    or (
      post_visibility <> 'private'
      and not exists (
        select 1 from public.qb_blocks block
        where (block.blocker_id = (select auth.uid()) and block.blocked_id = post_author)
           or (block.blocker_id = post_author and block.blocked_id = (select auth.uid()))
      )
      and (
        post_visibility = 'public'
        or exists (
          select 1 from public.qb_friendships friendship
          where (friendship.user_id = (select auth.uid()) and friendship.friend_id = post_author)
             or (friendship.friend_id = (select auth.uid()) and friendship.user_id = post_author)
        )
      )
    );
$$;
revoke all on function private.qb_can_view_post(uuid, text) from public, anon;
grant execute on function private.qb_can_view_post(uuid, text) to authenticated;

drop policy if exists qb_posts_read on public.qb_posts;
create policy qb_posts_read on public.qb_posts
  for select to authenticated
  using (private.qb_can_view_post(author_id, visibility));

drop policy if exists qb_likes_access on public.qb_post_likes;
drop policy if exists qb_likes_read on public.qb_post_likes;
drop policy if exists qb_likes_insert on public.qb_post_likes;
drop policy if exists qb_likes_delete on public.qb_post_likes;
create policy qb_likes_read on public.qb_post_likes
  for select to authenticated
  using (exists (select 1 from public.qb_posts post where post.id = post_id));
create policy qb_likes_insert on public.qb_post_likes
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.qb_posts post where post.id = post_id)
  );
create policy qb_likes_delete on public.qb_post_likes
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists qb_comments_read on public.qb_post_comments;
drop policy if exists qb_comments_write on public.qb_post_comments;
create policy qb_comments_read on public.qb_post_comments
  for select to authenticated
  using (exists (select 1 from public.qb_posts post where post.id = post_id));
create policy qb_comments_write on public.qb_post_comments
  for insert to authenticated
  with check (
    (select auth.uid()) = author_id
    and exists (select 1 from public.qb_posts post where post.id = post_id)
  );

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'qb_direct_messages', 'qb_group_messages', 'qb_posts', 'qb_post_comments',
    'qb_post_likes', 'qb_friend_requests', 'qb_friendships', 'qb_challenges',
    'qb_challenge_participants'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end;
$$;
