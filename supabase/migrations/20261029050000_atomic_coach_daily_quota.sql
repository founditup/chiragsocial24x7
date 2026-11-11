-- A quota ledger separate from deletable chat history. One row per user and
-- UTC day keeps the three-message free allowance consistent across instances.
create table private.qb_coach_daily_usage (
  user_id uuid not null references public.qb_profiles(id) on delete cascade,
  usage_day date not null,
  used smallint not null default 0 check (used between 0 and 3),
  primary key (user_id, usage_day)
);

alter table private.qb_coach_daily_usage enable row level security;
revoke all on table private.qb_coach_daily_usage from public, anon, authenticated;

insert into private.qb_coach_daily_usage (user_id, usage_day, used)
select user_id, timezone('UTC', created_at)::date, least(count(*), 3)::smallint
from public.qb_coach_messages
where role = 'user' and created_at >= (now() at time zone 'UTC')::date
group by user_id, timezone('UTC', created_at)::date
on conflict do nothing;

create function public.qb_coach_usage_today()
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
  used_count integer;
begin
  if viewer is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  select used into used_count from private.qb_coach_daily_usage
    where user_id = viewer and usage_day = (now() at time zone 'UTC')::date;
  return coalesce(used_count, 0);
end;
$$;

create function public.qb_claim_coach_message()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
  claimed smallint;
begin
  if viewer is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  insert into private.qb_coach_daily_usage as usage (user_id, usage_day, used)
    values (viewer, (now() at time zone 'UTC')::date, 1)
  on conflict (user_id, usage_day) do update
    set used = usage.used + 1
    where usage.used < 3
  returning used into claimed;
  return claimed is not null;
end;
$$;

revoke all on function public.qb_coach_usage_today() from public, anon;
revoke all on function public.qb_claim_coach_message() from public, anon;
grant execute on function public.qb_coach_usage_today() to authenticated;
grant execute on function public.qb_claim_coach_message() to authenticated;
