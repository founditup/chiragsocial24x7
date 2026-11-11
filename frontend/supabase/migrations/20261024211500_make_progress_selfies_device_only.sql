-- Progress selfies are device-only. The production table and bucket were
-- confirmed empty before this migration was applied.
drop policy if exists qb_selfies_storage_select on storage.objects;
drop policy if exists qb_selfies_storage_insert on storage.objects;
drop policy if exists qb_selfies_storage_update on storage.objects;
drop policy if exists qb_selfies_storage_delete on storage.objects;

drop table if exists public.qb_progress_selfies;
