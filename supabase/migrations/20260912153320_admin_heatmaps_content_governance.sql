-- Admin interaction analytics and editorial content governance.
-- Raw events remain write-only for members; admins receive aggregates through
-- identity-checked RPCs. Draft content is private until editorial approval.

create table if not exists private.qb_content_drafts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (char_length(title) between 12 and 120),
  primary_query text not null check (char_length(primary_query) between 3 and 120),
  search_intent text not null check (search_intent in ('informational', 'navigational', 'commercial')),
  status text not null default 'draft' check (status in ('draft', 'review', 'approved', 'published', 'rejected')),
  quality jsonb not null default '{"original_value":false,"expert_review":false,"sources_verified":false,"medical_safety":false}'::jsonb
    check (jsonb_typeof(quality) = 'object'),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

revoke all on table private.qb_content_drafts from public, anon, authenticated;
create index if not exists qb_content_drafts_status_updated_idx
  on private.qb_content_drafts (status, updated_at desc);

create or replace function public.qb_admin_create_content_draft(
  p_title text,
  p_primary_query text,
  p_search_intent text default 'informational'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_draft private.qb_content_drafts;
  safe_slug text;
begin
  if (select auth.uid()) is null or not private.qb_request_is_admin() then
    raise exception 'admin access required' using errcode = '42501';
  end if;
  if char_length(trim(p_title)) not between 12 and 120
     or char_length(trim(p_primary_query)) not between 3 and 120
     or p_search_intent not in ('informational', 'navigational', 'commercial') then
    raise exception 'invalid content draft input' using errcode = '22023';
  end if;
  safe_slug := trim(both '-' from regexp_replace(lower(trim(p_title)), '[^a-z0-9]+', '-', 'g'));
  safe_slug := left(safe_slug, 88) || '-' || left(gen_random_uuid()::text, 8);
  insert into private.qb_content_drafts (slug, title, primary_query, search_intent, created_by)
  values (safe_slug, trim(p_title), trim(p_primary_query), p_search_intent, (select auth.uid()))
  returning * into new_draft;
  return jsonb_build_object('id', new_draft.id, 'slug', new_draft.slug, 'status', new_draft.status);
end;
$$;

revoke execute on function public.qb_admin_create_content_draft(text, text, text) from public, anon;
grant execute on function public.qb_admin_create_content_draft(text, text, text) to authenticated;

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

  with window_events as materialized (
    select event.*
    from public.qb_analytics_events event
    where event.occurred_at >= current_date - (safe_days - 1)
  ), daily as (
    select day::date,
      count(distinct event.user_id)::integer active_users,
      count(distinct event.session_id)::integer sessions,
      count(event.id)::integer events
    from generate_series(current_date - (safe_days - 1), current_date, interval '1 day') day
    left join window_events event on event.occurred_at >= day and event.occurred_at < day + interval '1 day'
    group by day order by day
  ), features as (
    select feature, count(*)::integer uses, count(distinct user_id)::integer users
    from window_events group by feature order by uses desc limit 12
  ), routes as (
    select route, count(*)::integer views, count(distinct user_id)::integer users
    from window_events where event_name = 'screen_view'
    group by route order by views desc limit 12
  ), platforms as (
    select platform, count(*)::integer events, count(distinct user_id)::integer users
    from window_events group by platform order by users desc
  ), heatmap as (
    select route,
      least(9, greatest(0, floor(((properties->>'x')::numeric) / 100)::integer)) x,
      least(15, greatest(0, floor(((properties->>'y')::numeric) / 62.5)::integer)) y,
      count(*)::integer hits
    from window_events
    where event_name = 'screen_press'
      and jsonb_typeof(properties->'x') = 'number'
      and jsonb_typeof(properties->'y') = 'number'
    group by route, x, y order by hits desc limit 160
  ), user_days as (
    select user_id, count(distinct occurred_at::date)::integer active_days
    from window_events group by user_id
  ), retention as (
    select count(*)::integer active_users,
      count(*) filter (where active_days > 1)::integer returning_users,
      coalesce(round(100.0 * count(*) filter (where active_days > 1) / nullif(count(*), 0), 1), 0) retention_rate
    from user_days
  ), totals as (
    select
      count(distinct user_id) filter (where occurred_at >= current_date)::integer dau,
      count(distinct user_id) filter (where occurred_at >= current_date - 6)::integer wau,
      count(distinct user_id) filter (where occurred_at >= current_date - 29)::integer mau,
      count(*) filter (where occurred_at >= current_date)::integer events_today,
      count(distinct session_id)::integer sessions
    from window_events
  ), content as (
    select count(*)::integer total,
      count(*) filter (where status = 'draft')::integer drafts,
      count(*) filter (where status = 'review')::integer in_review,
      count(*) filter (where status = 'published')::integer published
    from private.qb_content_drafts
  )
  select jsonb_build_object(
    'window_days', safe_days, 'generated_at', now(), 'totals', to_jsonb(totals),
    'daily', coalesce((select jsonb_agg(to_jsonb(daily)) from daily), '[]'::jsonb),
    'features', coalesce((select jsonb_agg(to_jsonb(features)) from features), '[]'::jsonb),
    'routes', coalesce((select jsonb_agg(to_jsonb(routes)) from routes), '[]'::jsonb),
    'platforms', coalesce((select jsonb_agg(to_jsonb(platforms)) from platforms), '[]'::jsonb),
    'heatmap', coalesce((select jsonb_agg(to_jsonb(heatmap)) from heatmap), '[]'::jsonb),
    'retention', (select to_jsonb(retention) from retention),
    'content', (select to_jsonb(content) from content)
  ) into result from totals;
  return result;
end;
$$;

revoke execute on function public.qb_admin_dashboard(integer) from public, anon;
grant execute on function public.qb_admin_dashboard(integer) to authenticated;

comment on table private.qb_content_drafts is
  'Private editorial queue. Drafts are excluded from public search until reviewed and published.';
