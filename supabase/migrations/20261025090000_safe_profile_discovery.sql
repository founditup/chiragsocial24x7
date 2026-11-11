create or replace function public.qb_search_profiles(search_term text, result_limit integer default 20)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar text,
  country text,
  quit_types text[],
  streak_days integer,
  level integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    profile.id,
    profile.username,
    profile.display_name,
    profile.avatar_path as avatar,
    ''::text as country,
    array[]::text[] as quit_types,
    null::integer as streak_days,
    greatest(1, floor(sqrt(greatest(0, profile.xp)::numeric / 100))::integer + 1) as level
  from public.qb_profiles as profile
  where auth.uid() is not null
    and length(trim(search_term)) between 1 and 40
    and profile.id <> auth.uid()
    and coalesce(profile.privacy ->> 'profile_visibility', 'friends') <> 'private'
    and coalesce((profile.privacy ->> 'allow_requests')::boolean, true)
    and (
      profile.username ilike '%' || replace(replace(replace(trim(search_term), '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\'
      or profile.display_name ilike '%' || replace(replace(replace(trim(search_term), '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\'
    )
  order by
    case when lower(profile.username) = lower(trim(search_term)) then 0 else 1 end,
    profile.username
  limit least(greatest(result_limit, 1), 20);
$$;

revoke all on function public.qb_search_profiles(text, integer) from public;
revoke execute on function public.qb_search_profiles(text, integer) from anon;
grant execute on function public.qb_search_profiles(text, integer) to authenticated;

