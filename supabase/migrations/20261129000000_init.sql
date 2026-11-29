-- Rikere enn Kongen: players, castles, friends, raids and reactions.
-- One auth user = one device/household account; it can hold several players.
-- Money, validation and raid results are written only by the edge functions
-- (service role), never directly by clients.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------ helpers

create or replace function public.new_friend_code() returns text
language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text := '';
begin
  for i in 1..6 loop
    code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return code;
end $$;

-- ------------------------------------------------------------ tables

create table public.players (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  profile_type text not null check (profile_type in ('junior', 'standard')),
  class_id text not null default 'knight',
  friend_code text not null unique default public.new_friend_code(),
  gold bigint not null default 0,
  crowns int not null default 0,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index players_account_idx on public.players (account_id);

create table public.castles (
  player_id uuid primary key references public.players(id) on delete cascade,
  data jsonb not null,
  version int not null default 1,
  -- Set by finish-raid when the owner beats their own castle.
  validation jsonb,
  updated_at timestamptz not null default now()
);

create table public.friendships (
  player_id uuid not null references public.players(id) on delete cascade,
  friend_id uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (player_id, friend_id),
  check (player_id <> friend_id)
);
create index friendships_friend_idx on public.friendships (friend_id);

create table public.raids (
  id uuid primary key default gen_random_uuid(),
  attacker_id uuid not null references public.players(id) on delete cascade,
  -- null for AI castles
  owner_id uuid references public.players(id) on delete set null,
  ai_key text,
  mode text not null check (mode in ('raid', 'validate')),
  castle_snapshot jsonb not null,
  seed bigint not null,
  profile_type text not null,
  class_id text not null,
  status text not null default 'started' check (status in ('started', 'finished', 'abandoned', 'rejected')),
  outcome jsonb,
  stars int,
  gold int not null default 0,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index raids_attacker_idx on public.raids (attacker_id, started_at desc);
create index raids_owner_idx on public.raids (owner_id, started_at desc);

create table public.reactions (
  id bigint generated always as identity primary key,
  raid_id uuid not null references public.raids(id) on delete cascade,
  from_player uuid not null references public.players(id) on delete cascade,
  -- Preset emoji and phrases only: no free text, so it's safe for kids.
  emoji text not null check (emoji in ('😂', '😮', '😡', '👑', '💩', '🔥', '🛡️', '👏')),
  phrase smallint check (phrase between 0 and 31),
  created_at timestamptz not null default now(),
  unique (raid_id, from_player)
);

-- ------------------------------------------------------------ access helpers

create or replace function public.my_player_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from players where account_id = auth.uid()
$$;

-- Players on my account, and friends of any of them.
create or replace function public.can_see_player(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from players where id = p and account_id = auth.uid())
      or exists (
        select 1 from friendships f join players me on me.id = f.player_id
        where me.account_id = auth.uid() and f.friend_id = p
      )
$$;

-- ------------------------------------------------------------ row level security

alter table public.players enable row level security;
alter table public.castles enable row level security;
alter table public.friendships enable row level security;
alter table public.raids enable row level security;
alter table public.reactions enable row level security;

create policy players_select on public.players for select using (public.can_see_player(id));
create policy players_insert on public.players for insert with check (account_id = auth.uid());
create policy players_update on public.players for update using (account_id = auth.uid()) with check (account_id = auth.uid());
create policy players_delete on public.players for delete using (account_id = auth.uid());

create policy castles_select on public.castles for select using (public.can_see_player(player_id));
create policy castles_insert on public.castles for insert with check (player_id in (select public.my_player_ids()));
create policy castles_update on public.castles for update using (player_id in (select public.my_player_ids()));

create policy friendships_select on public.friendships for select
  using (player_id in (select public.my_player_ids()) or friend_id in (select public.my_player_ids()));

create policy raids_select on public.raids for select
  using (attacker_id in (select public.my_player_ids()) or owner_id in (select public.my_player_ids()));

create policy reactions_select on public.reactions for select
  using (exists (select 1 from public.raids r where r.id = raid_id
                 and (r.attacker_id in (select public.my_player_ids()) or r.owner_id in (select public.my_player_ids()))));
create policy reactions_insert on public.reactions for insert
  with check (from_player in (select public.my_player_ids())
              and exists (select 1 from public.raids r where r.id = raid_id
                          and (r.owner_id = from_player or r.attacker_id = from_player)));

-- Clients may only touch harmless columns. Gold, crowns and validation are server-only.
revoke insert, update on public.players from anon, authenticated;
grant insert (name, profile_type, class_id) on public.players to authenticated;
grant update (name, profile_type, class_id, meta) on public.players to authenticated;
revoke insert, update on public.castles from anon, authenticated;
grant insert (player_id, data, version) on public.castles to authenticated;
grant update (data, version, updated_at) on public.castles to authenticated;
revoke insert, update, delete on public.raids from anon, authenticated;
revoke insert, update, delete on public.friendships from anon, authenticated;

-- ------------------------------------------------------------ friends

create or replace function public.add_friend(my_player uuid, code text)
returns table (id uuid, name text)
language plpgsql security definer set search_path = public as $$
declare
  friend players%rowtype;
begin
  if not exists (select 1 from players where players.id = my_player and account_id = auth.uid()) then
    raise exception 'not your player';
  end if;
  select * into friend from players where friend_code = upper(trim(code));
  if not found then
    raise exception 'unknown code';
  end if;
  if friend.id = my_player then
    raise exception 'that is you';
  end if;
  insert into friendships (player_id, friend_id) values (my_player, friend.id), (friend.id, my_player)
  on conflict do nothing;
  return query select friend.id, friend.name;
end $$;

create or replace function public.remove_friend(my_player uuid, friend uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from players where players.id = my_player and account_id = auth.uid()) then
    raise exception 'not your player';
  end if;
  delete from friendships where (player_id = my_player and friend_id = friend) or (player_id = friend and friend_id = my_player);
end $$;

-- Castles I can raid: friends' and the other players on my account.
create or replace function public.list_targets(my_player uuid)
returns table (player_id uuid, name text, data jsonb, version int, validation jsonb, family boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from players where players.id = my_player and account_id = auth.uid()) then
    raise exception 'not your player';
  end if;
  return query
    select p.id, p.name, c.data, c.version, c.validation, p.account_id = auth.uid()
    from players p join castles c on c.player_id = p.id
    where p.id <> my_player
      and c.validation is not null
      and (p.account_id = auth.uid()
           or exists (select 1 from friendships f where f.player_id = my_player and f.friend_id = p.id));
end $$;

grant execute on function public.add_friend(uuid, text) to authenticated;
grant execute on function public.remove_friend(uuid, uuid) to authenticated;
grant execute on function public.list_targets(uuid) to authenticated;
