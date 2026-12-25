-- Already applied in production as version 20261225101641. This is the exact SQL recorded there
-- (supabase_migrations.schema_migrations), added so that the repository matches production.
-- A bought or comped Luxe set (Sakura Enchantment, Stormforged Sovereign) must stay.
--
-- profile_cosmetic_grant_server_v1 wrote the pieces into the save only. The gameplay function and the
-- commit functions rebuild every Luxe background, border, portrait and title from
-- private.ultra_luxe_collection_grants_v1, so the first save after a purchase took them away again.
-- The grant now records that ownership in the same transaction. The eight standard sets have no such
-- table: their pieces are ordinary entries of the save and are never rebuilt.
do $patch$
declare
 f regprocedure:='public.profile_cosmetic_grant_server_v1(uuid,text,text,text)'::regprocedure;
 d text:=replace(pg_get_functiondef(f),chr(13),'');
 anchor text:=E'  select * into g\n  from public.online_game_states\n';
begin
 if position('set_ultra_luxe_grant_server_v1' in d)>0 or (length(d)-length(replace(d,anchor,'')))/length(anchor)<>1 then
  raise exception 'LUXE_PURCHASE_GRANT_DRIFT';
 end if;
 -- Before the save is locked, like the commit functions: the other order could deadlock with a running save.
 -- After the replay check: the app repeats old receipts every minute, and that may not undo a revoke.
 execute replace(d,anchor,$new$  if p_sku in ('profile_cosmetic_sakura_luxe_set_v1','profile_cosmetic_stormforged_luxe_set_v1') then
    perform public.set_ultra_luxe_grant_server_v1(p_account_id,
      case p_sku when 'profile_cosmetic_sakura_luxe_set_v1' then 'ascendant-sakura-enchantment' else 'ascendant-stormforged-sovereign' end,
      true,'Set grant: '||p_source);
  end if;

$new$||anchor);
 if has_function_privilege('authenticated',f,'EXECUTE') or has_function_privilege('anon',f,'EXECUTE')
  or not has_function_privilege('service_role',f,'EXECUTE') then raise exception 'LUXE_PURCHASE_GRANT_ACL';end if;
end $patch$;

-- Buyers from before this fix. A set somebody took away on purpose (a revoked row) stays away.
do $backfill$
declare r record;
begin
 for r in
  select distinct p.account_id,c.collection_id
  from private.google_play_purchases_v1 p
  join (values ('profile_cosmetic_sakura_luxe_set_v1','ascendant-sakura-enchantment'),
               ('profile_cosmetic_stormforged_luxe_set_v1','ascendant-stormforged-sovereign')) c(sku,collection_id) on c.sku=p.product_id
  where p.entitlement_active
   and exists(select 1 from private.profile_cosmetic_grant_receipts_v1 x where x.account_id=p.account_id and x.sku=p.product_id)
   and not exists(select 1 from private.ultra_luxe_collection_grants_v1 g where g.account_id=p.account_id and g.collection_id=c.collection_id)
  order by 1,2
 loop
  perform public.set_ultra_luxe_grant_server_v1(r.account_id,r.collection_id,true,'Bought before purchases recorded ownership');
 end loop;
end $backfill$;
