-- BreakC progression, private selfie, planning, reward, and game foundations.

create table if not exists public.qb_quit_plans (
  user_id uuid primary key references public.qb_profiles(id) on delete cascade,
  target_quit_date date,
  quit_types text[] not null default '{}',
  triggers text[] not null default '{}',
  high_risk_times text[] not null default '{}',
  previous_attempt_notes text not null default '' check (char_length(previous_attempt_notes) <= 2000),
  coping_strategies jsonb not null default '[]'::jsonb check (jsonb_typeof(coping_strategies) = 'array'),
  daily_actions jsonb not null default '[]'::jsonb check (jsonb_typeof(daily_actions) = 'array'),
  support_preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(support_preferences) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.qb_daily_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.qb_profiles(id) on delete cascade,
  checkin_date date not null default current_date,
  mood smallint not null check (mood between 1 and 5),
  craving_intensity smallint not null check (craving_intensity between 0 and 10),
  trigger text not null default '' check (char_length(trigger) <= 120),
  pledge_completed boolean not null default false,
  note text not null default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  unique (user_id, checkin_date)
);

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

create table if not exists public.qb_accessories (
  key text primary key check (key ~ '^[a-z0-9_-]{2,40}$'),
  name text not null check (char_length(name) between 1 and 60),
  category text not null check (category in ('headwear', 'outfit', 'eyewear', 'prop', 'background')),
  coin_cost integer check (coin_cost >= 0),
  price_minor integer check (price_minor > 0),
  premium_only boolean not null default false,
  milestone_days smallint check (milestone_days between 1 and 3650),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (coin_cost is not null or price_minor is not null or milestone_days is not null)
);

create table if not exists public.qb_user_accessories (
  user_id uuid not null references public.qb_profiles(id) on delete cascade,
  accessory_key text not null references public.qb_accessories(key) on delete restrict,
  source text not null check (source in ('coins', 'purchase', 'milestone', 'premium', 'grant')),
  equipped boolean not null default false,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, accessory_key)
);

create table if not exists public.qb_game_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.qb_profiles(id) on delete cascade,
  game_key text not null check (game_key in ('craving-crusher', 'clear-path', 'cloud-cleanse', 'focus-orbit')),
  score integer not null default 0 check (score >= 0),
  duration_seconds smallint not null check (duration_seconds between 1 and 600),
  completed boolean not null default false,
  xp_awarded smallint not null default 0 check (xp_awarded between 0 and 500),
  coins_awarded smallint not null default 0 check (coins_awarded between 0 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.qb_progress_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.qb_profiles(id) on delete cascade,
  action_key text not null check (action_key ~ '^[a-z0-9_.-]{2,60}$'),
  xp_delta smallint not null default 0 check (xp_delta between 0 and 500),
  coin_delta smallint not null default 0 check (coin_delta between 0 and 500),
  source_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists qb_daily_checkins_user_created_idx on public.qb_daily_checkins(user_id, created_at desc);
create index if not exists qb_progress_selfies_user_date_idx on public.qb_progress_selfies(user_id, captured_on desc);
create index if not exists qb_user_accessories_equipped_idx on public.qb_user_accessories(user_id) where equipped;
create index if not exists qb_game_sessions_user_created_idx on public.qb_game_sessions(user_id, created_at desc);
create index if not exists qb_game_sessions_user_game_score_idx on public.qb_game_sessions(user_id, game_key, score desc);
create index if not exists qb_progress_ledger_user_created_idx on public.qb_progress_ledger(user_id, created_at desc);

alter table public.qb_quit_plans enable row level security;
alter table public.qb_daily_checkins enable row level security;
alter table public.qb_progress_selfies enable row level security;
alter table public.qb_accessories enable row level security;
alter table public.qb_user_accessories enable row level security;
alter table public.qb_game_sessions enable row level security;
alter table public.qb_progress_ledger enable row level security;

create policy qb_quit_plans_select on public.qb_quit_plans for select to authenticated using ((select auth.uid()) = user_id);
create policy qb_quit_plans_insert on public.qb_quit_plans for insert to authenticated with check ((select auth.uid()) = user_id);
create policy qb_quit_plans_update on public.qb_quit_plans for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy qb_quit_plans_delete on public.qb_quit_plans for delete to authenticated using ((select auth.uid()) = user_id);

create policy qb_daily_checkins_select on public.qb_daily_checkins for select to authenticated using ((select auth.uid()) = user_id);
create policy qb_daily_checkins_insert on public.qb_daily_checkins for insert to authenticated with check ((select auth.uid()) = user_id);
create policy qb_daily_checkins_update on public.qb_daily_checkins for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy qb_daily_checkins_delete on public.qb_daily_checkins for delete to authenticated using ((select auth.uid()) = user_id);

create policy qb_progress_selfies_select on public.qb_progress_selfies for select to authenticated using ((select auth.uid()) = user_id);
create policy qb_progress_selfies_insert on public.qb_progress_selfies for insert to authenticated with check ((select auth.uid()) = user_id);
create policy qb_progress_selfies_update on public.qb_progress_selfies for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy qb_progress_selfies_delete on public.qb_progress_selfies for delete to authenticated using ((select auth.uid()) = user_id);

create policy qb_accessories_read on public.qb_accessories for select to authenticated using (active);
create policy qb_user_accessories_select on public.qb_user_accessories for select to authenticated using ((select auth.uid()) = user_id);
create policy qb_user_accessories_update on public.qb_user_accessories for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy qb_game_sessions_select on public.qb_game_sessions for select to authenticated using ((select auth.uid()) = user_id);
create policy qb_game_sessions_insert on public.qb_game_sessions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy qb_progress_ledger_select on public.qb_progress_ledger for select to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on table public.qb_quit_plans, public.qb_daily_checkins, public.qb_progress_selfies to authenticated;
grant select on table public.qb_accessories to authenticated;
grant select, update on table public.qb_user_accessories to authenticated;
grant select, insert on table public.qb_game_sessions to authenticated;
grant select on table public.qb_progress_ledger to authenticated;

insert into public.qb_accessories (key, name, category, coin_cost, price_minor, premium_only, milestone_days)
values
  ('cap', 'Fresh Start Cap', 'headwear', 40, null, false, null),
  ('backpack', 'Explorer Backpack', 'prop', null, null, false, 3),
  ('sunglasses', 'Day Seven Shades', 'eyewear', null, null, false, 7),
  ('comeback-jacket', 'Comeback Jacket', 'outfit', 250, null, false, 14),
  ('champion-outfit', 'Champion Outfit', 'outfit', null, 699, true, 30),
  ('calm-headphones', 'Calm Headphones', 'headwear', null, 299, true, null)
on conflict (key) do update set
  name = excluded.name,
  category = excluded.category,
  coin_cost = excluded.coin_cost,
  price_minor = excluded.price_minor,
  premium_only = excluded.premium_only,
  milestone_days = excluded.milestone_days;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('qb-selfies', 'qb-selfies', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']::text[])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy qb_selfies_storage_select on storage.objects for select to authenticated
using (bucket_id = 'qb-selfies' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy qb_selfies_storage_insert on storage.objects for insert to authenticated
with check (bucket_id = 'qb-selfies' and (storage.foldername(name))[1] = (select auth.uid())::text and owner_id = (select auth.uid())::text);
create policy qb_selfies_storage_update on storage.objects for update to authenticated
using (bucket_id = 'qb-selfies' and (storage.foldername(name))[1] = (select auth.uid())::text and owner_id = (select auth.uid())::text)
with check (bucket_id = 'qb-selfies' and (storage.foldername(name))[1] = (select auth.uid())::text and owner_id = (select auth.uid())::text);
create policy qb_selfies_storage_delete on storage.objects for delete to authenticated
using (bucket_id = 'qb-selfies' and (storage.foldername(name))[1] = (select auth.uid())::text and owner_id = (select auth.uid())::text);
