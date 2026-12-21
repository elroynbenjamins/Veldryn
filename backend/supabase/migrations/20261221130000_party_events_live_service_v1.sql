-- Party Events: the service layer that makes the weekly event playable.
--
-- Adds, on top of the private v2 foundation (20261108*):
--   1. Party Sigils: wallet, ledger and a shop (gear chests, cosmetics, name styles, a companion).
--   2. The Day 8 reward payout: gold, XP, materials, Renown and Sigils in one transaction.
--   3. Finale rankings for players, and the titles and badge awarded from them.
--   4. Service-role entry points for the co-op Edge function, and the minute tick.
--
-- Nothing here switches the feature on. Three independent switches stay FALSE:
--   private.party_weekly_event_gate_v2, private.party_event_leaderboard_gate_v2 and
--   public.party_sigil_shop_settings_v1. Every function below is service_role only, except the
--   two name-style functions a signed-in player calls for their own account.
begin;

-- ---------------------------------------------------------------------------------------------
-- 1. Party Sigils
-- ---------------------------------------------------------------------------------------------
create table if not exists public.party_sigil_shop_settings_v1(
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.party_sigil_shop_settings_v1(singleton,enabled) values(true,false)
on conflict(singleton) do nothing;

create table if not exists public.party_sigil_wallets_v1(
  account_id uuid primary key references auth.users(id) on delete cascade,
  balance bigint not null default 0 check(balance>=0),
  lifetime_earned bigint not null default 0 check(lifetime_earned>=0),
  updated_at timestamptz not null default now()
);
create table if not exists public.party_sigil_ledger_v1(
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  source_key text not null check(length(source_key) between 8 and 200),
  kind text not null check(kind in ('event_reward','purchase')),
  amount bigint not null check(amount<>0),
  balance_after bigint not null check(balance_after>=0),
  created_at timestamptz not null default clock_timestamp(),
  unique(account_id,source_key)
);

create table if not exists public.party_sigil_name_styles_v1(
  style_id text primary key check(style_id ~ '^party:name:[a-z0-9_]{1,60}$'),
  name text not null,
  mode text not null check(mode in ('solid','gradient')),
  colors text[] not null,
  animation text not null default 'none' check(animation in ('none','flow')),
  check((mode='solid' and cardinality(colors)=1 and animation='none')
     or (mode='gradient' and cardinality(colors) between 2 and 3))
);
insert into public.party_sigil_name_styles_v1(style_id,name,mode,colors,animation) values
 ('party:name:lantern_gold','Lantern Gold','solid',array['#FFB347'],'none'),
 ('party:name:moonfang_silver','Moonfang Silver','solid',array['#B9C7E6'],'none'),
 ('party:name:ward_teal','Wardlight Teal','solid',array['#3FD6C4'],'none'),
 ('party:name:reliquary_violet','Reliquary Violet','solid',array['#B07CFF'],'none'),
 ('party:name:finale_radiance','Finale Radiance','gradient',array['#FFB347','#FF6F91','#B07CFF'],'flow')
on conflict(style_id) do nothing;
create table if not exists public.party_sigil_owned_name_styles_v1(
  account_id uuid not null references auth.users(id) on delete cascade,
  style_id text not null references public.party_sigil_name_styles_v1(style_id),
  acquired_at timestamptz not null default now(),
  primary key(account_id,style_id)
);

create table if not exists public.party_sigil_shop_catalogue_v1(
  offer_id text primary key check(offer_id ~ '^psigil_[a-z0-9_]{1,80}$'),
  name text not null,
  price integer not null check(price>0 and price<1000000),
  grant_kind text not null check(grant_kind in ('gear_chest','profile_collectible','name_style','companion')),
  reward_field text,
  reward_id text,
  gear_tier smallint check(gear_tier between 2 and 5),
  permanent boolean not null default false,
  enabled boolean not null default false,
  check(permanent=(grant_kind<>'gear_chest')),
  check((grant_kind='gear_chest' and gear_tier is not null and reward_id is null and reward_field is null)
     or (grant_kind='profile_collectible' and reward_id is not null and gear_tier is null
         and reward_field in ('unlockedProfileBorderIds','unlockedProfileBackgroundIds','unlockedCosmeticPetIds'))
     or (grant_kind='name_style' and reward_id is not null and gear_tier is null and reward_field is null)
     or (grant_kind='companion' and reward_id is not null and gear_tier is null and reward_field is null))
);
-- Seeded from backend/src/server/party/party-sigil-shop-v1.ts; a parity test compares the two.
insert into public.party_sigil_shop_catalogue_v1
(offer_id,name,price,grant_kind,reward_field,reward_id,gear_tier,permanent,enabled) values
 ('psigil_gear_chest_t2','Roadbreaker Arms Chest',80,'gear_chest',null,null,2,false,true),
 ('psigil_gear_chest_t3','Nightfall Spoils Chest',110,'gear_chest',null,null,3,false,true),
 ('psigil_gear_chest_t4','Reliquary Regalia Chest',150,'gear_chest',null,null,4,false,true),
 ('psigil_gear_chest_t5','Unbound Arms Chest',200,'gear_chest',null,null,5,false,true),
 ('psigil_caravan_border','Caravan Lantern Frame',200,'profile_collectible','unlockedProfileBorderIds','party:broken-caravan:lantern-frame',null,true,true),
 ('psigil_caravan_background','Broken Caravan Road',300,'profile_collectible','unlockedProfileBackgroundIds','party:broken-caravan:road',null,true,true),
 ('psigil_nightfall_border','Moonfang Frame',200,'profile_collectible','unlockedProfileBorderIds','party:nightfall-hunt:moonfang-frame',null,true,true),
 ('psigil_nightfall_background','Nightfall Hunting Grounds',300,'profile_collectible','unlockedProfileBackgroundIds','party:nightfall-hunt:hunting-grounds',null,true,true),
 ('psigil_pet_pack_mule','Lantern Pack Mule',400,'profile_collectible','unlockedCosmeticPetIds','PARTY_PET_CARAVAN_001',null,true,true),
 ('psigil_pet_moon_pup','Moonfang Pup',400,'profile_collectible','unlockedCosmeticPetIds','PARTY_PET_NIGHTFALL_001',null,true,true),
 ('psigil_name_lantern_gold','Lantern Gold',500,'name_style',null,'party:name:lantern_gold',null,true,true),
 ('psigil_name_moonfang_silver','Moonfang Silver',500,'name_style',null,'party:name:moonfang_silver',null,true,true),
 ('psigil_name_ward_teal','Wardlight Teal',500,'name_style',null,'party:name:ward_teal',null,true,true),
 ('psigil_name_reliquary_violet','Reliquary Violet',500,'name_style',null,'party:name:reliquary_violet',null,true,true),
 ('psigil_name_finale_gradient','Finale Radiance',1500,'name_style',null,'party:name:finale_radiance',null,true,true),
 ('psigil_companion_wardling','Runebound Wardling',1000,'companion',null,'PARTY_COMPANION_WARDLING',null,true,true)
on conflict(offer_id) do nothing;

-- What a gear chest of each tier can hold. Every row of a tier is equally likely.
create table if not exists public.party_sigil_gear_pool_v1(
  item_id text primary key check(item_id ~ '^EQ2_PARTY_[A-Z0-9_]{3,80}$'),
  tier smallint not null check(tier between 2 and 5)
);
insert into public.party_sigil_gear_pool_v1(item_id,tier)
select 'EQ2_PARTY_WEAPON_T'||t||'_'||c,t
from unnest(array[2,3,5]) t
cross join unnest(array['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER']) c
on conflict(item_id) do nothing;
insert into public.party_sigil_gear_pool_v1(item_id,tier)
select 'EQ2_PARTY_T'||t||'_'||s.set_key||'_'||slot,t
from unnest(array[3,4]) t
cross join (values
 ('WAYFARERS_PACT',array['BOOTS','GLOVES','CAPE']),('MOONFANG_PURSUIT',array['BOOTS','GLOVES','CAPE']),
 ('RUNEBOUND_VIGIL',array['BOOTS','GLOVES','CAPE']),('ECHOHEART_VESTMENT',array['BOOTS','GLOVES','CAPE']),
 ('SMUGGLERS_GUILE',array['RING','AMULET']),('PREDATORS_MARK',array['RING','AMULET']),
 ('WARDENS_SEAL',array['RING','AMULET']),('CURATORS_OATH',array['RING','AMULET'])
) s(set_key,slots)
cross join lateral unnest(s.slots) slot
on conflict(item_id) do nothing;

create table if not exists public.party_sigil_shop_receipts_v1(
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  request_id text not null check(length(request_id) between 8 and 128),
  offer_id text not null references public.party_sigil_shop_catalogue_v1(offer_id),
  sigils_spent integer not null check(sigils_spent>0),
  balance_after bigint not null check(balance_after>=0),
  permanent boolean not null,
  rewarded_id text not null,
  created_at timestamptz not null default clock_timestamp(),
  unique(account_id,request_id)
);
create unique index if not exists party_sigil_shop_permanent_unique_v1
on public.party_sigil_shop_receipts_v1(account_id,offer_id) where permanent;

alter table public.party_sigil_shop_settings_v1 enable row level security;
alter table public.party_sigil_wallets_v1 enable row level security;
alter table public.party_sigil_ledger_v1 enable row level security;
alter table public.party_sigil_name_styles_v1 enable row level security;
alter table public.party_sigil_owned_name_styles_v1 enable row level security;
alter table public.party_sigil_shop_catalogue_v1 enable row level security;
alter table public.party_sigil_gear_pool_v1 enable row level security;
alter table public.party_sigil_shop_receipts_v1 enable row level security;
revoke all on public.party_sigil_shop_settings_v1,public.party_sigil_wallets_v1,public.party_sigil_ledger_v1,
  public.party_sigil_name_styles_v1,public.party_sigil_owned_name_styles_v1,public.party_sigil_shop_catalogue_v1,
  public.party_sigil_gear_pool_v1,public.party_sigil_shop_receipts_v1 from public,anon,authenticated;
grant select,insert,update on public.party_sigil_shop_settings_v1,public.party_sigil_wallets_v1,public.party_sigil_ledger_v1,
  public.party_sigil_name_styles_v1,public.party_sigil_owned_name_styles_v1,public.party_sigil_shop_catalogue_v1,
  public.party_sigil_gear_pool_v1,public.party_sigil_shop_receipts_v1 to service_role;

-- Credits Sigils exactly once per source key. Private: only the payout below calls it.
create or replace function private.party_sigil_credit_v1(p_account_id uuid,p_source_key text,p_amount bigint)
returns bigint language plpgsql security definer set search_path='' as $$
declare v_balance bigint;
begin
  if p_account_id is null or p_amount is null or p_amount<1 or p_amount>100000 then raise exception 'invalid_party_sigil_credit';end if;
  insert into public.party_sigil_wallets_v1(account_id) values(p_account_id) on conflict(account_id) do nothing;
  select balance into v_balance from public.party_sigil_wallets_v1 where account_id=p_account_id for update;
  if exists(select 1 from public.party_sigil_ledger_v1 where account_id=p_account_id and source_key=p_source_key) then return v_balance;end if;
  v_balance:=v_balance+p_amount;
  update public.party_sigil_wallets_v1 set balance=v_balance,lifetime_earned=lifetime_earned+p_amount,updated_at=clock_timestamp()
  where account_id=p_account_id;
  insert into public.party_sigil_ledger_v1(account_id,source_key,kind,amount,balance_after)
  values(p_account_id,p_source_key,'event_reward',p_amount,v_balance);
  return v_balance;
end $$;
revoke all on function private.party_sigil_credit_v1(uuid,text,bigint) from public,anon,authenticated;
grant execute on function private.party_sigil_credit_v1(uuid,text,bigint) to service_role;

create or replace function public.party_sigil_shop_snapshot_server_v1(p_account_id uuid)
returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare
  v_balance bigint:=0;
  v_lifetime bigint:=0;
  v_enabled boolean:=false;
begin
  if p_account_id is null then raise exception 'invalid_account';end if;
  select balance,lifetime_earned into v_balance,v_lifetime from public.party_sigil_wallets_v1 where account_id=p_account_id;
  select enabled into v_enabled from public.party_sigil_shop_settings_v1 where singleton;
  return jsonb_build_object(
    'sigils',coalesce(v_balance,0),'lifetimeSigils',coalesce(v_lifetime,0),'shopEnabled',coalesce(v_enabled,false),
    'offers',(select coalesce(jsonb_agg(jsonb_build_object('offerId',c.offer_id,'price',c.price,'enabled',c.enabled) order by c.offer_id),'[]'::jsonb)
      from public.party_sigil_shop_catalogue_v1 c),
    'ownedOfferIds',(select coalesce(jsonb_agg(r.offer_id order by r.offer_id),'[]'::jsonb)
      from public.party_sigil_shop_receipts_v1 r where r.account_id=p_account_id and r.permanent),
    'ownedNameStyleIds',(select coalesce(jsonb_agg(o.style_id order by o.style_id),'[]'::jsonb)
      from public.party_sigil_owned_name_styles_v1 o where o.account_id=p_account_id));
end $$;
revoke all on function public.party_sigil_shop_snapshot_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.party_sigil_shop_snapshot_server_v1(uuid) to service_role;

-- p_roll is a uniform [0,1) number drawn by the Edge function; it only picks which piece of the
-- tier a gear chest holds. The pool, the price and the wallet are all read here.
create or replace function public.party_sigil_shop_purchase_server_v1(
  p_account_id uuid,p_offer_id text,p_request_id text,p_roll double precision
) returns jsonb language plpgsql security invoker set search_path=public as $$
declare
  v_rec public.party_sigil_shop_receipts_v1%rowtype;
  v_offer public.party_sigil_shop_catalogue_v1%rowtype;
  v_game public.online_game_states%rowtype;
  v_account jsonb;
  v_owned jsonb;
  v_progress jsonb;
  v_inventory jsonb;
  v_bank jsonb;
  v_balance bigint;
  v_enabled boolean:=false;
  v_reward text;
  v_count integer;
  v_stored text:='account';
begin
  if p_account_id is null or p_offer_id is null or p_request_id is null
    or p_offer_id !~ '^psigil_[a-z0-9_]{1,80}$' or p_request_id !~ '^[a-zA-Z0-9_-]{8,128}$'
    or p_roll is null or p_roll<0 or p_roll>=1
  then raise exception 'invalid_party_sigil_shop_request';end if;
  -- Same lock order as every other writer of the saved game: the save first, then the wallet.
  select * into v_game from public.online_game_states where account_id=p_account_id for update;
  if not found or v_game.state is null or v_game.character_id is null then raise exception 'character_required';end if;
  -- A retry replays its receipt even if the shop was switched off in between.
  select * into v_rec from public.party_sigil_shop_receipts_v1 where account_id=p_account_id and request_id=p_request_id;
  if found then
    if v_rec.offer_id<>p_offer_id then raise exception 'idempotency_request_mismatch';end if;
    return jsonb_build_object('status','already_purchased','offerId',v_rec.offer_id,'rewardId',v_rec.rewarded_id,
      'sigils',v_rec.balance_after,'requestId',p_request_id);
  end if;
  select enabled into v_enabled from public.party_sigil_shop_settings_v1 where singleton;
  if not coalesce(v_enabled,false) then raise exception 'party_sigil_shop_unreleased';end if;
  select * into v_offer from public.party_sigil_shop_catalogue_v1 where offer_id=p_offer_id;
  if not found or not v_offer.enabled then raise exception 'party_sigil_offer_unavailable';end if;
  if v_offer.permanent and exists(select 1 from public.party_sigil_shop_receipts_v1
    where account_id=p_account_id and offer_id=p_offer_id and permanent)
  then raise exception 'party_sigil_reward_already_owned';end if;

  insert into public.party_sigil_wallets_v1(account_id) values(p_account_id) on conflict(account_id) do nothing;
  select balance into v_balance from public.party_sigil_wallets_v1 where account_id=p_account_id for update;
  if v_balance<v_offer.price then raise exception 'insufficient_party_sigils';end if;

  v_account:=coalesce(v_game.state->'account','{}'::jsonb);
  if jsonb_typeof(v_account)<>'object' then raise exception 'invalid_game_account';end if;

  if v_offer.grant_kind='gear_chest' then
    select count(*) into v_count from public.party_sigil_gear_pool_v1 where tier=v_offer.gear_tier;
    if v_count<1 then raise exception 'party_sigil_gear_pool_empty';end if;
    select item_id into v_reward from public.party_sigil_gear_pool_v1 where tier=v_offer.gear_tier
    order by item_id offset least(v_count-1,floor(p_roll*v_count)::integer) limit 1;
    v_inventory:=v_game.state#>'{inventory,stacks}';
    v_bank:=v_game.state#>'{bank,stacks}';
    if jsonb_typeof(v_inventory)<>'array' or jsonb_typeof(v_bank)<>'array'
      or coalesce(v_game.state#>>'{inventory,capacity}','') !~ '^[0-9]{1,4}$'
      or coalesce(v_game.state#>>'{bank,capacity}','') !~ '^[0-9]{1,4}$'
    then raise exception 'invalid_party_sigil_storage';end if;
    -- Like dungeon drops: one instanced piece, into the bag, or the Bank when the bag is full.
    if jsonb_array_length(v_inventory)<(v_game.state#>>'{inventory,capacity}')::integer then
      v_game.state:=jsonb_set(v_game.state,'{inventory,stacks}',v_inventory||jsonb_build_array(jsonb_build_object(
        'itemId',v_reward,'quantity',1,'instanceId',gen_random_uuid()::text)),false);
      v_stored:='inventory';
    elsif jsonb_array_length(v_bank)<(v_game.state#>>'{bank,capacity}')::integer then
      v_game.state:=jsonb_set(v_game.state,'{bank,stacks}',v_bank||jsonb_build_array(jsonb_build_object(
        'itemId',v_reward,'quantity',1,'instanceId',gen_random_uuid()::text)),false);
      v_stored:='bank';
    else
      raise exception 'party_sigil_storage_full';
    end if;
  elsif v_offer.grant_kind='profile_collectible' then
    v_reward:=v_offer.reward_id;
    v_owned:=coalesce(v_account->v_offer.reward_field,'[]'::jsonb);
    if jsonb_typeof(v_owned)<>'array' then raise exception 'invalid_reward_inventory';end if;
    if v_owned ? v_reward then raise exception 'party_sigil_reward_already_owned';end if;
    v_account:=jsonb_set(v_account,array[v_offer.reward_field],v_owned||to_jsonb(v_reward),true);
  elsif v_offer.grant_kind='name_style' then
    v_reward:=v_offer.reward_id;
    insert into public.party_sigil_owned_name_styles_v1(account_id,style_id) values(p_account_id,v_reward);
    v_owned:=coalesce(v_account->'unlockedNameStyleIds','[]'::jsonb);
    if jsonb_typeof(v_owned)<>'array' then raise exception 'invalid_reward_inventory';end if;
    if not v_owned ? v_reward then
      v_account:=jsonb_set(v_account,'{unlockedNameStyleIds}',v_owned||to_jsonb(v_reward),true);
    end if;
  else
    v_reward:=v_offer.reward_id;
    v_owned:=coalesce(v_account->'unlockedCombatCompanionIds','[]'::jsonb);
    v_progress:=coalesce(v_account->'combatCompanionProgress','{}'::jsonb);
    if jsonb_typeof(v_owned)<>'array' or jsonb_typeof(v_progress)<>'object' then raise exception 'invalid_companion_progress';end if;
    if v_owned ? v_reward or v_progress ? v_reward then raise exception 'party_sigil_reward_already_owned';end if;
    v_account:=jsonb_set(v_account,'{unlockedCombatCompanionIds}',v_owned||to_jsonb(v_reward),true);
    v_account:=jsonb_set(v_account,'{combatCompanionProgress}',jsonb_set(v_progress,array[v_reward],jsonb_build_object(
      'level',1,'xp',0,'ascensionTier',0,'bondLevel',1,'bondXp',0,'bondTraitUnlocked',false,
      'obtainedAtMs',floor(extract(epoch from clock_timestamp())*1000)),true),true);
  end if;

  update public.online_game_states
  set state=jsonb_set(v_game.state,'{account}',v_account,true),revision=revision+1,updated_at=clock_timestamp()
  where account_id=p_account_id;
  v_balance:=v_balance-v_offer.price;
  update public.party_sigil_wallets_v1 set balance=v_balance,updated_at=clock_timestamp() where account_id=p_account_id;
  insert into public.party_sigil_ledger_v1(account_id,source_key,kind,amount,balance_after)
  values(p_account_id,'purchase:'||p_request_id,'purchase',-v_offer.price,v_balance);
  insert into public.party_sigil_shop_receipts_v1(account_id,request_id,offer_id,sigils_spent,balance_after,permanent,rewarded_id)
  values(p_account_id,p_request_id,p_offer_id,v_offer.price,v_balance,v_offer.permanent,v_reward);
  return jsonb_build_object('status','purchased','offerId',p_offer_id,'rewardId',v_reward,'storedIn',v_stored,
    'sigils',v_balance,'requestId',p_request_id);
end $$;
revoke all on function public.party_sigil_shop_purchase_server_v1(uuid,text,text,double precision) from public,anon,authenticated;
grant execute on function public.party_sigil_shop_purchase_server_v1(uuid,text,text,double precision) to service_role;

-- A player puts on a name style they bought with Sigils. Ownership is the only requirement.
create or replace function public.party_sigil_name_style_apply_v1(p_style_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid:=auth.uid();
  v_style public.party_sigil_name_styles_v1%rowtype;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED';end if;
  select s.* into v_style from public.party_sigil_name_styles_v1 s
  join public.party_sigil_owned_name_styles_v1 o on o.style_id=s.style_id and o.account_id=v_uid
  where s.style_id=p_style_id;
  if not found then raise exception 'NAME_STYLE_NOT_OWNED';end if;
  insert into public.player_name_styles_v1(account_id,mode,solid_color,gradient_colors,animation,updated_at)
  values(v_uid,v_style.mode,case when v_style.mode='solid' then v_style.colors[1] end,
    case when v_style.mode='gradient' then v_style.colors else '{}'::text[] end,
    case when v_style.mode='gradient' then v_style.animation else 'none' end,now())
  on conflict(account_id) do update set mode=excluded.mode,solid_color=excluded.solid_color,
    gradient_colors=excluded.gradient_colors,animation=excluded.animation,updated_at=now();
  return jsonb_build_object('styleId',v_style.style_id,'mode',v_style.mode,
    'solidColor',case when v_style.mode='solid' then v_style.colors[1] end,
    'gradientColors',case when v_style.mode='gradient' then v_style.colors else '{}'::text[] end,
    'animation',case when v_style.mode='gradient' then v_style.animation else 'none' end);
end $$;
revoke all on function public.party_sigil_name_style_apply_v1(text) from public,anon;
grant execute on function public.party_sigil_name_style_apply_v1(text) to authenticated;

-- Other players see a Sigil name style because it is owned, with or without a membership.
-- Identical to the 20261028000010 definition apart from the two ownership cases at the top.
create or replace function public.guild_identities(p_account_ids uuid[])
returns table(account_id uuid,guild_tag text,guild_tag_color_id text,player_name_style jsonb)
language sql security definer set search_path=''
as $$
  select ids.account_id,g.tag,g.tag_color_id,
    case
      when ns.mode='gradient' and exists(select 1 from public.party_sigil_owned_name_styles_v1 o
        join public.party_sigil_name_styles_v1 d on d.style_id=o.style_id
        where o.account_id=ids.account_id and d.mode='gradient' and d.colors=ns.gradient_colors)
        then jsonb_build_object('mode','gradient','gradientColors',ns.gradient_colors,'animation',ns.animation)
      when ns.mode='solid' and exists(select 1 from public.party_sigil_owned_name_styles_v1 o
        join public.party_sigil_name_styles_v1 d on d.style_id=o.style_id
        where o.account_id=ids.account_id and d.mode='solid' and d.colors[1]=ns.solid_color)
        then jsonb_build_object('mode','solid','solidColor',ns.solid_color,'animation','none')
      when ent.supporter and ns.mode='gradient' then jsonb_build_object('mode','gradient','gradientColors',ns.gradient_colors,'animation',ns.animation)
      when (ent.vip_plus or ent.supporter) and ns.mode='solid' then jsonb_build_object('mode','solid','solidColor',ns.solid_color,'animation','none')
      when ent.vip_plus and ns.vip_fallback_color is not null then jsonb_build_object('mode','solid','solidColor',ns.vip_fallback_color,'animation','none')
      else jsonb_build_object('mode','default','animation','none')
    end
  from unnest(p_account_ids) ids(account_id)
  left join public.guild_members gm on gm.account_id=ids.account_id
  left join public.guilds g on g.id=gm.guild_id
  left join public.player_name_styles_v1 ns on ns.account_id=ids.account_id
  left join lateral private.commerce_entitlements_v1(ids.account_id) ent on true
  where auth.uid() is not null;
$$;
revoke all on function public.guild_identities(uuid[]) from public,anon;
grant execute on function public.guild_identities(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Day 8 reward payout
-- ---------------------------------------------------------------------------------------------
-- Must match partySigilsForReward in party-sigil-shop-v1.ts.
create or replace function private.party_event_reward_sigils_v1(p_difficulty text,p_band smallint,p_participation_only boolean)
returns integer language sql immutable set search_path='' as $$
  select round((case when p_participation_only then 10+4*p_band else 40+20*p_band end)
    *case p_difficulty when 'standard' then 1.0 when 'veteran' then 1.2 when 'heroic' then 1.35 end)::integer;
$$;
revoke all on function private.party_event_reward_sigils_v1(text,smallint,boolean) from public,anon,authenticated;
grant execute on function private.party_event_reward_sigils_v1(text,smallint,boolean) to service_role;

alter table private.party_weekly_event_reward_entitlements_v2
  add column if not exists sigils_granted integer check(sigils_granted is null or sigils_granted>0);

-- Step 1: freeze the member's choice and hand the Edge function the locked bundle together with
-- the save it must be applied to. Nothing is paid here.
create or replace function public.party_event_reward_quote_server_v1(p_account_id uuid,p_event_id uuid,p_choice text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_chosen jsonb;
  v_reward private.party_weekly_event_reward_entitlements_v2%rowtype;
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_game public.online_game_states%rowtype;
  v_wallet bigint;
begin
  v_chosen:=private.party_event_reward_choose_v2(p_event_id,p_account_id,p_choice);
  select * into v_reward from private.party_weekly_event_reward_entitlements_v2 where event_id=p_event_id and account_id=p_account_id;
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id;
  select * into v_game from public.online_game_states where account_id=p_account_id;
  if not found or v_game.state is null or v_game.character_id is null then raise exception 'character_required';end if;
  select gold into v_wallet from public.character_wallets where character_id=v_game.character_id;
  return jsonb_build_object('status',v_reward.status,'bundle',v_reward.reward_payload,'difficulty',v_event.difficulty,
    'sigils',coalesce(v_reward.sigils_granted,private.party_event_reward_sigils_v1(v_event.difficulty,v_reward.boss_reward_band,v_reward.participation_only)),
    'state',v_game.state,'revision',v_game.revision,'characterId',v_game.character_id,'walletGold',v_wallet);
end $$;
revoke all on function public.party_event_reward_quote_server_v1(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.party_event_reward_quote_server_v1(uuid,uuid,text) to service_role;

-- Step 2: write the save the Edge function produced from that exact revision, pay the gold and the
-- Sigils and close the entitlement, all or nothing. The gold delta is checked against the frozen
-- bundle here; XP and items are applied by the same reviewed game code that applies every reward.
create or replace function public.party_event_reward_commit_server_v1(
  p_account_id uuid,p_event_id uuid,p_expected_revision bigint,p_state jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_reward private.party_weekly_event_reward_entitlements_v2%rowtype;
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_game public.online_game_states%rowtype;
  v_wallet bigint;
  v_saved_gold bigint;
  v_next_gold bigint;
  v_bundle_gold bigint;
  v_sigils integer;
  v_balance bigint;
begin
  if not exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  if p_account_id is null or p_event_id is null or p_expected_revision is null
    or p_state is null or jsonb_typeof(p_state)<>'object' or octet_length(p_state::text)>8388608
  then raise exception 'PARTY_EVENT_INVALID_CLAIM';end if;
  select * into v_game from public.online_game_states where account_id=p_account_id for update;
  if not found or v_game.state is null or v_game.character_id is null then raise exception 'character_required';end if;
  select * into v_reward from private.party_weekly_event_reward_entitlements_v2
  where event_id=p_event_id and account_id=p_account_id for update;
  if not found then raise exception 'PARTY_EVENT_REWARD_NOT_ELIGIBLE';end if;
  select balance into v_balance from public.party_sigil_wallets_v1 where account_id=p_account_id;
  if v_reward.status='granted' then
    return jsonb_build_object('status','already_claimed','bundle',v_reward.reward_payload,
      'sigilsGranted',v_reward.sigils_granted,'sigils',coalesce(v_balance,0));
  end if;
  if v_reward.reward_payload is null then raise exception 'PARTY_EVENT_REWARD_NOT_CHOSEN';end if;
  if v_game.revision<>p_expected_revision then raise exception 'stale_state';end if;
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id;

  if v_game.state#>>'{character,id}' is distinct from v_game.character_id::text
    or p_state#>>'{character,id}' is distinct from v_game.character_id::text
    or jsonb_typeof(v_game.state#>'{character,gold}') is distinct from 'number'
    or jsonb_typeof(p_state#>'{character,gold}') is distinct from 'number'
  then raise exception 'PARTY_EVENT_REWARD_STATE_INVALID';end if;
  v_saved_gold:=(v_game.state#>>'{character,gold}')::bigint;
  v_next_gold:=(p_state#>>'{character,gold}')::bigint;
  v_bundle_gold:=(v_reward.reward_payload->>'gold')::bigint;
  if v_bundle_gold<0 or v_next_gold<>v_saved_gold+v_bundle_gold then raise exception 'PARTY_EVENT_REWARD_GOLD_MISMATCH';end if;
  select gold into v_wallet from public.character_wallets where character_id=v_game.character_id for update;
  if not found or v_wallet is distinct from v_saved_gold then raise exception 'PARTY_EVENT_REWARD_WALLET_MISMATCH';end if;

  update public.online_game_states set state=p_state,revision=revision+1,updated_at=clock_timestamp() where account_id=p_account_id;
  if v_bundle_gold>0 then
    update public.character_wallets set gold=v_next_gold,updated_at=clock_timestamp() where character_id=v_game.character_id;
    update public.characters set gold=v_next_gold,updated_at=clock_timestamp()
    where id=v_game.character_id and account_id=p_account_id and gold=v_saved_gold;
    if not found then raise exception 'PARTY_EVENT_REWARD_CHARACTER_GOLD_MISMATCH';end if;
  end if;
  v_sigils:=private.party_event_reward_sigils_v1(v_event.difficulty,v_reward.boss_reward_band,v_reward.participation_only);
  v_balance:=private.party_sigil_credit_v1(p_account_id,'event:'||p_event_id::text,v_sigils);
  update private.party_weekly_event_reward_entitlements_v2
  set status='granted',granted_at=now(),sigils_granted=v_sigils where id=v_reward.id;
  return jsonb_build_object('status','claimed','bundle',v_reward.reward_payload,'sigilsGranted',v_sigils,
    'sigils',v_balance,'revision',v_game.revision+1);
end $$;
revoke all on function public.party_event_reward_commit_server_v1(uuid,uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.party_event_reward_commit_server_v1(uuid,uuid,bigint,jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 3. Rankings and honours
-- ---------------------------------------------------------------------------------------------
create or replace function public.party_event_rankings_server_v1(
  p_account_id uuid,p_event_starts_at timestamptz,p_difficulty text,p_metric text,p_party_size smallint,p_limit integer
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_start timestamptz:=p_event_starts_at;
  v_party uuid;
begin
  if p_account_id is null then raise exception 'invalid_account';end if;
  -- No week given: the latest week that has any recorded finale.
  if v_start is null then
    select max(event_starts_at) into v_start from private.party_event_boss_leaderboard_entries_v2;
  end if;
  if v_start is null then
    return jsonb_build_object('eventStartsAt',null,'rows','[]'::jsonb,'ownPartyId',null,'weeks','[]'::jsonb);
  end if;
  select i.party_id into v_party from private.party_weekly_event_members_v2 m
  join private.party_weekly_event_instances_v2 i on i.id=m.event_id
  where m.account_id=p_account_id and m.week_start=v_start;
  return jsonb_build_object('eventStartsAt',v_start,'ownPartyId',v_party,
    'weeks',(select coalesce(jsonb_agg(w.s order by w.s desc),'[]'::jsonb) from (
      select distinct event_starts_at s from private.party_event_boss_leaderboard_entries_v2 order by 1 desc limit 12) w),
    'rows',(select coalesce(jsonb_agg(jsonb_build_object('rank',r.rank,'partyId',r.party_id,'partyName',r.party_name,
        'family',r.family,'partySize',r.party_size,'tiersCleared',r.tiers_cleared,'bossDamage',r.boss_damage,
        'teamSupport',r.team_support,'teamAbsorbed',r.team_absorbed,'teamInterrupts',r.team_interrupts,'score',r.score)
        order by r.rank,r.tiers_cleared desc,r.boss_damage desc),'[]'::jsonb)
      from private.party_event_boss_rankings_v2(v_start,p_difficulty,p_metric,p_party_size,p_limit) r));
end $$;
revoke all on function public.party_event_rankings_server_v1(uuid,timestamptz,text,text,smallint,integer) from public,anon,authenticated;
grant execute on function public.party_event_rankings_server_v1(uuid,timestamptz,text,text,smallint,integer) to service_role;

-- Honours are decided once per event week and difficulty, two days after the week closes, by depth:
-- most finale tiers cleared, then most boss damage. A party must clear at least one tier.
--   rank 1      party_finale_champion  (+ party_heroic_conqueror on Heroic) and the Event Champion badge
--   ranks 2-3   party_finale_vanguard
--   ranks 4-10  party_finale_contender
create table if not exists private.party_event_honours_v1(
  event_starts_at timestamptz not null,
  difficulty text not null check(difficulty in ('standard','veteran','heroic')),
  account_id uuid not null references auth.users(id) on delete cascade,
  party_rank integer not null check(party_rank between 1 and 10),
  title_ids text[] not null,
  badge_awarded boolean not null default false,
  awarded_at timestamptz not null default now(),
  primary key(event_starts_at,difficulty,account_id)
);
create table if not exists private.party_event_honour_runs_v1(
  event_starts_at timestamptz primary key,
  awarded_at timestamptz not null default now(),
  accounts integer not null
);
alter table private.party_event_honours_v1 enable row level security;
alter table private.party_event_honour_runs_v1 enable row level security;
revoke all on private.party_event_honours_v1,private.party_event_honour_runs_v1 from public,anon,authenticated;
grant all on private.party_event_honours_v1,private.party_event_honour_runs_v1 to service_role;

create or replace function private.party_event_award_honours_v1(p_event_starts_at timestamptz)
returns integer language plpgsql security definer set search_path='' as $$
declare
  v_row record;
  v_titles text[];
  v_owned jsonb;
  v_title text;
  v_count integer:=0;
begin
  if p_event_starts_at is null or now()<p_event_starts_at+interval '9 days' then raise exception 'PARTY_EVENT_HONOURS_NOT_READY';end if;
  insert into private.party_event_honour_runs_v1(event_starts_at,accounts) values(p_event_starts_at,0) on conflict do nothing;
  if not found then return 0;end if;
  for v_row in
    with ranked as (
      select e.event_id,e.difficulty,
        rank() over(partition by e.difficulty order by e.tiers_cleared desc,e.boss_damage desc,e.recorded_at asc,e.event_id asc) as party_rank
      from private.party_event_boss_leaderboard_entries_v2 e
      where e.event_starts_at=p_event_starts_at and e.tiers_cleared>=1
    )
    select r.difficulty,r.party_rank::integer as party_rank,m.account_id
    from ranked r
    join private.party_weekly_event_members_v2 m on m.event_id=r.event_id
    where r.party_rank<=10 and m.activity_points+m.special_points>=5
    order by m.account_id
  loop
    v_titles:=case when v_row.party_rank=1 then array['party_finale_champion','party_finale_vanguard','party_finale_contender']
      when v_row.party_rank<=3 then array['party_finale_vanguard','party_finale_contender']
      else array['party_finale_contender'] end;
    if v_row.party_rank=1 and v_row.difficulty='heroic' then v_titles:=array_append(v_titles,'party_heroic_conqueror');end if;
    insert into private.party_event_honours_v1(event_starts_at,difficulty,account_id,party_rank,title_ids,badge_awarded)
    values(p_event_starts_at,v_row.difficulty,v_row.account_id,v_row.party_rank,v_titles,v_row.party_rank=1);
    select coalesce(state#>'{account,unlockedTitleIds}','[]'::jsonb) into v_owned
    from public.online_game_states where account_id=v_row.account_id and state is not null for update;
    if found and jsonb_typeof(v_owned)='array' then
      foreach v_title in array v_titles loop
        if not v_owned ? v_title then v_owned:=v_owned||to_jsonb(v_title);end if;
      end loop;
      update public.online_game_states
      set state=jsonb_set(state,'{account,unlockedTitleIds}',v_owned,true),revision=revision+1,updated_at=clock_timestamp()
      where account_id=v_row.account_id and jsonb_typeof(state->'account')='object';
    end if;
    if v_row.party_rank=1 then
      insert into private.player_collectible_badges_v1(account_id,badge_id) values(v_row.account_id,'event_champion')
      on conflict do nothing;
    end if;
    v_count:=v_count+1;
  end loop;
  update private.party_event_honour_runs_v1 set accounts=v_count where event_starts_at=p_event_starts_at;
  return v_count;
end $$;
revoke all on function private.party_event_award_honours_v1(timestamptz) from public,anon,authenticated;
grant execute on function private.party_event_award_honours_v1(timestamptz) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 4. Service entry points for the co-op Edge function
-- ---------------------------------------------------------------------------------------------
-- Everything one player needs to draw the Party Event screen. Read only.
create or replace function public.party_event_status_server_v1(p_account_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_enabled boolean:=false;
  v_boards boolean:=false;
  v_cadence record;
  v_party public.parties%rowtype;
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_current private.party_weekly_event_instances_v2%rowtype;
  v_result private.party_event_boss_results_v2%rowtype;
  v_reward private.party_weekly_event_reward_entitlements_v2%rowtype;
  v_out jsonb;
  v_balance bigint;
begin
  if p_account_id is null then raise exception 'invalid_account';end if;
  select enabled into v_enabled from private.party_weekly_event_gate_v2 where id=1;
  select enabled into v_boards from private.party_event_leaderboard_gate_v2 where id=1;
  select * into v_cadence from private.party_event_cadence_v2(now());
  select balance into v_balance from public.party_sigil_wallets_v1 where account_id=p_account_id;
  select p.* into v_party from public.party_members pm join public.parties p on p.id=pm.party_id
  where pm.account_id=p_account_id and pm.left_at is null and p.status='active' limit 1;
  v_out:=jsonb_build_object('released',coalesce(v_enabled,false),'rankingsReleased',coalesce(v_boards,false),
    'serverNow',now(),'sigils',coalesce(v_balance,0),
    'cadence',jsonb_build_object('active',v_cadence.active,'eventStart',v_cadence.event_start,'eventEnd',v_cadence.event_end,
      'nextEventStart',v_cadence.next_event_start,'family',v_cadence.family),
    'party',case when v_party.id is null then null else jsonb_build_object('partyId',v_party.id,
      'isLeader',v_party.leader_account_id=p_account_id,
      'memberCount',(select count(*) from public.party_members where party_id=v_party.id and left_at is null)) end);
  if not coalesce(v_enabled,false) then return v_out||jsonb_build_object('event',null);end if;

  -- The event this account is bound to: this week's if there is one, else its latest (for the
  -- finale result and an unclaimed reward during the rest weeks).
  select i.* into v_event from private.party_weekly_event_members_v2 m
  join private.party_weekly_event_instances_v2 i on i.id=m.event_id
  where m.account_id=p_account_id order by i.starts_at desc limit 1;
  if v_cadence.active and v_party.id is not null
    and (v_event.id is null or v_event.starts_at<>v_cadence.event_start) then
    -- Not enrolled this week: show the party's event, when it has one, so a member can join it.
    -- Otherwise the last event stays on screen until its reward is collected.
    select * into v_current from private.party_weekly_event_instances_v2
    where party_id=v_party.id and starts_at=v_cadence.event_start;
    if v_current.id is not null then v_event:=v_current;end if;
  end if;
  if v_event.id is null then return v_out||jsonb_build_object('event',null);end if;
  select * into v_result from private.party_event_boss_results_v2 where event_id=v_event.id;
  select * into v_reward from private.party_weekly_event_reward_entitlements_v2 where event_id=v_event.id and account_id=p_account_id;
  return v_out||jsonb_build_object('event',jsonb_build_object(
    'eventId',v_event.id,'partyId',v_event.party_id,'startsAt',v_event.starts_at,'endsAt',v_event.ends_at,
    'family',v_event.family,'variation',v_event.variation,'difficulty',v_event.difficulty,'memberCount',v_event.member_count,
    'stage',v_event.stage,'eventPoints',v_event.event_points,'targetPoints',v_event.target_points,'status',v_event.status,
    'enrolled',exists(select 1 from private.party_weekly_event_members_v2 where event_id=v_event.id and account_id=p_account_id),
    'members',(select coalesce(jsonb_agg(jsonb_build_object('accountId',m.account_id,'name',coalesce(c.name,'Adventurer'),
        'activityPoints',m.activity_points,'specialPoints',m.special_points,
        'loadoutSaved',exists(select 1 from private.party_event_boss_loadouts_v2 l where l.event_id=m.event_id and l.account_id=m.account_id))
        order by m.joined_at,m.account_id),'[]'::jsonb)
      from private.party_weekly_event_members_v2 m
      left join public.online_game_states s on s.account_id=m.account_id
      left join public.characters c on c.id=s.character_id
      where m.event_id=v_event.id),
    'supplyOrders',(select coalesce(jsonb_agg(jsonb_build_object('orderId',o.id,'stage',o.stage,'kind',o.kind,'preparation',o.preparation,
        'itemId',o.item_id,'category',o.category,'tier',o.tier,'targetQuantity',o.target_quantity,'donatedQuantity',o.donated_quantity)
        order by o.stage,o.kind desc,o.item_id),'[]'::jsonb)
      from private.party_weekly_event_supply_orders_v2 o where o.event_id=v_event.id),
    'votes',(select coalesce(jsonb_agg(jsonb_build_object('voteId',v.id,'stage',v.stage,'options',v.options,'defaultChoice',v.default_choice,
        'resolvedChoice',v.resolved_choice,'closesAt',v.closes_at,'status',v.status,
        'ownChoice',(select b.choice from private.party_weekly_event_ballots_v2 b where b.vote_id=v.id and b.account_id=p_account_id),
        'ballots',(select count(*) from private.party_weekly_event_ballots_v2 b where b.vote_id=v.id)) order by v.stage),'[]'::jsonb)
      from private.party_weekly_event_votes_v2 v where v.event_id=v_event.id),
    'finale',case when v_result.event_id is null then null else jsonb_build_object('resolvedAt',v_result.resolved_at,
      'tiersCleared',v_result.tiers_cleared,'highestTier',v_result.highest_tier,'rewardBand',v_result.reward_band,
      'bossDamage',v_result.boss_damage,'contributions',v_result.result_json->'contributions') end,
    'finaleDue',v_event.status='active' and v_result.event_id is null and now()>=v_event.ends_at+interval '1 hour',
    'reward',case when v_reward.id is null then null else jsonb_build_object('status',v_reward.status,
      'participationOnly',v_reward.participation_only,'choice',v_reward.choice,'bundle',v_reward.reward_payload,
      'rewardBand',v_reward.boss_reward_band,'personalPoints',v_reward.member_event_points,'sigilsGranted',v_reward.sigils_granted,
      'sigils',private.party_event_reward_sigils_v1(v_event.difficulty,v_reward.boss_reward_band,v_reward.participation_only)) end));
end $$;
revoke all on function public.party_event_status_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.party_event_status_server_v1(uuid) to service_role;

-- What the planner needs to size this week's supply orders: the caller's party and each member's
-- gathering levels, read from the saved games. Only the party leader may start the event.
create or replace function public.party_event_planning_server_v1(p_account_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_party public.parties%rowtype;
begin
  if not exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  select p.* into v_party from public.party_members pm join public.parties p on p.id=pm.party_id
  where pm.account_id=p_account_id and pm.left_at is null and p.status='active' limit 1;
  if v_party.id is null then raise exception 'PARTY_EVENT_PARTY_REQUIRED';end if;
  if v_party.leader_account_id is distinct from p_account_id then raise exception 'PARTY_EVENT_LEADER_REQUIRED';end if;
  return jsonb_build_object('partyId',v_party.id,'participants',(
    select coalesce(jsonb_agg(jsonb_build_object('accountId',pm.account_id,'levels',jsonb_build_object(
      'woodcutting',coalesce((select (e->>'level')::integer from jsonb_array_elements(case when jsonb_typeof(s.state->'skills')='array' then s.state->'skills' else '[]'::jsonb end) e where e->>'skillId'='woodcutting' limit 1),1),
      'mining',coalesce((select (e->>'level')::integer from jsonb_array_elements(case when jsonb_typeof(s.state->'skills')='array' then s.state->'skills' else '[]'::jsonb end) e where e->>'skillId'='mining' limit 1),1),
      'herbalism',coalesce((select (e->>'level')::integer from jsonb_array_elements(case when jsonb_typeof(s.state->'skills')='array' then s.state->'skills' else '[]'::jsonb end) e where e->>'skillId'='herbalism' limit 1),1)
    )) order by pm.account_id),'[]'::jsonb)
    from public.party_members pm left join public.online_game_states s on s.account_id=pm.account_id
    where pm.party_id=v_party.id and pm.left_at is null));
end $$;
revoke all on function public.party_event_planning_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.party_event_planning_server_v1(uuid) to service_role;

create or replace function public.party_event_start_server_v1(p_account_id uuid,p_difficulty text,p_seed bigint,p_orders jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_party public.parties%rowtype;
begin
  select p.* into v_party from public.party_members pm join public.parties p on p.id=pm.party_id
  where pm.account_id=p_account_id and pm.left_at is null and p.status='active' limit 1;
  if v_party.id is null then raise exception 'PARTY_EVENT_PARTY_REQUIRED';end if;
  if v_party.leader_account_id is distinct from p_account_id then raise exception 'PARTY_EVENT_LEADER_REQUIRED';end if;
  return private.party_event_create_with_supplies_v2(v_party.id,p_difficulty,p_seed,p_orders);
end $$;
revoke all on function public.party_event_start_server_v1(uuid,text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.party_event_start_server_v1(uuid,text,bigint,jsonb) to service_role;

create or replace function public.party_event_enroll_server_v1(p_account_id uuid,p_event_id uuid)
returns jsonb language sql security definer set search_path='' as $$
  select private.party_weekly_event_enroll_v2(p_event_id,p_account_id);
$$;
create or replace function public.party_event_donate_server_v1(p_account_id uuid,p_order_id uuid,p_quantity integer,p_request_key text)
returns jsonb language sql security definer set search_path='' as $$
  select private.party_weekly_event_supply_donate_v2(p_account_id,p_order_id,p_quantity,p_request_key);
$$;
create or replace function public.party_event_vote_server_v1(p_account_id uuid,p_vote_id uuid,p_choice text)
returns jsonb language sql security definer set search_path='' as $$
  select private.party_weekly_event_cast_vote_v2(p_vote_id,p_account_id,p_choice);
$$;
revoke all on function public.party_event_enroll_server_v1(uuid,uuid),public.party_event_donate_server_v1(uuid,uuid,integer,text),
  public.party_event_vote_server_v1(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.party_event_enroll_server_v1(uuid,uuid),public.party_event_donate_server_v1(uuid,uuid,integer,text),
  public.party_event_vote_server_v1(uuid,uuid,text) to service_role;

-- The two party votes of each story: the route at stage 2 and the finale approach at stage 3.
-- The first option is the default when a vote times out. Votes are the party's story choice; they
-- do not change combat numbers. Labels live in the client (party-event-content.ts).
create or replace function private.party_event_vote_options_v1(p_family text,p_stage smallint)
returns text[] language sql immutable set search_path='' as $$
  select case p_family||':'||p_stage
    when 'broken_caravan:2' then array['guard_the_wagons','chase_the_raiders','scout_the_pass']
    when 'broken_caravan:3' then array['storm_the_camp','ambush_the_warlord']
    when 'nightfall_hunt:2' then array['track_by_moonlight','set_the_snares','drive_the_herd']
    when 'nightfall_hunt:3' then array['corner_the_beast','bait_the_den']
    when 'broken_wards:2' then array['mend_the_runes','hold_the_circle','burn_the_blight']
    when 'broken_wards:3' then array['seal_the_breach','overload_the_wards']
    when 'lost_reliquary:2' then array['map_the_vaults','disarm_the_traps','follow_the_echoes']
    when 'lost_reliquary:3' then array['open_the_reliquary','silence_the_guardian']
  end;
$$;
revoke all on function private.party_event_vote_options_v1(text,smallint) from public,anon,authenticated;
grant execute on function private.party_event_vote_options_v1(text,smallint) to service_role;

-- The saved game the Edge function freezes into a finale loadout. Only for an enrolled member of
-- a still-active event.
create or replace function public.party_event_loadout_source_server_v1(p_account_id uuid,p_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_game public.online_game_states%rowtype;
begin
  if not exists(select 1 from private.party_weekly_event_members_v2 m
    join private.party_weekly_event_instances_v2 i on i.id=m.event_id
    where m.event_id=p_event_id and m.account_id=p_account_id and i.status='active')
  then raise exception 'PARTY_EVENT_MEMBER_NOT_ENROLLED';end if;
  select * into v_game from public.online_game_states where account_id=p_account_id;
  if not found or v_game.state is null or v_game.character_id is null then raise exception 'character_required';end if;
  return jsonb_build_object('state',v_game.state,'revision',v_game.revision,'characterId',v_game.character_id,
    'savedHash',(select l.snapshot_hash from private.party_event_boss_loadouts_v2 l where l.event_id=p_event_id and l.account_id=p_account_id));
end $$;
create or replace function public.party_event_loadout_save_server_v1(
  p_event_id uuid,p_account_id uuid,p_character_id uuid,p_loadout_id text,p_revision integer,p_snapshot_hash text,p_snapshot jsonb
) returns jsonb language sql security definer set search_path='' as $$
  select private.party_event_boss_save_loadout_v2(p_event_id,p_account_id,p_character_id,p_loadout_id,p_revision,p_snapshot_hash,p_snapshot);
$$;
-- Locks the roster of a finished event and returns everything the finale resolver reads.
create or replace function public.party_event_finale_lock_server_v1(p_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_locked jsonb;
begin
  v_locked:=private.party_event_boss_lock_roster_v2(p_event_id);
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id;
  return v_locked||jsonb_build_object('family',v_event.family,'difficulty',v_event.difficulty,'seed',v_event.seed,
    'startsAt',v_event.starts_at,'endsAt',v_event.ends_at,'serverNow',now(),
    'orders',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('stage',o.stage,'kind',o.kind,'preparation',o.preparation,
      'itemId',o.item_id,'category',o.category,'tier',o.tier,'quantity',o.target_quantity,
      'estimatedGatherSeconds',o.estimated_gather_seconds,'donatedQuantity',o.donated_quantity))
      order by o.stage,o.kind,o.item_id),'[]'::jsonb)
      from private.party_weekly_event_supply_orders_v2 o where o.event_id=p_event_id));
end $$;
create or replace function public.party_event_finale_record_server_v1(p_event_id uuid,p_result jsonb)
returns jsonb language sql security definer set search_path='' as $$
  select private.party_event_boss_record_result_v2(p_event_id,p_result);
$$;
revoke all on function public.party_event_loadout_source_server_v1(uuid,uuid),
  public.party_event_loadout_save_server_v1(uuid,uuid,uuid,text,integer,text,jsonb),
  public.party_event_finale_lock_server_v1(uuid),public.party_event_finale_record_server_v1(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.party_event_loadout_source_server_v1(uuid,uuid),
  public.party_event_loadout_save_server_v1(uuid,uuid,uuid,text,integer,text,jsonb),
  public.party_event_finale_lock_server_v1(uuid),public.party_event_finale_record_server_v1(uuid,jsonb) to service_role;

-- The minute tick. Does nothing at all while the event switch is off.
create or replace function private.party_event_tick_v1()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_week timestamptz;
  v_live record;
  v_options text[];
  v_credit jsonb;
  v_expired integer;
  v_honoured integer:=0;
begin
  if not exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled) then return jsonb_build_object('skipped',true);end if;
  -- Verified hunts, gathering and crafting become Event Points.
  v_credit:=private.party_event_process_verified_outbox_v2(100);
  -- Keep every running event moving: open the vote its stage is waiting for, close votes that are
  -- decided or timed out, then advance any stage whose points, supplies and vote are all in.
  for v_live in
    select i.id,i.family,i.stage,
      (select count(*) from private.party_weekly_event_members_v2 m where m.event_id=i.id) as members
    from private.party_weekly_event_instances_v2 i
    where i.status='active' and now()>=i.starts_at and now()<i.ends_at
  loop
    if v_live.stage in (2,3) and v_live.members>=2 and not exists(
      select 1 from private.party_weekly_event_votes_v2 v where v.event_id=v_live.id and v.stage=v_live.stage) then
      v_options:=private.party_event_vote_options_v1(v_live.family,v_live.stage);
      perform private.party_weekly_event_open_vote_v2(v_live.id,v_live.stage,v_options,v_options[1]);
    end if;
    perform private.party_weekly_event_vote_maybe_resolve_v2(v.id)
    from private.party_weekly_event_votes_v2 v where v.event_id=v_live.id and v.status='open';
    perform private.party_weekly_event_maybe_advance_v2(v_live.id);
  end loop;
  -- A finale nobody could resolve (fewer than two saved loadouts) closes without a result.
  update private.party_weekly_event_instances_v2 i set status='expired'
  where i.status='active' and now()>=i.ends_at+interval '3 days'
    and not exists(select 1 from private.party_event_boss_results_v2 r where r.event_id=i.id);
  get diagnostics v_expired=row_count;
  for v_week in
    select distinct e.event_starts_at from private.party_event_boss_leaderboard_entries_v2 e
    where now()>=e.event_starts_at+interval '9 days'
      and not exists(select 1 from private.party_event_honour_runs_v1 h where h.event_starts_at=e.event_starts_at)
  loop
    v_honoured:=v_honoured+private.party_event_award_honours_v1(v_week);
  end loop;
  return jsonb_build_object('skipped',false,'credit',v_credit,'expired',v_expired,'honoured',v_honoured);
end $$;
revoke all on function private.party_event_tick_v1() from public,anon,authenticated;
grant execute on function private.party_event_tick_v1() to service_role;

do $$
begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    if exists(select 1 from cron.job where jobname='veldryn-party-events-v1') then
      perform cron.unschedule('veldryn-party-events-v1');
    end if;
    perform cron.schedule('veldryn-party-events-v1','* * * * *','select private.party_event_tick_v1()');
  end if;
end $$;

commit;
