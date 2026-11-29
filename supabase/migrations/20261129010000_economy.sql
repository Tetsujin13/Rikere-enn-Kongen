-- M6 economy: heart level, unlocks, mine, shields, crowns, leaderboard.
-- All of it is written by the edge functions only (service role).

alter table public.players
  add column heart_level int not null default 1 check (heart_level between 1 and 5),
  add column unlocks text[] not null default array['snotling', 'troll_chieftain', 'spikes', 'barricade'],
  add column mine_collected_at timestamptz not null default now(),
  add column shield_until timestamptz,
  add column imported boolean not null default false;

alter table public.players add constraint players_gold_nonnegative check (gold >= 0);
alter table public.players add constraint players_crowns_nonnegative check (crowns >= 0);

create index raids_ai_idx on public.raids (attacker_id, ai_key) where ai_key is not null;

-- Atomic economy change. Fails (and changes nothing) if gold would go below zero.
create or replace function public.apply_economy(
  p uuid,
  gold_delta bigint default 0,
  crowns_delta int default 0,
  new_heart int default null,
  add_unlock text default null,
  mine_at timestamptz default null,
  shield timestamptz default null,
  mark_imported boolean default null
) returns public.players
language plpgsql security definer set search_path = public as $$
declare
  row players%rowtype;
begin
  update players set
    gold = gold + gold_delta,
    crowns = greatest(0, crowns + crowns_delta),
    heart_level = coalesce(new_heart, heart_level),
    unlocks = case when add_unlock is null or add_unlock = any(unlocks) then unlocks else unlocks || add_unlock end,
    mine_collected_at = coalesce(mine_at, mine_collected_at),
    shield_until = coalesce(shield, shield_until),
    imported = coalesce(mark_imported, imported)
  where id = p
  returning * into row;
  if not found then
    raise exception 'no such player';
  end if;
  return row;
end $$;

revoke execute on function public.apply_economy(uuid, bigint, int, int, text, timestamptz, timestamptz, boolean) from public, anon, authenticated;

-- Crowns among me, my friends and the players on my account.
create or replace function public.leaderboard(my_player uuid)
returns table (player_id uuid, name text, crowns int, heart_level int, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from players where players.id = my_player and account_id = auth.uid()) then
    raise exception 'not your player';
  end if;
  return query
    select p.id, p.name, p.crowns, p.heart_level, p.id = my_player
    from players p
    where p.id = my_player
       or p.account_id = auth.uid()
       or exists (select 1 from friendships f where f.player_id = my_player and f.friend_id = p.id)
    order by p.crowns desc, p.name
    limit 50;
end $$;

grant execute on function public.leaderboard(uuid) to authenticated;
