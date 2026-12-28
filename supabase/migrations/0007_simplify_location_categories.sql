update public.locations
set category = 'saved'
where category in ('visited', 'hold');

alter table public.locations
  drop constraint if exists locations_category_check;

alter table public.locations
  add constraint locations_category_check
  check (category in ('upcoming', 'saved', 'dream'));
