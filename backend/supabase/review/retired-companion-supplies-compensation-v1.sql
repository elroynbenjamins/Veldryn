-- REVIEW / staging rehearsal only. Do not apply before both gameplay Edge
-- bundles no longer issue SUPPLIES. After successful rehearsal and source
-- deployment, promote this transaction into a separate release migration.
-- Same account lock and revision fence as authoritative gameplay. Shared
-- Bank Gold has no separate character-wallet projection.
begin;
do $$
declare
 release_cleared constant boolean := false;
 a uuid;
 g public.online_game_states%rowtype;
 quantity numeric;
 bank_gold numeric;
 next_gold numeric;
 q jsonb;
 b jsonb;
 converted_accounts bigint := 0;
 converted_supplies numeric := 0;
begin
 if not release_cleared then raise exception 'companion_supply_retirement_review_only'; end if;
 for a in select account_id from public.online_game_states
  where state#>'{account,companionMaterials,SUPPLIES}' is not null
  order by account_id
 loop
  perform pg_advisory_xact_lock(hashtextextended('party-account:'||a::text,0));
  select * into strict g from public.online_game_states where account_id=a for update;
  q:=g.state#>'{account,companionMaterials,SUPPLIES}';
  if q is null then continue; end if; -- a gameplay commit may already have converted it
  if jsonb_typeof(q) is distinct from 'number' then raise exception 'invalid_companion_supply_quantity'; end if;
  quantity:=(q#>>'{}')::numeric;
  if quantity<0 or trunc(quantity)<>quantity or quantity>9007199254740991 then raise exception 'invalid_companion_supply_quantity'; end if;
  if jsonb_typeof(g.state->'bank') is distinct from 'object' then raise exception 'invalid_shared_bank'; end if;
  b:=g.state#>'{bank,gold}';
  -- Match the canonical save normalizer: missing Gold is legacy zero; explicit JSON null is invalid.
  if b is not null and jsonb_typeof(b) is distinct from 'number' then raise exception 'invalid_shared_bank_gold'; end if;
  bank_gold:=coalesce((b#>>'{}')::numeric,0);
  if bank_gold<0 or trunc(bank_gold)<>bank_gold or bank_gold>9007199254740991 then raise exception 'invalid_shared_bank_gold'; end if;
  next_gold:=bank_gold+quantity*50;
  if next_gold>9007199254740991 then raise exception 'companion_supply_gold_overflow'; end if;
  update public.online_game_states
   set state=jsonb_set(state#-'{account,companionMaterials,SUPPLIES}','{bank,gold}',to_jsonb(next_gold::bigint)),
       revision=revision+1,updated_at=now()
   where account_id=a and revision=g.revision;
  if not found then raise exception 'stale_state'; end if;
  converted_accounts:=converted_accounts+1;
  converted_supplies:=converted_supplies+quantity;
 end loop;
 if exists(select 1 from public.online_game_states where state#>'{account,companionMaterials,SUPPLIES}' is not null) then
  raise exception 'companion_supply_retirement_incomplete';
 end if;
 raise notice 'Companion supply compensation: accounts %, supplies %, Bank Gold %',converted_accounts,converted_supplies,converted_supplies*50;
end $$;
rollback;
