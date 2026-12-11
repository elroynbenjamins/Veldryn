-- Draft: register using the pinned Supabase CLI and rehearse before production.
-- Preserve the existing purchase SKU and account ownership ID for the male replacement.
-- New female offer uses the same server-authoritative price, membership, one-time
-- purchase transaction, ledger and entitlement delivery as the existing portrait.
begin;
do $$
begin
 if not exists(select 1 from public.guild_shop_reward_catalogue
 where item_id='icon_guild' and category='profile_icon' and required_guild_level=4
 and token_cost=1000 and account_field='unlockedProfileIconIds'
 and reward_id='guild:stormwatch-crest') then
  raise exception 'guildmaster_male_source_catalogue_drift';
 end if;
 if exists(select 1 from public.guild_shop_reward_catalogue where item_id='icon_guild_female'
 and (category,required_guild_level,token_cost,account_field,reward_id) is distinct from
 ('profile_icon',4,1000::bigint,'unlockedProfileIconIds','guild:guildmaster-female')) then
  raise exception 'guildmaster_female_catalogue_conflict';
 end if;
end $$;
insert into public.guild_shop_reward_catalogue
 (item_id,category,required_guild_level,token_cost,enabled,account_field,reward_id)
values ('icon_guild_female','profile_icon',4,1000,false,'unlockedProfileIconIds','guild:guildmaster-female')
on conflict(item_id) do nothing;
-- Execute only after mobile and Edge catalogues have been deployed and the
-- purchase/ownership regression has passed; no existing purchases are rewritten.
-- update public.guild_shop_reward_catalogue set enabled=true where item_id='icon_guild_female';
commit;
