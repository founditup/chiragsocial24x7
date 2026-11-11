-- Let a private progress-photo journey continue for as long as the recovery
-- journey does. Integer storage and a positive-day constraint keep the model
-- bounded by PostgreSQL's native type without imposing a product cutoff.
alter table public.qb_progress_selfies
  alter column journey_day type integer using journey_day::integer;

alter table public.qb_progress_selfies
  drop constraint if exists qb_progress_selfies_journey_day_check;

alter table public.qb_progress_selfies
  add constraint qb_progress_selfies_journey_day_check
  check (journey_day >= 1);
