-- Participant-only in-app audio/video calling and WebRTC signaling.

create table if not exists public.qb_calls (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null references public.qb_profiles(id) on delete cascade,
  callee_id uuid not null references public.qb_profiles(id) on delete cascade,
  mode text not null check (mode in ('audio', 'video')),
  status text not null default 'ringing' check (status in ('ringing', 'accepted', 'declined', 'ended', 'missed')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  check (caller_id <> callee_id)
);

create table if not exists public.qb_call_signals (
  id bigint generated always as identity primary key,
  call_id uuid not null references public.qb_calls(id) on delete cascade,
  sender_id uuid not null references public.qb_profiles(id) on delete cascade,
  recipient_id uuid not null references public.qb_profiles(id) on delete cascade,
  kind text not null check (kind in ('offer', 'answer', 'ice')),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create index if not exists qb_calls_callee_status_created_idx
  on public.qb_calls(callee_id, status, created_at desc);
create index if not exists qb_calls_caller_created_idx
  on public.qb_calls(caller_id, created_at desc);
create index if not exists qb_call_signals_call_id_idx
  on public.qb_call_signals(call_id, id);

alter table public.qb_calls enable row level security;
alter table public.qb_call_signals enable row level security;

drop policy if exists qb_calls_participant_read on public.qb_calls;
create policy qb_calls_participant_read on public.qb_calls
  for select to authenticated
  using ((select auth.uid()) in (caller_id, callee_id));

drop policy if exists qb_calls_caller_insert on public.qb_calls;
create policy qb_calls_caller_insert on public.qb_calls
  for insert to authenticated
  with check (
    (select auth.uid()) = caller_id
    and exists (
      select 1 from public.qb_friendships friendship
      where (friendship.user_id = caller_id and friendship.friend_id = callee_id)
         or (friendship.friend_id = caller_id and friendship.user_id = callee_id)
    )
    and not exists (
      select 1 from public.qb_blocks block
      where (block.blocker_id = caller_id and block.blocked_id = callee_id)
         or (block.blocker_id = callee_id and block.blocked_id = caller_id)
    )
  );

drop policy if exists qb_calls_participant_update on public.qb_calls;

drop policy if exists qb_call_signals_participant_read on public.qb_call_signals;
create policy qb_call_signals_participant_read on public.qb_call_signals
  for select to authenticated
  using (
    (select auth.uid()) in (sender_id, recipient_id)
    and exists (
      select 1 from public.qb_calls call
      where call.id = call_id
        and (select auth.uid()) in (call.caller_id, call.callee_id)
    )
  );

drop policy if exists qb_call_signals_sender_insert on public.qb_call_signals;
create policy qb_call_signals_sender_insert on public.qb_call_signals
  for insert to authenticated
  with check (
    (select auth.uid()) = sender_id
    and exists (
      select 1 from public.qb_calls call
      where call.id = call_id
        and sender_id in (call.caller_id, call.callee_id)
        and recipient_id in (call.caller_id, call.callee_id)
        and sender_id <> recipient_id
    )
  );

create or replace function public.qb_transition_call(p_call_id uuid, p_action text)
returns public.qb_calls
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  current_call public.qb_calls;
begin
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_action not in ('accept', 'decline', 'end') then raise exception 'Invalid call action' using errcode = '22023'; end if;

  select * into current_call from public.qb_calls where id = p_call_id for update;
  if not found then raise exception 'Call not found' using errcode = 'P0002'; end if;
  if actor not in (current_call.caller_id, current_call.callee_id) then raise exception 'Not a participant' using errcode = '42501'; end if;
  if p_action in ('accept', 'decline') and (actor <> current_call.callee_id or current_call.status <> 'ringing') then
    raise exception 'Invalid call state' using errcode = 'P0001';
  end if;
  if p_action = 'end' and current_call.status not in ('ringing', 'accepted') then
    raise exception 'Invalid call state' using errcode = 'P0001';
  end if;

  update public.qb_calls
  set status = case p_action when 'accept' then 'accepted' when 'decline' then 'declined' else 'ended' end,
      answered_at = case when p_action = 'accept' then now() else answered_at end,
      ended_at = case when p_action in ('decline', 'end') then now() else ended_at end
  where id = p_call_id
  returning * into current_call;
  return current_call;
end;
$$;

revoke all on function public.qb_transition_call(uuid, text) from public, anon;
grant execute on function public.qb_transition_call(uuid, text) to authenticated;
grant select, insert on public.qb_calls to authenticated;
grant select, insert on public.qb_call_signals to authenticated;
grant usage, select on sequence public.qb_call_signals_id_seq to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'qb_calls'
  ) then
    alter publication supabase_realtime add table public.qb_calls;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'qb_call_signals'
  ) then
    alter publication supabase_realtime add table public.qb_call_signals;
  end if;
end;
$$;
