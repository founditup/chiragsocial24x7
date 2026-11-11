create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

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
    left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), 'QuitBuddy'), 40)
  );
  return new;
exception when unique_violation then
  insert into public.qb_profiles (id, username, display_name)
  values (new.id, 'user_' || substr(new.id::text, 1, 8), left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), 'QuitBuddy'), 40));
  return new;
end;
$$;
revoke execute on function private.handle_qb_user_created() from public, anon, authenticated;

drop trigger if exists qb_auth_user_created on auth.users;
create trigger qb_auth_user_created after insert on auth.users
for each row execute function private.handle_qb_user_created();

create table if not exists public.qb_coach_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.qb_profiles(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  body text not null check (char_length(body) between 1 and 10000),
  created_at timestamptz not null default now()
);
create index if not exists qb_coach_messages_user_created_idx on public.qb_coach_messages(user_id, created_at desc);

create table if not exists public.qb_challenges (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.qb_profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  type text not null check (type in ('streak','cravings','money')),
  duration_days smallint not null check (duration_days between 1 and 90),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create table if not exists public.qb_challenge_participants (
  challenge_id uuid not null references public.qb_challenges(id) on delete cascade,
  user_id uuid not null references public.qb_profiles(id) on delete cascade,
  baseline numeric(14,2) not null default 0,
  joined_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);
create index if not exists qb_challenges_creator_created_idx on public.qb_challenges(creator_id, created_at desc);
create index if not exists qb_challenge_participants_user_idx on public.qb_challenge_participants(user_id, joined_at desc);

create table if not exists public.qb_payment_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.qb_profiles(id) on delete restrict,
  provider text not null default 'razorpay',
  provider_order_id text not null unique,
  provider_payment_id text unique,
  plan text not null check (plan in ('monthly','lifetime')),
  amount_minor integer not null check (amount_minor > 0),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'created' check (status in ('created','paid','failed','refunded')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists qb_payment_transactions_user_created_idx on public.qb_payment_transactions(user_id, created_at desc);

alter table public.qb_coach_messages enable row level security;
alter table public.qb_challenges enable row level security;
alter table public.qb_challenge_participants enable row level security;
alter table public.qb_payment_transactions enable row level security;

create policy qb_coach_owner on public.qb_coach_messages for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy qb_challenges_read on public.qb_challenges for select to authenticated using (true);
create policy qb_challenges_create on public.qb_challenges for insert to authenticated with check ((select auth.uid()) = creator_id);
create policy qb_challenge_participants_read on public.qb_challenge_participants for select to authenticated using (true);
create policy qb_challenge_participants_join on public.qb_challenge_participants for insert to authenticated with check ((select auth.uid()) = user_id);
create policy qb_payments_owner_read on public.qb_payment_transactions for select to authenticated using ((select auth.uid()) = user_id);

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
