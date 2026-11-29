-- M8 town: materials, weapon plans, smithy, an item ledger, and the
-- wandering merchant's sales. All written by the edge functions only.

alter table public.players
  add column materials jsonb not null default '{}'::jsonb,
  add column plans text[] not null default '{}',
  add column smithy_level int not null default 1 check (smithy_level between 1 and 5),
  add column forge_counter int not null default 0;

alter table public.raids add column merchant_bought text[] not null default '{}';

-- Every item the server has handed out (loot, forged, bought). Selling and
-- forging only work on items in here.
create table public.player_items (
  player_id uuid not null references public.players(id) on delete cascade,
  uid text not null,
  item jsonb not null,
  created_at timestamptz not null default now(),
  primary key (player_id, uid)
);

alter table public.player_items enable row level security;
create policy player_items_select on public.player_items for select using (player_id in (select public.my_player_ids()));
revoke insert, update, delete on public.player_items from anon, authenticated;

-- Atomic town change: fails without changes if gold or a material would go negative.
create or replace function public.apply_town(
  p uuid,
  gold_delta bigint default 0,
  materials_delta jsonb default '{}'::jsonb,
  add_plan text default null,
  new_smithy int default null,
  bump_forge boolean default false
) returns public.players
language plpgsql security definer set search_path = public as $$
declare
  row players%rowtype;
  merged jsonb;
  k text;
  v int;
begin
  select * into row from players where id = p for update;
  if not found then
    raise exception 'no such player';
  end if;
  merged := row.materials;
  for k, v in select key, value::int from jsonb_each_text(materials_delta) loop
    merged := jsonb_set(merged, array[k], to_jsonb(coalesce((merged ->> k)::int, 0) + v));
    if (merged ->> k)::int < 0 then
      raise exception 'not enough %', k using errcode = 'check_violation';
    end if;
  end loop;
  update players set
    gold = gold + gold_delta,
    materials = merged,
    plans = case when add_plan is null or add_plan = any(plans) then plans else plans || add_plan end,
    smithy_level = coalesce(new_smithy, smithy_level),
    forge_counter = forge_counter + case when bump_forge then 1 else 0 end
  where id = p
  returning * into row;
  return row;
end $$;

revoke execute on function public.apply_town(uuid, bigint, jsonb, text, int, boolean) from public, anon, authenticated;

-- Marks a merchant offer as bought; false if it already was.
create or replace function public.mark_merchant_bought(raid uuid, offer text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update raids set merchant_bought = merchant_bought || offer where id = raid and not (offer = any(merchant_bought));
  return found;
end $$;

revoke execute on function public.mark_merchant_bought(uuid, text) from public, anon, authenticated;
