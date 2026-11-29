-- M9 quests: which rewards a player has claimed (server-only).

alter table public.players add column quest_claims text[] not null default '{}';

-- Records a claim; false if it was already there.
create or replace function public.claim_quest(p uuid, quest text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update players set quest_claims = quest_claims || quest where id = p and not (quest = any(quest_claims));
  return found;
end $$;

revoke execute on function public.claim_quest(uuid, text) from public, anon, authenticated;
