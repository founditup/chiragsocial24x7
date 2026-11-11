create or replace function private.handle_qb_user_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text;
begin
  requested_username := lower(regexp_replace(coalesce(new.raw_user_meta_data ->> 'username', 'user_' || substr(new.id::text, 1, 8)), '[^a-zA-Z0-9_]', '', 'g'));
  insert into public.qb_profiles (id, username, display_name)
  values (
    new.id,
    left(case when char_length(requested_username) >= 3 then requested_username else 'user_' || substr(new.id::text, 1, 8) end, 20),
    left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), 'Breaksy User'), 40)
  );
  return new;
exception when unique_violation then
  insert into public.qb_profiles (id, username, display_name)
  values (new.id, 'user_' || substr(new.id::text, 1, 8), left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), 'Breaksy User'), 40));
  return new;
end;
$$;

revoke execute on function private.handle_qb_user_created() from public, anon, authenticated;

insert into public.qb_profiles (id, username, display_name)
select
  account.id,
  'user_' || substr(account.id::text, 1, 12),
  left(coalesce(nullif(account.raw_user_meta_data ->> 'display_name', ''), 'Breaksy User'), 40)
from auth.users account
where not exists (select 1 from public.qb_profiles profile where profile.id = account.id)
on conflict (id) do nothing;
