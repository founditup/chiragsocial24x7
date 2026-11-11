-- Let comment authors manage their own comments and post owners moderate replies.

drop policy if exists qb_comments_delete on public.qb_post_comments;
create policy qb_comments_delete
  on public.qb_post_comments
  for delete
  to authenticated
  using (
    (select auth.uid()) = author_id
    or exists (
      select 1
      from public.qb_posts
      where qb_posts.id = qb_post_comments.post_id
        and qb_posts.author_id = (select auth.uid())
    )
  );
