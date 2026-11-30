-- RLS checks. Run with supabase/tests/run.sh on a throwaway Postgres.
\set ON_ERROR_STOP on
\pset tuples_only on
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c');

-- Account A creates a player and a castle.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into players (name, profile_type) values ('Anna', 'standard');
insert into castles (player_id, data) select id, '{"name":"Annaborg"}' from players where name = 'Anna';
-- Not allowed: setting gold, or validation.
do $$ begin
  begin
    update players set gold = 999999;
    raise exception 'gold update should fail';
  exception when insufficient_privilege then null; end;
  begin
    update castles set validation = '{}';
    raise exception 'validation update should fail';
  exception when insufficient_privilege then null; end;
end $$;

-- Account B: can't see Anna yet.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
insert into players (name, profile_type) values ('Bo', 'junior');
do $$ begin
  if (select count(*) from players where name = 'Anna') <> 0 then raise exception 'B sees A before friendship'; end if;
  if (select count(*) from castles) <> 0 then raise exception 'B sees castles before friendship'; end if;
end $$;
-- Can't write into Anna's castle or make players on another account.
do $$ begin
  begin
    insert into players (account_id, name, profile_type) values ('00000000-0000-0000-0000-00000000000a', 'Fake', 'standard');
    raise exception 'insert for other account should fail';
  exception when insufficient_privilege or check_violation then null; end;
end $$;
update castles set data = '{"name":"hacked"}';  -- matches 0 rows under RLS

-- Bo adds Anna by friend code.
reset role;
select friend_code as anna_code from players where name = 'Anna' \gset
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select name from add_friend((select id from players where name = 'Bo'), :'anna_code');
do $$ begin
  if (select count(*) from players where name = 'Anna') <> 1 then raise exception 'B should see A after friendship'; end if;
  if (select count(*) from castles) <> 1 then raise exception 'B should see the friend castle row'; end if;
  if (select count(*) from list_targets((select id from players where name = 'Bo'))) <> 0 then raise exception 'unvalidated castle must not be a target'; end if;
end $$;

-- Validation is set by the server (service role); then Anna's castle is a target for Bo.
reset role;
update castles set validation = '{"targetTimeMs": 60000}' where data->>'name' = 'Annaborg';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  if (select count(*) from list_targets((select id from players where name = 'Bo'))) <> 1 then raise exception 'Bo should have 1 target'; end if;
end $$;

-- Account C (stranger) sees nothing and can't use Bo's player.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
do $$ begin
  if (select count(*) from players) <> 0 then raise exception 'C sees players'; end if;
  begin
    perform list_targets((select id from players limit 1));
  exception when others then null; end;
end $$;
do $$ declare bo uuid; begin
  reset role;
  select id into bo from players where name = 'Bo';
  set role authenticated;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
  begin
    perform add_friend(bo, 'AAAAAA');
    raise exception 'C used Bo';
  exception when raise_exception then
    if sqlerrm = 'C used Bo' then raise; end if;
  end;
end $$;

-- Raids and reactions: rows come from the server; owner and attacker can react once.
reset role;
insert into raids (attacker_id, owner_id, mode, castle_snapshot, seed, profile_type, class_id, status, stars)
select b.id, a.id, 'raid', '{}', 1, 'junior', 'hunter', 'finished', 2 from players a, players b where a.name = 'Anna' and b.name = 'Bo';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into reactions (raid_id, from_player, emoji, phrase) select r.id, p.id, '😡', 2 from raids r, players p where p.name = 'Anna';
do $$ begin
  begin
    insert into reactions (raid_id, from_player, emoji) select r.id, p.id, '😂' from raids r, players p where p.name = 'Anna';
    raise exception 'second reaction should fail';
  exception when unique_violation then null; end;
  begin
    insert into reactions (raid_id, from_player, emoji) select r.id, p.id, '🤬' from raids r, players p where p.name = 'Anna';
    raise exception 'free emoji should fail';
  exception when check_violation then null; end;
  begin
    insert into raids (attacker_id, mode, castle_snapshot, seed, profile_type, class_id) select id, 'raid', '{}', 1, 'standard', 'warrior' from players where name = 'Anna';
    raise exception 'client raid insert should fail';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
do $$ begin
  if (select count(*) from raids) <> 0 or (select count(*) from reactions) <> 0 then raise exception 'C sees raids'; end if;
end $$;
-- Economy: clients can't touch it, the server function can; gold never goes negative.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ begin
  begin
    update players set heart_level = 5;
    raise exception 'heart update should fail';
  exception when insufficient_privilege then null; end;
  begin
    update players set xp = 99999;
    raise exception 'xp update should fail';
  exception when insufficient_privilege then null; end;
  begin
    perform apply_economy((select id from players where name = 'Anna'), 1000);
    raise exception 'client apply_economy should fail';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select gold from apply_economy((select id from players where name = 'Anna'), 500, 3, 2, 'troll');
select xp from apply_economy((select id from players where name = 'Anna'), xp_delta => 120, set_dual_spec => true);
do $$ begin
  if (select xp from players where name = 'Anna') <> 120 or not (select dual_spec from players where name = 'Anna') then raise exception 'xp/dual spec not applied'; end if;
end $$;
do $$ begin
  begin
    perform apply_economy((select id from players where name = 'Anna'), -501);
    raise exception 'negative gold should fail';
  exception when check_violation then null; end;
  if (select gold from players where name = 'Anna') <> 500 then raise exception 'gold changed by failed apply'; end if;
  if not (select 'troll' = any(unlocks) from players where name = 'Anna') then raise exception 'unlock missing'; end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  if (select count(*) from leaderboard((select id from players where name = 'Bo'))) <> 2 then raise exception 'leaderboard should have Bo and Anna'; end if;
  if (select name from leaderboard((select id from players where name = 'Bo')) limit 1) <> 'Anna' then raise exception 'Anna should lead with 3 crowns'; end if;
end $$;
-- Town: materials can't go negative, merchant offers sell once, clients can't touch the ledger.
reset role;
select smithy_level from apply_town((select id from players where name = 'Anna'), 0, '{"snot": 3}'::jsonb, 'k_flame', 2, true);
do $$ begin
  begin
    perform apply_town((select id from players where name = 'Anna'), 0, '{"snot": -4}'::jsonb);
    raise exception 'negative material should fail';
  exception when check_violation then null; end;
  if ((select materials ->> 'snot' from players where name = 'Anna')::int) <> 3 then raise exception 'materials changed by failed apply'; end if;
  if not mark_merchant_bought((select id from raids limit 1), 'plan') then raise exception 'first buy should work'; end if;
  if mark_merchant_bought((select id from raids limit 1), 'plan') then raise exception 'second buy should fail'; end if;
end $$;
insert into player_items (player_id, uid, item) select id, 'i1', '{}' from players where name = 'Anna';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ begin
  if (select count(*) from player_items) <> 1 then raise exception 'owner should see own items'; end if;
  begin
    insert into player_items (player_id, uid, item) select id, 'fake', '{}' from players where name = 'Anna';
    raise exception 'client ledger insert should fail';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  if (select count(*) from player_items) <> 0 then raise exception 'B sees A items'; end if;
end $$;
reset role;
do $$ begin
  if not claim_quest((select id from players where name = 'Anna'), 's:s1') then raise exception 'first claim should work'; end if;
  if claim_quest((select id from players where name = 'Anna'), 's:s1') then raise exception 'second claim should fail'; end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
do $$ begin
  begin
    update players set quest_claims = '{}';
    raise exception 'client claims update should fail';
  exception when insufficient_privilege then null; end;
  begin
    perform claim_quest((select id from players where name = 'Anna'), 's:s2');
    raise exception 'client claim_quest should fail';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'RLS OK' as result;
