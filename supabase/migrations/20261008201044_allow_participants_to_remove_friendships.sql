-- Either participant can end an existing friendship. The canonical pair keeps
-- the delete constrained to rows where the caller is actually involved.
drop policy if exists qb_friendships_delete_participant on public.qb_friendships;

create policy qb_friendships_delete_participant
  on public.qb_friendships
  for delete
  to authenticated
  using ((select auth.uid()) in (user_id, friend_id));
