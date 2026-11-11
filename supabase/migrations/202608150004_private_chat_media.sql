-- Private direct-message media. This migration is intentionally not applied automatically.

alter table public.qb_direct_messages
  add column if not exists media_mime text,
  add column if not exists media_duration_seconds smallint;

alter table public.qb_direct_messages
  drop constraint if exists qb_direct_messages_media_mime_check,
  add constraint qb_direct_messages_media_mime_check check (
    media_mime is null or media_mime in (
      'image/jpeg', 'image/png', 'image/webp',
      'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/webm',
      'audio/mpeg', 'audio/aac', 'audio/wav', 'audio/x-wav'
    )
  ),
  drop constraint if exists qb_direct_messages_media_duration_check,
  add constraint qb_direct_messages_media_duration_check check (
    media_duration_seconds is null or media_duration_seconds between 1 and 300
  ),
  drop constraint if exists qb_direct_messages_media_consistency_check,
  add constraint qb_direct_messages_media_consistency_check check (
    (
      media_type is null
      and media_path is null
      and media_mime is null
      and media_duration_seconds is null
    )
    or (
      media_type = 'image'
      and media_path like sender_id::text || '/image/%'
      and media_mime in ('image/jpeg', 'image/png', 'image/webp')
      and media_duration_seconds is null
    )
    or (
      media_type = 'audio'
      and media_path like sender_id::text || '/audio/%'
      and media_mime in (
        'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/webm',
        'audio/mpeg', 'audio/aac', 'audio/wav', 'audio/x-wav'
      )
      and media_duration_seconds between 1 and 300
    )
  ) not valid;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'qb-media',
  'qb-media',
  false,
  716800,
  array[
    'image/jpeg', 'image/png', 'image/webp',
    'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/webm',
    'audio/mpeg', 'audio/aac', 'audio/wav', 'audio/x-wav'
  ]::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists qb_media_owner_upload on storage.objects;
create policy qb_media_owner_upload
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'qb-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and owner_id = (select auth.uid())::text
);

drop policy if exists qb_media_participant_read on storage.objects;
create policy qb_media_participant_read
on storage.objects
for select
to authenticated
using (
  bucket_id = 'qb-media'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (
      select 1
      from public.qb_direct_messages message
      where message.media_path = name
        and (storage.foldername(name))[1] = message.sender_id::text
        and (select auth.uid()) in (message.sender_id, message.recipient_id)
    )
  )
);

drop policy if exists qb_media_owner_delete on storage.objects;
create policy qb_media_owner_delete
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'qb-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and owner_id = (select auth.uid())::text
);
