-- A comment notification keeps the post ID for older clients and the comment ID
-- for navigation to the exact reply.
drop trigger if exists qb_notify_post_comment on public.qb_post_comments;

create function private.qb_emit_comment_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  post_owner uuid;
  actor_name text;
begin
  select author_id into post_owner from public.qb_posts where id = new.post_id;
  if post_owner is null or post_owner = new.author_id then return new; end if;
  if exists (
    select 1 from public.qb_blocks block
    where (block.blocker_id = new.author_id and block.blocked_id = post_owner)
       or (block.blocked_id = new.author_id and block.blocker_id = post_owner)
  ) then return new; end if;

  select display_name into actor_name from public.qb_profiles where id = new.author_id;
  insert into public.qb_notifications
    (user_id, actor_id, type, body, reference_id, target_type, target_id)
  values
    (post_owner, new.author_id, 'comment',
     left(coalesce(actor_name, 'Someone') || ' commented on your post', 500),
     new.post_id, 'comment', new.id);
  return new;
end;
$$;

revoke all on function private.qb_emit_comment_notification() from public, anon, authenticated;
create trigger qb_notify_post_comment after insert on public.qb_post_comments
for each row execute function private.qb_emit_comment_notification();
