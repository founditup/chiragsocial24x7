-- Local-first onboarding, earned badges, and private community media for Breaksy.

alter table public.qb_quit_plans
  add column if not exists reasons text[] not null default '{}',
  add column if not exists age smallint check (age between 13 and 120),
  add column if not exists gender text not null default '' check (char_length(gender) <= 40),
  add column if not exists country text not null default '' check (char_length(country) <= 100),
  add column if not exists daily_count integer not null default 0 check (daily_count between 0 and 10000),
  add column if not exists cost_per_day numeric(12,2) not null default 0 check (cost_per_day between 0 and 9999999999.99),
  add column if not exists years_addicted smallint not null default 0 check (years_addicted between 0 and 120);

alter table public.qb_profiles
  alter column privacy set default '{"profile_visibility":"friends","show_streak":true,"show_money":false,"show_badges":true,"allow_requests":true,"show_online":true,"show_last_seen":true,"allow_chat":true}'::jsonb;

update public.qb_profiles
set privacy = '{"profile_visibility":"friends","show_streak":true,"show_money":false,"show_badges":true,"allow_requests":true,"show_online":true,"show_last_seen":true,"allow_chat":true}'::jsonb || privacy
where not privacy ?& array['profile_visibility','show_streak','show_money','show_badges','allow_requests','show_online','show_last_seen','allow_chat'];

create table if not exists public.qb_badge_definitions (
  key text primary key check (key ~ '^[a-z0-9_-]{2,48}$'),
  category text not null check (category in ('streak','craving','xp','community','reflection')),
  threshold integer not null check (threshold > 0),
  title text not null check (char_length(title) between 1 and 60),
  description text not null check (char_length(description) between 1 and 180),
  icon text not null check (char_length(icon) between 2 and 40),
  sort_order smallint not null check (sort_order > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (category, threshold)
);

create table if not exists public.qb_user_badges (
  user_id uuid not null references public.qb_profiles(id) on delete cascade,
  badge_key text not null references public.qb_badge_definitions(key) on delete restrict,
  awarded_at timestamptz not null default now(),
  primary key (user_id, badge_key)
);

create index if not exists qb_user_badges_awarded_idx
  on public.qb_user_badges(user_id, awarded_at desc);

alter table public.qb_badge_definitions enable row level security;
alter table public.qb_user_badges enable row level security;

create policy qb_badge_definitions_read on public.qb_badge_definitions
  for select to authenticated using (active);
create policy qb_user_badges_read on public.qb_user_badges
  for select to authenticated using ((select auth.uid()) = user_id);

grant select on table public.qb_badge_definitions, public.qb_user_badges to authenticated;

insert into public.qb_badge_definitions (key, category, threshold, title, description, icon, sort_order)
values
  ('streak-1', 'streak', 1, 'First Light', 'One full day reclaimed.', 'sunny', 10),
  ('streak-3', 'streak', 3, 'Steady Spark', 'Three days of choosing yourself.', 'flash', 20),
  ('streak-7', 'streak', 7, 'Week One', 'A full week of forward motion.', 'flame', 30),
  ('streak-14', 'streak', 14, 'Two Week Trail', 'Fourteen days of practiced change.', 'trail-sign', 40),
  ('streak-21', 'streak', 21, 'New Rhythm', 'Three weeks of a new routine.', 'musical-notes', 50),
  ('streak-30', 'streak', 30, 'Month Maker', 'Thirty days reclaimed.', 'trophy', 60),
  ('streak-60', 'streak', 60, 'Momentum', 'Sixty days of consistent progress.', 'rocket', 70),
  ('streak-90', 'streak', 90, 'Quarter Year', 'Ninety days stronger.', 'ribbon', 80),
  ('streak-180', 'streak', 180, 'Half Year', 'Six months of meaningful change.', 'star', 90),
  ('streak-365', 'streak', 365, 'Year of You', 'A full year reclaimed.', 'diamond', 100),
  ('craving-1', 'craving', 1, 'First Wave', 'You moved through your first logged craving.', 'water', 110),
  ('craving-5', 'craving', 5, 'Calm Five', 'Five cravings met with intention.', 'leaf', 120),
  ('craving-10', 'craving', 10, 'Ten Strong', 'Ten cravings worked through.', 'fitness', 130),
  ('craving-25', 'craving', 25, 'Pattern Breaker', 'Twenty-five old patterns interrupted.', 'shield-checkmark', 140),
  ('craving-50', 'craving', 50, 'Iron Will', 'Fifty cravings navigated.', 'medal', 150),
  ('craving-100', 'craving', 100, 'Century Calm', 'One hundred cravings navigated.', 'infinite', 160),
  ('xp-100', 'xp', 100, 'Getting Started', 'Earned 100 supportive-action XP.', 'sparkles', 170),
  ('xp-250', 'xp', 250, 'Explorer', 'Earned 250 supportive-action XP.', 'compass', 180),
  ('xp-500', 'xp', 500, 'Builder', 'Earned 500 supportive-action XP.', 'construct', 190),
  ('xp-1000', 'xp', 1000, 'Pathfinder', 'Earned 1,000 supportive-action XP.', 'map', 200),
  ('xp-2500', 'xp', 2500, 'Beacon', 'Earned 2,500 supportive-action XP.', 'bulb', 210),
  ('xp-5000', 'xp', 5000, 'Breaksy Legend', 'Earned 5,000 supportive-action XP.', 'planet', 220)
on conflict (key) do update set
  category = excluded.category,
  threshold = excluded.threshold,
  title = excluded.title,
  description = excluded.description,
  icon = excluded.icon,
  sort_order = excluded.sort_order,
  active = true;

create or replace function private.award_qb_profile_badges()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  streak_days integer;
begin
  streak_days := case
    when new.streak_start is null then 0
    else greatest(0, floor(extract(epoch from (now() - new.streak_start)) / 86400)::integer)
  end;

  insert into public.qb_user_badges (user_id, badge_key)
  select new.id, badge.key
  from public.qb_badge_definitions badge
  where badge.active
    and (
      (badge.category = 'streak' and streak_days >= badge.threshold)
      or (badge.category = 'craving' and new.cravings_defeated >= badge.threshold)
      or (badge.category = 'xp' and new.xp >= badge.threshold)
    )
  on conflict do nothing;
  return new;
end;
$$;

revoke execute on function private.award_qb_profile_badges() from public, anon, authenticated;
drop trigger if exists qb_award_profile_badges on public.qb_profiles;
create trigger qb_award_profile_badges
after insert or update of streak_start, cravings_defeated, xp on public.qb_profiles
for each row execute function private.award_qb_profile_badges();

alter table public.qb_posts
  add column if not exists media_path text,
  add column if not exists media_mime text;

alter table public.qb_posts
  drop constraint if exists qb_posts_body_check,
  add constraint qb_posts_body_check check (char_length(body) between 0 and 2000),
  drop constraint if exists qb_posts_media_consistency_check,
  add constraint qb_posts_media_consistency_check check (
    (media_path is null and media_mime is null)
    or (
      media_path like author_id::text || '/image/%'
      and media_mime in ('image/jpeg', 'image/png', 'image/webp')
    )
  ),
  add constraint qb_posts_content_check check (body <> '' or media_path is not null);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('qb-community', 'qb-community', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']::text[])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy qb_community_storage_read on storage.objects for select to authenticated
using (
  bucket_id = 'qb-community'
  and exists (select 1 from public.qb_posts post where post.media_path = name)
);
create policy qb_community_storage_insert on storage.objects for insert to authenticated
with check (
  bucket_id = 'qb-community'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (storage.foldername(name))[2] = 'image'
  and owner_id = (select auth.uid())::text
);
create policy qb_community_storage_delete on storage.objects for delete to authenticated
using (
  bucket_id = 'qb-community'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and owner_id = (select auth.uid())::text
);

grant select, insert, update, delete on table public.qb_quit_plans to authenticated;
