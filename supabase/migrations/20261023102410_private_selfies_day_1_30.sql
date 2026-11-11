-- Private Day 1-30 progress selfies. Existing rows remain valid while new
-- clients write an explicit journey day and owner-scoped storage path.

create table if not exists public.qb_progress_selfies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.qb_profiles(id) on delete cascade,
  captured_on date not null default current_date,
  storage_path text not null check (storage_path like user_id::text || '/%'),
  private_by_default boolean not null default true check (private_by_default),
  share_consent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, captured_on)
);

alter table public.qb_progress_selfies
  add column if not exists journey_day smallint,
  add column if not exists pledge text not null default '',
  add column if not exists mime_type text not null default 'image/jpeg',
  add column if not exists updated_at timestamptz not null default now();

alter table public.qb_progress_selfies
  drop constraint if exists qb_progress_selfies_journey_day_check,
  add constraint qb_progress_selfies_journey_day_check check (journey_day between 1 and 30),
  drop constraint if exists qb_progress_selfies_pledge_check,
  add constraint qb_progress_selfies_pledge_check check (char_length(pledge) <= 120),
  drop constraint if exists qb_progress_selfies_mime_type_check,
  add constraint qb_progress_selfies_mime_type_check check (mime_type in ('image/jpeg', 'image/png', 'image/webp'));

create unique index if not exists qb_progress_selfies_user_journey_day_uidx
  on public.qb_progress_selfies (user_id, journey_day);

create index if not exists qb_progress_selfies_user_created_idx
  on public.qb_progress_selfies (user_id, created_at desc);

alter table public.qb_progress_selfies enable row level security;

drop policy if exists qb_progress_selfies_select on public.qb_progress_selfies;
drop policy if exists qb_progress_selfies_insert on public.qb_progress_selfies;
drop policy if exists qb_progress_selfies_update on public.qb_progress_selfies;
drop policy if exists qb_progress_selfies_delete on public.qb_progress_selfies;

create policy qb_progress_selfies_select on public.qb_progress_selfies
  for select to authenticated using ((select auth.uid()) = user_id);
create policy qb_progress_selfies_insert on public.qb_progress_selfies
  for insert to authenticated with check ((select auth.uid()) = user_id and private_by_default);
create policy qb_progress_selfies_update on public.qb_progress_selfies
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and private_by_default);
create policy qb_progress_selfies_delete on public.qb_progress_selfies
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on table public.qb_progress_selfies to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('qb-selfies', 'qb-selfies', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']::text[])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists qb_selfies_storage_select on storage.objects;
drop policy if exists qb_selfies_storage_insert on storage.objects;
drop policy if exists qb_selfies_storage_update on storage.objects;
drop policy if exists qb_selfies_storage_delete on storage.objects;

create policy qb_selfies_storage_select on storage.objects for select to authenticated
using (bucket_id = 'qb-selfies' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy qb_selfies_storage_insert on storage.objects for insert to authenticated
with check (bucket_id = 'qb-selfies' and (storage.foldername(name))[1] = (select auth.uid())::text and owner_id = (select auth.uid())::text);
create policy qb_selfies_storage_update on storage.objects for update to authenticated
using (bucket_id = 'qb-selfies' and (storage.foldername(name))[1] = (select auth.uid())::text and owner_id = (select auth.uid())::text)
with check (bucket_id = 'qb-selfies' and (storage.foldername(name))[1] = (select auth.uid())::text and owner_id = (select auth.uid())::text);
create policy qb_selfies_storage_delete on storage.objects for delete to authenticated
using (bucket_id = 'qb-selfies' and (storage.foldername(name))[1] = (select auth.uid())::text and owner_id = (select auth.uid())::text);
