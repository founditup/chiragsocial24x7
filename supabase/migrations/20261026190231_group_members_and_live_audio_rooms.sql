-- Group invitations and small in-app WebRTC audio rooms.
-- WebRTC media remains peer-to-peer; only room presence and signaling live here.

create or replace function public.qb_is_group_member(p_group_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.qb_group_members
    where group_id = p_group_id and user_id = p_user_id
  );
$$;

create or replace function public.qb_are_friends(p_first uuid, p_second uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.qb_friendships
    where user_id = least(p_first, p_second)
      and friend_id = greatest(p_first, p_second)
  ) and not exists (
    select 1 from public.qb_blocks
    where (blocker_id = p_first and blocked_id = p_second)
       or (blocker_id = p_second and blocked_id = p_first)
  );
$$;

revoke all on function public.qb_is_group_member(uuid, uuid) from public, anon;
revoke all on function public.qb_are_friends(uuid, uuid) from public, anon;
grant execute on function public.qb_is_group_member(uuid, uuid) to authenticated;
grant execute on function public.qb_are_friends(uuid, uuid) to authenticated;

create policy qb_members_invite_friend
on public.qb_group_members
for insert
to authenticated
with check (
  role = 'member'
  and public.qb_is_group_member(group_id, (select auth.uid()))
  and public.qb_are_friends((select auth.uid()), user_id)
);

create table public.qb_group_rooms (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.qb_groups(id) on delete cascade,
  host_id uuid not null references public.qb_profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  status text not null default 'live' check (status in ('live', 'ended')),
  created_at timestamptz not null default now(),
  ended_at timestamptz
);

create unique index qb_group_rooms_one_live_per_group
on public.qb_group_rooms(group_id)
where status = 'live';
create index qb_group_rooms_recent on public.qb_group_rooms(group_id, created_at desc);

create table public.qb_group_room_participants (
  room_id uuid not null references public.qb_group_rooms(id) on delete cascade,
  user_id uuid not null references public.qb_profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  muted boolean not null default false,
  primary key (room_id, user_id)
);
create index qb_group_room_participants_active
on public.qb_group_room_participants(room_id, joined_at)
where left_at is null;

create table public.qb_group_room_signals (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.qb_group_rooms(id) on delete cascade,
  sender_id uuid not null references public.qb_profiles(id) on delete cascade,
  recipient_id uuid not null references public.qb_profiles(id) on delete cascade,
  kind text not null check (kind in ('offer', 'answer', 'ice')),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index qb_group_room_signals_recipient
on public.qb_group_room_signals(room_id, recipient_id, id);

alter table public.qb_group_rooms enable row level security;
alter table public.qb_group_room_participants enable row level security;
alter table public.qb_group_room_signals enable row level security;

create policy qb_group_rooms_read on public.qb_group_rooms
for select to authenticated
using (public.qb_is_group_member(group_id, (select auth.uid())));

create policy qb_group_rooms_start on public.qb_group_rooms
for insert to authenticated
with check (
  host_id = (select auth.uid())
  and public.qb_is_group_member(group_id, (select auth.uid()))
);

create policy qb_group_rooms_host_update on public.qb_group_rooms
for update to authenticated
using (host_id = (select auth.uid()))
with check (host_id = (select auth.uid()));

create policy qb_room_participants_read on public.qb_group_room_participants
for select to authenticated
using (
  exists (
    select 1 from public.qb_group_rooms room
    where room.id = room_id
      and public.qb_is_group_member(room.group_id, (select auth.uid()))
  )
);

create policy qb_room_participants_join on public.qb_group_room_participants
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.qb_group_rooms room
    where room.id = room_id and room.status = 'live'
      and public.qb_is_group_member(room.group_id, (select auth.uid()))
  )
);

create policy qb_room_participants_self_update on public.qb_group_room_participants
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy qb_room_signals_receive on public.qb_group_room_signals
for select to authenticated
using (recipient_id = (select auth.uid()));

create policy qb_room_signals_send on public.qb_group_room_signals
for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and public.qb_is_group_member(
    (select room.group_id from public.qb_group_rooms room where room.id = room_id),
    (select auth.uid())
  )
  and exists (
    select 1 from public.qb_group_room_participants participant
    where participant.room_id = qb_group_room_signals.room_id
      and participant.user_id = recipient_id
      and participant.left_at is null
  )
);

grant select, insert, update on public.qb_group_rooms to authenticated;
grant select, insert, update on public.qb_group_room_participants to authenticated;
grant select, insert on public.qb_group_room_signals to authenticated;
grant usage, select on sequence public.qb_group_room_signals_id_seq to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.qb_group_rooms;
exception when duplicate_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.qb_group_room_participants;
exception when duplicate_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.qb_group_room_signals;
exception when duplicate_object then null;
end $$;
