-- SDP and ICE payloads are transport data, not chat history. Remove them as
-- soon as a room ends and close any presence rows still marked active.
create or replace function public.qb_cleanup_ended_group_room()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'live' and new.status = 'ended' then
    delete from public.qb_group_room_signals where room_id = new.id;
    update public.qb_group_room_participants
      set left_at = coalesce(left_at, now())
      where room_id = new.id and left_at is null;
  end if;
  return new;
end;
$$;

revoke all on function public.qb_cleanup_ended_group_room() from public, anon, authenticated;

create trigger qb_group_room_cleanup_after_end
after update of status on public.qb_group_rooms
for each row execute function public.qb_cleanup_ended_group_room();
