-- Run ONLY against a disposable database where the candidate functions exist.
-- No production fixture writes. Read-only extractor checks.
begin;
do $$
declare d record;
begin
 select * into d from private.remembrance_extract_online_2026(jsonb_build_object('result',jsonb_build_object('reward',jsonb_build_object('activityResults',jsonb_build_array(
  jsonb_build_object('activity',jsonb_build_object('kind','mining'),'reward',jsonb_build_object('items',jsonb_build_array(jsonb_build_object('itemId','FROSTIRON','quantity',7),jsonb_build_object('itemId','GEM_DUST','quantity',4)))),
  jsonb_build_object('activity',jsonb_build_object('kind','woodcutting'),'reward',jsonb_build_object('items',jsonb_build_array(jsonb_build_object('itemId','DUNEWOOD','quantity',6)))),
  jsonb_build_object('activity',jsonb_build_object('kind','fishing'),'reward',jsonb_build_object('items',jsonb_build_array(jsonb_build_object('itemId','CROWN_CARP','quantity',5),jsonb_build_object('itemId','FROSTFALL_CHRISTMAS_LIGHTS_2026','quantity',99)))),
  jsonb_build_object('activity',jsonb_build_object('kind','herbalism'),'reward',jsonb_build_object('items',jsonb_build_array(jsonb_build_object('itemId','WINTERMINT','quantity',3),jsonb_build_object('itemId','DEWLEAF','quantity',-1)))),
  jsonb_build_object('activity',jsonb_build_object('kind','combat'),'reward',jsonb_build_object('kills',11))
 ))))));
 if (d.monsters,d.ore,d.wood,d.fish,d.herbs) is distinct from (11::bigint,7::bigint,6::bigint,5::bigint,3::bigint) then raise exception 'incorrect segmented settlement';end if;

 select * into d from private.remembrance_extract_online_2026('{"result":{"activity":{"kind":"mining"},"reward":{"activityResults":[],"items":[{"itemId":"COPPER_ORE","quantity":12}]}}}'::jsonb);
 if d.ore<>12 then raise exception 'incorrect empty segment fallback';end if;

 select * into d from private.remembrance_extract_online_2026('{"result":{"state":{"activity":{"kind":"mining"}},"reward":{"items":[{"itemId":"COPPER_ORE","quantity":12}]}}}'::jsonb);
 if d.ore<>0 then raise exception 'misattributed next activity';end if;

 select * into d from private.remembrance_extract_online_2026('{"result":{"activity":{"kind":"fishing"},"reward":{"items":[{"itemId":"SILVERFIN","quantity":-1},{"itemId":"SILVERFIN","quantity":"abc"},{"itemId":"SILVERFIN","quantity":1.5},{"itemId":"UNKNOWN_FISH","quantity":8}]}}}'::jsonb);
 if d.fish<>0 then raise exception 'invalid resource counted';end if;
 select * into d from private.remembrance_extract_online_2026('{}'::jsonb);
 if d.monsters+d.ore+d.wood+d.fish+d.herbs<>0 then raise exception 'empty response counted';end if;
end $$;

-- Separate two-session fixture is mandatory before release:
-- A: insert unique pre-cutoff receipt and hold transaction.
-- B: finalize after cutoff; verify B waits for A and includes exactly one row.
-- Insert a post-cutoff receipt (including one with an earlier created_at); verify
-- no new ledger row. Repeat finalizer and verify identical snapshot rows.
-- Verify denied EXECUTE and SELECT for anon/authenticated/service_role; test
-- account deletion cascade, rollback, retry, receipt pruning and peak write load.
rollback;
