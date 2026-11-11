create index if not exists qb_content_drafts_created_by_idx
  on private.qb_content_drafts (created_by);

create index if not exists qb_user_accessories_accessory_key_idx
  on public.qb_user_accessories (accessory_key);

create index if not exists qb_user_badges_badge_key_idx
  on public.qb_user_badges (badge_key);
