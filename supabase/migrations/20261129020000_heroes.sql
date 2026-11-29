-- M7 heroes: XP and dual spec on the player (server-only), loadouts on raids.

alter table public.players
  add column xp bigint not null default 0 check (xp >= 0),
  add column dual_spec boolean not null default false;

alter table public.raids add column loadouts jsonb;

drop function public.apply_economy(uuid, bigint, int, int, text, timestamptz, timestamptz, boolean);

create or replace function public.apply_economy(
  p uuid,
  gold_delta bigint default 0,
  crowns_delta int default 0,
  new_heart int default null,
  add_unlock text default null,
  mine_at timestamptz default null,
  shield timestamptz default null,
  mark_imported boolean default null,
  xp_delta bigint default 0,
  set_dual_spec boolean default null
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
    imported = coalesce(mark_imported, imported),
    xp = xp + greatest(0, xp_delta),
    dual_spec = coalesce(set_dual_spec, dual_spec)
  where id = p
  returning * into row;
  if not found then
    raise exception 'no such player';
  end if;
  return row;
end $$;

revoke execute on function public.apply_economy(uuid, bigint, int, int, text, timestamptz, timestamptz, boolean, bigint, boolean) from public, anon, authenticated;
