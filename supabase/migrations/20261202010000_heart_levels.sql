-- M14: the castle heart now goes to level 10.
alter table public.players drop constraint if exists players_heart_level_check;
alter table public.players add constraint players_heart_level_check check (heart_level between 1 and 10);
