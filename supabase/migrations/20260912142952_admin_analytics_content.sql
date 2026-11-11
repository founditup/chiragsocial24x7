-- Breaksy admin analytics. Admin membership lives in a private schema and
-- analytics rows are write-only to their owning authenticated user.

create table if not exists private.qb_admin_allowlist (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);

revoke all on table private.qb_admin_allowlist from public, anon, authenticated;

insert into private.qb_admin_allowlist (email)
values ('admin@breaksy.app')
on conflict (email) do nothing;

create table if not exists public.qb_analytics_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null,
  event_name text not null check (event_name ~ '^[a-z0-9_]{2,64}$'),
  feature text not null check (feature ~ '^[a-z0-9_-]{2,48}$'),
  route text not null default '/' check (char_length(route) between 1 and 160),
  platform text not null check (platform in ('web', 'ios', 'android')),
  properties jsonb not null default '{}'::jsonb check (jsonb_typeof(properties) = 'object'),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists qb_analytics_events_occurred_at_idx
  on public.qb_analytics_events (occurred_at desc);
create index if not exists qb_analytics_events_user_occurred_idx
  on public.qb_analytics_events (user_id, occurred_at desc);
create index if not exists qb_analytics_events_feature_occurred_idx
  on public.qb_analytics_events (feature, occurred_at desc);

alter table public.qb_analytics_events enable row level security;
revoke all on table public.qb_analytics_events from anon, authenticated;
grant insert on table public.qb_analytics_events to authenticated;
grant usage, select on sequence public.qb_analytics_events_id_seq to authenticated;

create policy qb_analytics_insert_own
  on public.qb_analytics_events
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create or replace function private.qb_request_is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from private.qb_admin_allowlist admin_user
    where admin_user.email = lower(coalesce((select auth.jwt()) ->> 'email', ''))
  );
$$;

revoke execute on function private.qb_request_is_admin() from public, anon, authenticated;

create or replace function public.qb_admin_dashboard(window_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  safe_days integer := least(greatest(window_days, 7), 90);
  result jsonb;
begin
  if (select auth.uid()) is null or not private.qb_request_is_admin() then
    raise exception 'admin access required' using errcode = '42501';
  end if;

  with daily as (
    select day::date,
      count(distinct event.user_id)::integer as active_users,
      count(*)::integer as events
    from generate_series(
      current_date - (safe_days - 1), current_date, interval '1 day'
    ) day
    left join public.qb_analytics_events event
      on event.occurred_at >= day
     and event.occurred_at < day + interval '1 day'
    group by day
    order by day
  ), features as (
    select event.feature, count(*)::integer as uses,
      count(distinct event.user_id)::integer as users
    from public.qb_analytics_events event
    where event.occurred_at >= now() - make_interval(days => safe_days)
    group by event.feature
    order by uses desc
    limit 12
  ), totals as (
    select
      count(distinct event.user_id) filter (where event.occurred_at >= current_date)::integer as dau,
      count(distinct event.user_id) filter (where event.occurred_at >= current_date - 6)::integer as wau,
      count(distinct event.user_id) filter (where event.occurred_at >= current_date - 29)::integer as mau,
      count(*) filter (where event.occurred_at >= current_date)::integer as events_today
    from public.qb_analytics_events event
  )
  select jsonb_build_object(
    'window_days', safe_days,
    'generated_at', now(),
    'totals', to_jsonb(totals),
    'daily', coalesce((select jsonb_agg(to_jsonb(daily)) from daily), '[]'::jsonb),
    'features', coalesce((select jsonb_agg(to_jsonb(features)) from features), '[]'::jsonb)
  ) into result
  from totals;

  return result;
end;
$$;

revoke execute on function public.qb_admin_dashboard(integer) from public, anon;
grant execute on function public.qb_admin_dashboard(integer) to authenticated;

comment on function public.qb_admin_dashboard(integer) is
  'Returns aggregate Breaksy usage analytics only after a private admin allowlist check.';
