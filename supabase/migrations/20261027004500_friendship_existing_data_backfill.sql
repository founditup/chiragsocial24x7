-- Repair social records created before the reliable acceptance and notification
-- policies were installed.
insert into public.qb_friendships (user_id, friend_id)
select least(request.from_id, request.to_id), greatest(request.from_id, request.to_id)
from public.qb_friend_requests request
where request.status = 'accepted'
  and request.from_id <> request.to_id
on conflict (user_id, friend_id) do nothing;

insert into public.qb_notifications (user_id, actor_id, type, body, reference_id)
select request.to_id, request.from_id, 'friend_request',
  coalesce(profile.display_name, 'Someone') || ' sent you a friend request', request.id
from public.qb_friend_requests request
left join public.qb_profiles profile on profile.id = request.from_id
where request.status = 'pending'
  and not exists (
    select 1 from public.qb_notifications notification
    where notification.user_id = request.to_id
      and notification.type = 'friend_request'
      and notification.reference_id = request.id
  );
