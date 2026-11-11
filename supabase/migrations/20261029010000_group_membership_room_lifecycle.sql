-- Upserts may set key columns to their existing values. Reject identity changes
-- without breaking owner repairs or room presence re-entry.
create function private.qb_keep_group_membership_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.group_id is distinct from old.group_id
     or new.user_id is distinct from old.user_id then
    raise exception 'Group membership identity cannot change';
  end if;
  return new;
end;
$$;

create trigger qb_group_members_keep_identity
before update on public.qb_group_members
for each row execute function private.qb_keep_group_membership_identity();

-- Hosts may end a room, but cannot move it to another group or replace its host.
revoke update on public.qb_group_rooms from authenticated;
grant update (status, ended_at) on public.qb_group_rooms to authenticated;

drop policy if exists qb_group_rooms_host_update on public.qb_group_rooms;
create policy qb_group_rooms_host_update on public.qb_group_rooms
for update to authenticated
using (host_id = (select auth.uid()) and status = 'live')
with check (host_id = (select auth.uid()) and status = 'ended' and ended_at is not null);

create function private.qb_keep_room_participant_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.room_id is distinct from old.room_id
     or new.user_id is distinct from old.user_id then
    raise exception 'Room participant identity cannot change';
  end if;
  return new;
end;
$$;

create trigger qb_group_room_participants_keep_identity
before update on public.qb_group_room_participants
for each row execute function private.qb_keep_room_participant_identity();

drop policy if exists qb_room_participants_self_update on public.qb_group_room_participants;
create policy qb_room_participants_self_update on public.qb_group_room_participants
for update to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.qb_group_rooms room
    where room.id = room_id
      and room.status = 'live'
      and public.qb_is_group_member(room.group_id, (select auth.uid()))
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.qb_group_rooms room
    where room.id = room_id
      and room.status = 'live'
      and public.qb_is_group_member(room.group_id, (select auth.uid()))
  )
);

drop policy if exists qb_room_signals_receive on public.qb_group_room_signals;
create policy qb_room_signals_receive on public.qb_group_room_signals
for select to authenticated
using (
  recipient_id = (select auth.uid())
  and exists (
    select 1 from public.qb_group_rooms room
    where room.id = room_id
      and public.qb_is_group_member(room.group_id, (select auth.uid()))
  )
);

create or replace function private.qb_close_room_presence_after_group_leave()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.qb_group_room_signals signal
    using public.qb_group_rooms room
   where signal.room_id = room.id
     and room.group_id = old.group_id
     and (signal.sender_id = old.user_id or signal.recipient_id = old.user_id);

  update public.qb_group_rooms
     set status = 'ended', ended_at = now()
   where group_id = old.group_id
     and host_id = old.user_id
     and status = 'live';

  update public.qb_group_room_participants participant
     set left_at = now()
    from public.qb_group_rooms room
   where participant.room_id = room.id
     and room.group_id = old.group_id
     and participant.user_id = old.user_id
     and participant.left_at is null;
  return old;
end;
$$;

revoke all on function private.qb_close_room_presence_after_group_leave() from public, anon, authenticated;

create trigger qb_group_members_close_room_presence
after delete on public.qb_group_members
for each row execute function private.qb_close_room_presence_after_group_leave();
