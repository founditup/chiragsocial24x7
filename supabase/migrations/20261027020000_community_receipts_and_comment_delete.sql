-- Author-owned comment deletion and trustworthy direct-message receipts.

alter table public.qb_direct_messages
  add column if not exists delivered_at timestamptz,
  add column if not exists read_at timestamptz;

alter table public.qb_direct_messages
  drop constraint if exists qb_direct_messages_receipt_order_check,
  add constraint qb_direct_messages_receipt_order_check check (
    read_at is null or (delivered_at is not null and delivered_at <= read_at)
  );

create index if not exists qb_direct_messages_recipient_unread_idx
  on public.qb_direct_messages(recipient_id, sender_id, created_at desc)
  where read_at is null;

drop policy if exists qb_messages_receipt_update on public.qb_direct_messages;
create policy qb_messages_receipt_update
  on public.qb_direct_messages
  for update
  to authenticated
  using ((select auth.uid()) = recipient_id)
  with check ((select auth.uid()) = recipient_id);

-- Recipients may acknowledge delivery/read state, but cannot edit message content.
revoke update on public.qb_direct_messages from anon, authenticated;
grant update (delivered_at, read_at) on public.qb_direct_messages to authenticated;

drop policy if exists qb_comments_delete on public.qb_post_comments;
create policy qb_comments_delete
  on public.qb_post_comments
  for delete
  to authenticated
  using ((select auth.uid()) = author_id);
