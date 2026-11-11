-- QuitBuddy production foundation. Apply only to project yrhjkzipdzycjevqepaf.
-- All application tables are prefixed qb_ to avoid collisions with existing projects.
create extension if not exists pgcrypto;

create table if not exists public.qb_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username = lower(username) and username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  avatar_path text, bio text not null default '' check (char_length(bio) <= 500),
  country text not null default '', age smallint check (age between 13 and 120), gender text not null default '',
  quit_types text[] not null default '{}', daily_count integer not null default 0 check (daily_count >= 0),
  cost_per_day numeric(12,2) not null default 0 check (cost_per_day >= 0), years_addicted smallint not null default 0 check (years_addicted >= 0),
  reasons text[] not null default '{}', quit_date timestamptz, streak_start timestamptz, onboarded boolean not null default false,
  xp integer not null default 0 check (xp >= 0), cravings_defeated integer not null default 0 check (cravings_defeated >= 0), relapse_count integer not null default 0 check (relapse_count >= 0),
  privacy jsonb not null default '{"profile_visibility":"friends","show_streak":true,"show_money":false,"show_badges":true,"allow_requests":true,"allow_chat":true}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.qb_cravings (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.qb_profiles(id) on delete cascade,
  intensity smallint not null check (intensity between 1 and 5), emotion text not null default '', trigger text not null default '', location text not null default '', resisted boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists public.qb_journal_entries (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.qb_profiles(id) on delete cascade,
  mood smallint check (mood between 1 and 5), stress smallint check (stress between 1 and 5), energy smallint check (energy between 1 and 5), sleep_hours numeric(4,1) check (sleep_hours between 0 and 24), notes text not null default '' check (char_length(notes) <= 5000), created_at timestamptz not null default now()
);
create table if not exists public.qb_goals (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.qb_profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100), cost numeric(12,2) not null check (cost > 0), icon text not null default 'target', created_at timestamptz not null default now()
);
create table if not exists public.qb_relapses (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.qb_profiles(id) on delete cascade, notes text not null default '' check (char_length(notes) <= 1000), created_at timestamptz not null default now()
);
create table if not exists public.qb_friendships (
  user_id uuid not null references public.qb_profiles(id) on delete cascade, friend_id uuid not null references public.qb_profiles(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (user_id, friend_id), check (user_id < friend_id)
);
create table if not exists public.qb_friend_requests (
  id uuid primary key default gen_random_uuid(), from_id uuid not null references public.qb_profiles(id) on delete cascade, to_id uuid not null references public.qb_profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')), created_at timestamptz not null default now(), responded_at timestamptz, check (from_id <> to_id)
);
create unique index if not exists qb_friend_requests_pending_unique on public.qb_friend_requests(from_id, to_id) where status = 'pending';
create table if not exists public.qb_direct_messages (
  id uuid primary key default gen_random_uuid(), sender_id uuid not null references public.qb_profiles(id) on delete cascade, recipient_id uuid not null references public.qb_profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 4000), media_path text, media_type text check (media_type in ('image','audio')), created_at timestamptz not null default now(), check (sender_id <> recipient_id), check (body <> '' or media_path is not null)
);
create table if not exists public.qb_posts (
  id uuid primary key default gen_random_uuid(), author_id uuid not null references public.qb_profiles(id) on delete cascade, body text not null check (char_length(body) between 1 and 2000), created_at timestamptz not null default now()
);
create table if not exists public.qb_post_likes (post_id uuid not null references public.qb_posts(id) on delete cascade, user_id uuid not null references public.qb_profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key (post_id,user_id));
create table if not exists public.qb_post_comments (id uuid primary key default gen_random_uuid(), post_id uuid not null references public.qb_posts(id) on delete cascade, author_id uuid not null references public.qb_profiles(id) on delete cascade, body text not null check (char_length(body) between 1 and 1000), created_at timestamptz not null default now());
create table if not exists public.qb_groups (id uuid primary key default gen_random_uuid(), creator_id uuid not null references public.qb_profiles(id) on delete restrict, name text not null check (char_length(name) between 1 and 40), description text not null default '' check (char_length(description) <= 200), emoji text not null default ':handshake:', created_at timestamptz not null default now());
create table if not exists public.qb_group_members (group_id uuid not null references public.qb_groups(id) on delete cascade, user_id uuid not null references public.qb_profiles(id) on delete cascade, role text not null default 'member' check (role in ('owner','member')), joined_at timestamptz not null default now(), primary key(group_id,user_id));
create table if not exists public.qb_group_messages (id uuid primary key default gen_random_uuid(), group_id uuid not null references public.qb_groups(id) on delete cascade, sender_id uuid not null references public.qb_profiles(id) on delete cascade, body text not null check (char_length(body) between 1 and 4000), created_at timestamptz not null default now());
create table if not exists public.qb_notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.qb_profiles(id) on delete cascade, actor_id uuid references public.qb_profiles(id) on delete set null, type text not null, body text not null check (char_length(body) <= 500), reference_id uuid, read_at timestamptz, created_at timestamptz not null default now());
create table if not exists public.qb_blocks (blocker_id uuid not null references public.qb_profiles(id) on delete cascade, blocked_id uuid not null references public.qb_profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key(blocker_id,blocked_id), check(blocker_id <> blocked_id));
create table if not exists public.qb_reports (id uuid primary key default gen_random_uuid(), reporter_id uuid not null references public.qb_profiles(id) on delete cascade, reported_id uuid not null references public.qb_profiles(id) on delete cascade, reason text not null check(char_length(reason) <= 60), details text not null default '' check(char_length(details) <= 500), created_at timestamptz not null default now(), check(reporter_id <> reported_id));

-- Index every ownership, feed, inbox, and chronological access path.
create index if not exists qb_cravings_user_created_idx on public.qb_cravings(user_id, created_at desc);
create index if not exists qb_journal_user_created_idx on public.qb_journal_entries(user_id, created_at desc);
create index if not exists qb_goals_user_created_idx on public.qb_goals(user_id, created_at desc);
create index if not exists qb_messages_inbox_idx on public.qb_direct_messages(recipient_id, created_at desc);
create index if not exists qb_messages_sender_idx on public.qb_direct_messages(sender_id, created_at desc);
create index if not exists qb_posts_created_idx on public.qb_posts(created_at desc);
create index if not exists qb_comments_post_created_idx on public.qb_post_comments(post_id, created_at);
create index if not exists qb_group_messages_group_created_idx on public.qb_group_messages(group_id, created_at);
create index if not exists qb_notifications_unread_idx on public.qb_notifications(user_id, created_at desc) where read_at is null;
create index if not exists qb_friendships_friend_idx on public.qb_friendships(friend_id);

-- RLS: personal wellbeing data is owner-only. Community tables require authenticated users.
alter table public.qb_profiles enable row level security;
alter table public.qb_cravings enable row level security; alter table public.qb_journal_entries enable row level security; alter table public.qb_goals enable row level security; alter table public.qb_relapses enable row level security;
alter table public.qb_friendships enable row level security; alter table public.qb_friend_requests enable row level security; alter table public.qb_direct_messages enable row level security;
alter table public.qb_posts enable row level security; alter table public.qb_post_likes enable row level security; alter table public.qb_post_comments enable row level security;
alter table public.qb_groups enable row level security; alter table public.qb_group_members enable row level security; alter table public.qb_group_messages enable row level security;
alter table public.qb_notifications enable row level security; alter table public.qb_blocks enable row level security; alter table public.qb_reports enable row level security;

create policy qb_profiles_self on public.qb_profiles for all to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy qb_profiles_read on public.qb_profiles for select to authenticated using (true);
create policy qb_owner_cravings on public.qb_cravings for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy qb_owner_journal on public.qb_journal_entries for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy qb_owner_goals on public.qb_goals for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy qb_owner_relapses on public.qb_relapses for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy qb_friendship_read on public.qb_friendships for select to authenticated using ((select auth.uid()) in (user_id, friend_id));
create policy qb_requests_access on public.qb_friend_requests for all to authenticated using ((select auth.uid()) in (from_id,to_id)) with check ((select auth.uid()) = from_id);
create policy qb_messages_access on public.qb_direct_messages for select to authenticated using ((select auth.uid()) in (sender_id,recipient_id));
create policy qb_messages_send on public.qb_direct_messages for insert to authenticated with check ((select auth.uid()) = sender_id);
create policy qb_posts_read on public.qb_posts for select to authenticated using (true);
create policy qb_posts_write on public.qb_posts for insert to authenticated with check ((select auth.uid()) = author_id);
create policy qb_posts_manage on public.qb_posts for delete to authenticated using ((select auth.uid()) = author_id);
create policy qb_likes_access on public.qb_post_likes for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy qb_comments_read on public.qb_post_comments for select to authenticated using (true);
create policy qb_comments_write on public.qb_post_comments for insert to authenticated with check ((select auth.uid()) = author_id);
create policy qb_groups_read on public.qb_groups for select to authenticated using (true);
create policy qb_groups_create on public.qb_groups for insert to authenticated with check ((select auth.uid()) = creator_id);
create policy qb_members_read on public.qb_group_members for select to authenticated using (true);
create policy qb_members_join on public.qb_group_members for insert to authenticated with check ((select auth.uid()) = user_id);
create policy qb_group_messages_read on public.qb_group_messages for select to authenticated using (exists (select 1 from public.qb_group_members gm where gm.group_id = qb_group_messages.group_id and gm.user_id = (select auth.uid())));
create policy qb_group_messages_send on public.qb_group_messages for insert to authenticated with check ((select auth.uid()) = sender_id and exists (select 1 from public.qb_group_members gm where gm.group_id = qb_group_messages.group_id and gm.user_id = (select auth.uid())));
create policy qb_notifications_owner on public.qb_notifications for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy qb_blocks_owner on public.qb_blocks for all to authenticated using ((select auth.uid()) = blocker_id) with check ((select auth.uid()) = blocker_id);
create policy qb_reports_insert on public.qb_reports for insert to authenticated with check ((select auth.uid()) = reporter_id);
