-- M23: groups. A leader invites friends; members who joined and handed in
-- their hero come along on the leader's raid. All writes go through the
-- `party` edge function (service role); players can only read their own groups.

create table public.parties (
  id uuid primary key default gen_random_uuid(),
  leader_id uuid not null references public.players(id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);
create index parties_leader_idx on public.parties (leader_id) where status = 'open';

create table public.party_members (
  party_id uuid not null references public.parties(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  status text not null check (status in ('invited', 'joined')),
  slot int not null check (slot between 0 and 4),
  hero jsonb,
  joined_at timestamptz not null default now(),
  primary key (party_id, player_id),
  unique (party_id, slot)
);
create index party_members_player_idx on public.party_members (player_id);

-- The rest of the group on a raid (heroes 1..4 as the server built them).
alter table public.raids add column party jsonb;

alter table public.parties enable row level security;
alter table public.party_members enable row level security;

-- Security definer, so the policies below don't query party_members through its own policy.
create or replace function public.my_party_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select party_id from public.party_members where player_id in (select public.my_player_ids())
$$;

create policy parties_select on public.parties for select using (id in (select public.my_party_ids()));
create policy party_members_select on public.party_members for select using (party_id in (select public.my_party_ids()));
