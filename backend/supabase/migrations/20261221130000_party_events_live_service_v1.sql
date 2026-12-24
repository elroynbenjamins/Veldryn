-- Party Events: the service layer that makes the weekly event playable.
--
-- Adds, on top of the private v2 foundation (20261108*):
--   1. Party Sigils: wallet, ledger and a shop (gear chests, cosmetics, name styles, a companion).
--   2. The Day 8 reward payout: Gold, XP, Renown and Sigils in one transaction.
--   3. Finale rankings for players, and the titles and badge awarded from them.
--   4. Service-role entry points for the co-op Edge function, and the minute tick.
--
-- Nothing here switches the feature on. Three independent switches stay FALSE, and with the gate
-- on the event is still open to testers only (private.party_event_audience_v1, further down):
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
 ('psigil_caravan_border','Caravan Lantern Frame',600,'profile_collectible','unlockedProfileBorderIds','party:broken-caravan:lantern-frame',null,true,true),
 ('psigil_caravan_background','Broken Caravan Road',900,'profile_collectible','unlockedProfileBackgroundIds','party:broken-caravan:road',null,true,true),
 ('psigil_nightfall_border','Moonfang Frame',600,'profile_collectible','unlockedProfileBorderIds','party:nightfall-hunt:moonfang-frame',null,true,true),
 ('psigil_nightfall_background','Nightfall Hunting Grounds',900,'profile_collectible','unlockedProfileBackgroundIds','party:nightfall-hunt:hunting-grounds',null,true,true),
 ('psigil_pet_pack_mule','Lantern Pack Mule',800,'profile_collectible','unlockedCosmeticPetIds','PARTY_PET_CARAVAN_001',null,true,true),
 ('psigil_pet_moon_pup','Moonfang Pup',800,'profile_collectible','unlockedCosmeticPetIds','PARTY_PET_NIGHTFALL_001',null,true,true),
 ('psigil_name_lantern_gold','Lantern Gold',1500,'name_style',null,'party:name:lantern_gold',null,true,true),
 ('psigil_name_moonfang_silver','Moonfang Silver',1500,'name_style',null,'party:name:moonfang_silver',null,true,true),
 ('psigil_name_ward_teal','Wardlight Teal',1500,'name_style',null,'party:name:ward_teal',null,true,true),
 ('psigil_name_reliquary_violet','Reliquary Violet',1500,'name_style',null,'party:name:reliquary_violet',null,true,true),
 ('psigil_name_finale_gradient','Finale Radiance',4500,'name_style',null,'party:name:finale_radiance',null,true,true),
 ('psigil_companion_wardling','Runebound Wardling',2000,'companion',null,'PARTY_COMPANION_WARDLING',null,true,true)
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

-- A gear chest can be bought only by an account whose highest-level character can wear the tier.
-- Wear levels must match PARTY_SIGIL_CHEST_WEAR_LEVEL in party-sigil-shop-v1.ts.
create or replace function private.party_sigil_chest_wear_level_v1(p_tier smallint)
returns integer language sql immutable set search_path='' as $$
  select case p_tier when 2 then 12 when 3 then 26 when 4 then 40 when 5 then 56 end;
$$;
-- The highest level among the account's characters: the active one and every other in the save.
create or replace function private.party_sigil_highest_character_level_v1(p_state jsonb)
returns integer language sql immutable set search_path='' as $$
  select coalesce(max((c.level)::integer),0) from (
    select p_state#>>'{character,level}' as level
    union all
    select e#>>'{character,level}' from jsonb_array_elements(
      case when jsonb_typeof(p_state->'otherCharacters')='array' then p_state->'otherCharacters' else '[]'::jsonb end) e
  ) c where c.level ~ '^[0-9]{1,4}$';
$$;
revoke all on function private.party_sigil_chest_wear_level_v1(smallint) from public,anon,authenticated;
revoke all on function private.party_sigil_highest_character_level_v1(jsonb) from public,anon,authenticated;
grant execute on function private.party_sigil_chest_wear_level_v1(smallint) to service_role;
grant execute on function private.party_sigil_highest_character_level_v1(jsonb) to service_role;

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
    'highestCharacterLevel',coalesce((select private.party_sigil_highest_character_level_v1(g.state)
      from public.online_game_states g where g.account_id=p_account_id),0),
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
    if private.party_sigil_highest_character_level_v1(v_game.state)<private.party_sigil_chest_wear_level_v1(v_offer.gear_tier)
    then raise exception 'party_sigil_chest_level_locked';end if;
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
-- Identical to the live definition (20261129171006: an Ultra Luxe name still comes first) apart
-- from the two Sigil ownership cases at the top of the case.
create or replace function public.guild_identities(p_account_ids uuid[])
returns table(account_id uuid,guild_tag text,guild_tag_color_id text,player_name_style jsonb)
language sql security definer set search_path=''
as $$
  select ids.account_id,g.tag,g.tag_color_id,
    coalesce(private.ultra_luxe_name_style_v1(ids.account_id),case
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
    end)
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
-- A Day 8 reward is Gold and XP (and Party Renown). This replaces the 20261108232000 bundle, which
-- also paid Gem Dust, Companion Essence and Bondstones; those fields stay in the shape, always
-- empty. The third choice is gold only. Must match partyEventRewardBundle in weekly-party-rewards-v2.ts.
create or replace function private.party_event_reward_bundle_v2(
  p_difficulty text,p_band smallint,p_personal_points smallint,p_choice text
) returns jsonb language plpgsql immutable security invoker set search_path='' as $bundle$
declare
  v_mult numeric;
  v_kind text;
  v_gold bigint;
  v_combat_xp bigint:=0;
  v_skill_xp bigint:=0;
  v_renown integer:=0;
begin
  v_mult:=case p_difficulty when 'standard' then 1::numeric when 'veteran' then 1.2::numeric
    when 'heroic' then 1.35::numeric else null end;
  if v_mult is null or p_band is null or p_band not between 1 and 6
    or p_personal_points is null or p_personal_points not between 5 and 60
  then raise exception 'PARTY_EVENT_INVALID_REWARD_SOURCE';end if;
  if p_personal_points<15 then
    if p_choice is not null then raise exception 'PARTY_EVENT_PARTICIPATION_HAS_NO_CACHE';end if;
    v_kind:='participation';
    v_gold:=round((300+p_band*120)*v_mult);
  else
    if p_choice is null or p_choice not in ('warrior','artisan','companion')
    then raise exception 'PARTY_EVENT_INVALID_REWARD_CHOICE';end if;
    v_kind:=p_choice;
    v_gold:=round((1250+p_band*450)*v_mult);
    v_renown:=case p_difficulty when 'standard' then 10 when 'veteran' then 12 else 14 end;
    if p_choice='warrior' then v_combat_xp:=round((1300+p_band*350)*v_mult);
    elsif p_choice='artisan' then v_skill_xp:=round((1800+p_band*450)*v_mult);
    else v_gold:=round((1880+p_band*680)*v_mult);
    end if;
  end if;
  return jsonb_build_object(
    'version','party-event-rewards-v2','kind',v_kind,
    'performanceBand',p_band,'personalPoints',p_personal_points,
    'gold',v_gold,'combatXp',v_combat_xp,'skillXp',v_skill_xp,
    'companionEssence',0,'bondstones',0,
    'partyRenown',v_renown,'materials','{}'::jsonb
  );
end $bundle$;
revoke all on function private.party_event_reward_bundle_v2(text,smallint,smallint,text) from public,anon,authenticated;
grant execute on function private.party_event_reward_bundle_v2(text,smallint,smallint,text) to service_role;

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
  -- Open for this account: the gate is on and the account is in the audience (testers, or everyone).
  v_enabled:=private.party_event_open_for_v1(p_account_id);
  select enabled into v_boards from private.party_event_leaderboard_gate_v2 where id=1;
  v_boards:=coalesce(v_boards,false) and v_enabled;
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
    'contracts',(select coalesce(jsonb_agg(jsonb_build_object('stage',c.stage,'slot',c.slot,'kind',c.kind,
        'targetSeconds',c.target_seconds,'progressSeconds',floor(c.progress_seconds),'completed',c.completed_at is not null,
        'ownSeconds',coalesce(floor(s.seconds),0),'ownPoints',coalesce(s.awarded_points,0)) order by c.stage,c.slot),'[]'::jsonb)
      from private.party_event_contracts_v1 c
      left join private.party_event_contract_shares_v1 s on s.event_id=c.event_id and s.stage=c.stage and s.slot=c.slot and s.account_id=p_account_id
      where c.event_id=v_event.id),
    -- The party path. A node is only named once its fork is decided; an open fork shows signs.
    'path',jsonb_build_object('day',least(7,greatest(1,floor(extract(epoch from now()-v_event.starts_at)/86400)::integer+1)),
      'forks',(select coalesce(jsonb_agg(jsonb_build_object('day',f.day,'status',f.status,'closesAt',f.closes_at,
          'chosenSlot',f.chosen_slot,'node',f.node,'outcome',f.outcome,
          'ownSlot',(select b.slot from private.party_event_path_ballots_v1 b where b.event_id=f.event_id and b.day=f.day and b.account_id=p_account_id),
          'options',(select coalesce(jsonb_agg(jsonb_build_object('slot',o.slot,'sign',o.sign,
              'votes',(select count(*) from private.party_event_path_ballots_v1 b where b.event_id=o.event_id and b.day=o.day and b.slot=o.slot)) order by o.slot),'[]'::jsonb)
            from private.party_event_path_options_v1 o where o.event_id=f.event_id and o.day=f.day)) order by f.day),'[]'::jsonb)
        from private.party_event_path_forks_v1 f where f.event_id=v_event.id)),
    'finale',case when v_result.event_id is null then null else jsonb_build_object('resolvedAt',v_result.resolved_at,
      'tiersCleared',v_result.tiers_cleared,'highestTier',v_result.highest_tier,'rewardBand',v_result.reward_band,
      'bossDamage',v_result.boss_damage,'contributions',v_result.result_json->'contributions',
      -- Every tier fought (time, health left, how it ended) and the beats of the fights worth watching.
      'tiers',v_result.result_json->'tiers','replay',v_result.result_json->'replay'->'tiers') end,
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
  if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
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

-- Supply orders are now sized by quantity, not by gathering time: the story's five resources at
-- 125-250 units per member each (500-1,000 for a full party), plus three optional preparations at
-- half that. This replaces the 20261108203000 definition, whose only difference is the budget
-- check. Must match buildPartyEventSupplyPlan in weekly-party-events-v2.ts.
CREATE OR REPLACE FUNCTION private.party_event_create_with_supplies_v2(
  p_party_id uuid, p_difficulty text, p_seed bigint, p_orders jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $create$
DECLARE
  v_cadence record;
  v_party public.parties%ROWTYPE;
  v_existing private.party_weekly_event_instances_v2%ROWTYPE;
  v_members integer;
  v_target integer;
  v_unit_low integer;
  v_unit_high integer;
  v_required_quantity bigint:=0;
  v_required_count integer:=0;
  v_optional_count integer:=0;
  v_variants text[];
  v_variant text;
  v_row jsonb;
  v_item private.party_event_supply_item_policy_v2%ROWTYPE;
  v_item_id text;
  v_category text;
  v_tier text;
  v_kind text;
  v_preparation text;
  v_stage integer;
  v_quantity integer;
  v_estimated numeric;
  v_expected numeric;
  v_required_seconds numeric:=0;
  v_optional_seconds numeric:=0;
  v_stage_counts integer[]:=ARRAY[0,0,0];
BEGIN
  IF NOT EXISTS(
    SELECT 1 FROM private.party_weekly_event_gate_v2 WHERE id=1 AND enabled
  ) THEN RAISE EXCEPTION 'PARTY_WEEKLY_EVENTS_DISABLED'; END IF;
  IF p_party_id IS NULL OR p_difficulty NOT IN ('standard','veteran','heroic')
    OR p_difficulty IS NULL OR p_seed IS NULL OR p_seed<0
    OR p_orders IS NULL OR jsonb_typeof(p_orders)<>'array'
    OR jsonb_array_length(p_orders) NOT BETWEEN 6 AND 8
  THEN RAISE EXCEPTION 'PARTY_EVENT_INVALID_CREATION_INPUT'; END IF;
  SELECT * INTO v_cadence FROM private.party_event_cadence_v2(now());
  IF NOT v_cadence.active THEN RAISE EXCEPTION 'PARTY_EVENT_NOT_SCHEDULED'; END IF;

  -- Serialize creation with party mutations and against another creation call.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'party-event-create:'||p_party_id::text||':'||v_cadence.event_start::text,0
  ));
  SELECT * INTO v_party FROM public.parties WHERE id=p_party_id FOR UPDATE;
  IF NOT FOUND OR v_party.status<>'active' THEN RAISE EXCEPTION 'PARTY_EVENT_PARTY_INACTIVE'; END IF;
  SELECT * INTO v_existing FROM private.party_weekly_event_instances_v2
  WHERE party_id=p_party_id AND starts_at=v_cadence.event_start FOR UPDATE;
  IF FOUND THEN
    IF v_existing.difficulty<>p_difficulty THEN
      RAISE EXCEPTION 'PARTY_EVENT_ALREADY_STARTED_DIFFERENT_DIFFICULTY';
    END IF;
    RETURN jsonb_build_object('alreadyCreated',true,'eventId',v_existing.id,
      'startsAt',v_existing.starts_at,'endsAt',v_existing.ends_at);
  END IF;

  SELECT count(*) INTO v_members
  FROM public.party_members pm WHERE pm.party_id=p_party_id AND pm.left_at IS NULL;
  IF v_members NOT BETWEEN 2 AND 4 THEN RAISE EXCEPTION 'PARTY_EVENT_REQUIRES_TWO_TO_FOUR'; END IF;
  v_target:=CASE v_members WHEN 2 THEN 100 WHEN 3 THEN 135 ELSE 170 END;
  -- Per member: a Tier 3 order is the smallest a required order can be, a Tier 1 order the largest.
  v_unit_low:=CASE p_difficulty WHEN 'standard' THEN 125 WHEN 'veteran' THEN 150 ELSE 175 END;
  v_unit_high:=CASE p_difficulty WHEN 'standard' THEN 175 WHEN 'veteran' THEN 200 ELSE 250 END;
  v_variants:=CASE v_cadence.family
    WHEN 'broken_caravan' THEN ARRAY['bandits_crossing','fogbound_trail','collapsed_crossing']
    WHEN 'nightfall_hunt' THEN ARRAY['moonfang_pack','hollow_stag','ashclaw_behemoth']
    WHEN 'broken_wards' THEN ARRAY['overgrown_runestones','stormward_spires','blighted_roots']
    ELSE ARRAY['sunken_archive','vault_of_echoes','starlit_crypt'] END;
  v_variant:=v_variants[(p_seed%3+1)::integer];

  INSERT INTO private.party_weekly_event_instances_v2(
    party_id,starts_at,ends_at,family,variation,difficulty,seed,
    member_count,target_points
  ) VALUES (
    p_party_id,v_cadence.event_start,v_cadence.event_end,
    v_cadence.family,v_variant,p_difficulty,p_seed,v_members,v_target
  ) RETURNING * INTO v_existing;

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_orders) LOOP
    v_item_id:=v_row->>'itemId';
    v_stage:=(v_row->>'stage')::integer;
    v_kind:=v_row->>'kind';
    v_preparation:=nullif(v_row->>'preparation','');
    v_category:=v_row->>'category';
    v_tier:=v_row->>'tier';
    v_quantity:=(v_row->>'quantity')::integer;
    v_estimated:=(v_row->>'estimatedGatherSeconds')::numeric;

    SELECT * INTO v_item FROM private.party_event_supply_item_policy_v2
      WHERE item_id=v_item_id AND enabled;
    IF NOT FOUND OR v_stage NOT BETWEEN 1 AND 3
      OR v_kind NOT IN ('required','optional')
      OR v_quantity IS NULL
      -- Two resources that fell back to the same one share an order, hence twice the largest.
      OR (v_kind='required' AND v_quantity NOT BETWEEN v_members*v_unit_low AND v_members*v_unit_high*2)
      OR (v_kind='optional' AND v_quantity NOT BETWEEN v_members*v_unit_low/2 AND (v_members*v_unit_high+1)/2)
      OR v_category IS DISTINCT FROM v_item.category
      OR v_tier IS DISTINCT FROM v_item.tier
      OR ((v_kind='required') IS DISTINCT FROM (v_preparation IS NULL))
      OR (v_kind='optional' AND (v_preparation NOT IN
        ('reinforced','provisions','specialist') OR v_stage<>2))
    THEN RAISE EXCEPTION 'PARTY_EVENT_INVALID_SUPPLY_ORDER'; END IF;

    v_expected:=v_quantity*v_item.expected_seconds_per_item;
    IF v_estimated IS NULL OR abs(v_expected-v_estimated)>0.1 THEN
      RAISE EXCEPTION 'PARTY_EVENT_INVALID_SUPPLY_VALUATION';
    END IF;

    INSERT INTO private.party_weekly_event_supply_orders_v2(
      event_id,stage,kind,preparation,item_id,category,tier,
      target_quantity,estimated_gather_seconds
    ) VALUES (v_existing.id,v_stage,v_kind,v_preparation,
      v_item_id,v_category,v_tier,v_quantity,v_expected);
    IF v_kind='required' THEN
      v_required_seconds:=v_required_seconds+v_expected;
      v_required_quantity:=v_required_quantity+v_quantity;
      v_required_count:=v_required_count+1;
      v_stage_counts[v_stage]:=v_stage_counts[v_stage]+1;
    ELSE
      v_optional_seconds:=v_optional_seconds+v_expected;
      v_optional_count:=v_optional_count+1;
    END IF;
  END LOOP;
  -- Five resources' worth of required supplies across all three stages, and three preparations.
  IF 0=ANY(v_stage_counts) OR v_required_count NOT BETWEEN 3 AND 5 OR v_optional_count<>3
    OR v_required_quantity NOT BETWEEN v_members*v_unit_low*5 AND v_members*v_unit_high*5
  THEN RAISE EXCEPTION 'PARTY_EVENT_SUPPLY_BUDGET_MISMATCH'; END IF;

  -- Atomic enrollment: no partial party is created if a member is bound to
  -- another party event this cycle.
  INSERT INTO private.party_weekly_event_members_v2(event_id,account_id,week_start)
  SELECT v_existing.id,pm.account_id,v_cadence.event_start
  FROM public.party_members pm WHERE pm.party_id=p_party_id AND pm.left_at IS NULL;
  RETURN jsonb_build_object(
    'alreadyCreated',false,'eventId',v_existing.id,'family',v_existing.family,
    'variation',v_variant,'difficulty',p_difficulty,
    'startsAt',v_cadence.event_start,'endsAt',v_cadence.event_end,
    'enrolledMembers',v_members,'requiredSupplySeconds',v_required_seconds,
    'optionalSupplySeconds',v_optional_seconds
  );
END $create$;
REVOKE ALL ON FUNCTION private.party_event_create_with_supplies_v2(uuid,text,bigint,jsonb)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.party_event_create_with_supplies_v2(uuid,text,bigint,jsonb)
  TO service_role;

create or replace function public.party_event_start_server_v1(p_account_id uuid,p_difficulty text,p_seed bigint,p_orders jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_party public.parties%rowtype;v_created jsonb;
begin
  select p.* into v_party from public.party_members pm join public.parties p on p.id=pm.party_id
  where pm.account_id=p_account_id and pm.left_at is null and p.status='active' limit 1;
  if v_party.id is null then raise exception 'PARTY_EVENT_PARTY_REQUIRED';end if;
  if v_party.leader_account_id is distinct from p_account_id then raise exception 'PARTY_EVENT_LEADER_REQUIRED';end if;
  v_created:=private.party_event_create_with_supplies_v2(v_party.id,p_difficulty,p_seed,p_orders);
  -- The event's party contracts are written with it. (The minute tick also does this, as a backstop.)
  if v_created->>'eventId' is not null then perform private.party_event_contracts_ensure_v1((v_created->>'eventId')::uuid);end if;
  return v_created;
end $$;
revoke all on function public.party_event_start_server_v1(uuid,text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.party_event_start_server_v1(uuid,text,bigint,jsonb) to service_role;

create or replace function public.party_event_enroll_server_v1(p_account_id uuid,p_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  return private.party_weekly_event_enroll_v2(p_event_id,p_account_id);
end $$;
create or replace function public.party_event_donate_server_v1(p_account_id uuid,p_order_id uuid,p_quantity integer,p_request_key text)
returns jsonb language sql security definer set search_path='' as $$
  select private.party_weekly_event_supply_donate_v2(p_account_id,p_order_id,p_quantity,p_request_key);
$$;
revoke all on function public.party_event_enroll_server_v1(uuid,uuid),public.party_event_donate_server_v1(uuid,uuid,integer,text)
  from public,anon,authenticated;
grant execute on function public.party_event_enroll_server_v1(uuid,uuid),public.party_event_donate_server_v1(uuid,uuid,integer,text)
  to service_role;

-- The party decides its way through the week on the party path (further down), one fork a day.
-- The older stage votes are not used: a stage advances on its Event Points and required supplies
-- alone. This replaces the advance rule of the private foundation, which waited for a stage 2 vote.
create or replace function private.party_weekly_event_maybe_advance_v2(p_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $advance$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_goal integer;
  v_updated boolean:=false;
begin
  if not exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  if not found or v_event.status<>'active' then raise exception 'PARTY_EVENT_NOT_ACTIVE';end if;
  if now()<v_event.starts_at or now()>=v_event.ends_at+interval '1 hour' then raise exception 'PARTY_EVENT_OUTSIDE_SETTLEMENT_WINDOW';end if;
  loop
    exit when v_event.stage>=3;
    v_goal:=round(v_event.target_points*0.25)::integer+case when v_event.stage=2 then round(v_event.target_points*0.50)::integer else 0 end;
    exit when v_event.event_points<v_goal;
    -- Empty orders must never allow free progress: every stage needs a genuine supply sink.
    exit when not exists(select 1 from private.party_weekly_event_supply_orders_v2 o
      where o.event_id=p_event_id and o.stage=v_event.stage and o.kind='required');
    exit when exists(select 1 from private.party_weekly_event_supply_orders_v2 o
      where o.event_id=p_event_id and o.stage=v_event.stage and o.kind='required' and o.donated_quantity<o.target_quantity);
    update private.party_weekly_event_instances_v2 set stage=stage+1 where id=p_event_id returning * into v_event;
    v_updated:=true;
  end loop;
  return jsonb_build_object('eventId',p_event_id,'stage',v_event.stage,'progress',v_event.event_points,'target',v_event.target_points,
    'advanced',v_updated,'completed',false);
end $advance$;
revoke all on function private.party_weekly_event_maybe_advance_v2(uuid) from public,anon,authenticated;
grant execute on function private.party_weekly_event_maybe_advance_v2(uuid) to service_role;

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

-- ---------------------------------------------------------------------------------------------
-- Party contracts: three shared goals per stage, filled by the party's own verified play.
-- Mirrors PARTY_EVENT_CONTRACT_PLAN and partyEventContractTargetSeconds in weekly-party-events-v2.ts.
-- ---------------------------------------------------------------------------------------------
create table if not exists private.party_event_contracts_v1(
  event_id uuid not null references private.party_weekly_event_instances_v2(id) on delete cascade,
  stage smallint not null check(stage between 1 and 3),
  -- Slots 1-3 are the stage's own contracts; 4-10 are extra ones from the party path (3 + day).
  slot smallint not null check(slot between 1 and 10),
  kind text not null check(kind in ('combat','elite','gathering','crafting')),
  target_seconds integer not null check(target_seconds>0),
  progress_seconds numeric(14,3) not null default 0 check(progress_seconds>=0),
  completed_at timestamptz,
  primary key(event_id,stage,slot)
);
create table if not exists private.party_event_contract_shares_v1(
  event_id uuid not null,stage smallint not null,slot smallint not null,
  account_id uuid not null references auth.users(id) on delete cascade,
  seconds numeric(14,3) not null default 0 check(seconds>=0),
  awarded_points smallint not null default 0 check(awarded_points between 0 and 20),
  primary key(event_id,stage,slot,account_id),
  foreign key(event_id,stage,slot) references private.party_event_contracts_v1(event_id,stage,slot) on delete cascade
);
-- One row per play record already counted, so nothing is counted twice.
create table if not exists private.party_event_contract_receipts_v1(
  event_id uuid not null references private.party_weekly_event_instances_v2(id) on delete cascade,
  account_id uuid not null,
  source_event_id text not null,
  counted boolean not null default true,
  created_at timestamptz not null default now(),
  primary key(event_id,account_id,source_event_id)
);
alter table private.party_event_contracts_v1 enable row level security;
alter table private.party_event_contract_shares_v1 enable row level security;
alter table private.party_event_contract_receipts_v1 enable row level security;
revoke all on private.party_event_contracts_v1,private.party_event_contract_shares_v1,private.party_event_contract_receipts_v1 from public,anon,authenticated;
grant all on private.party_event_contracts_v1,private.party_event_contract_shares_v1,private.party_event_contract_receipts_v1 to service_role;

create or replace function private.party_event_contract_kinds_v1(p_family text,p_stage smallint)
returns text[] language sql immutable set search_path='' as $$
  select case p_family
    when 'broken_caravan' then case p_stage when 1 then array['gathering','crafting','combat'] when 2 then array['crafting','combat','gathering'] else array['combat','elite','crafting'] end
    when 'nightfall_hunt' then case p_stage when 1 then array['combat','gathering','elite'] when 2 then array['combat','elite','crafting'] else array['elite','combat','gathering'] end
    when 'broken_wards' then case p_stage when 1 then array['gathering','crafting','combat'] when 2 then array['crafting','gathering','elite'] else array['crafting','elite','combat'] end
    when 'lost_reliquary' then case p_stage when 1 then array['combat','crafting','gathering'] when 2 then array['gathering','elite','combat'] else array['elite','crafting','gathering'] end
  end
$$;
create or replace function private.party_event_contract_target_v1(p_kind text,p_difficulty text,p_members integer,p_stage smallint)
returns integer language sql immutable set search_path='' as $$
  select (case p_kind when 'combat' then 90 when 'gathering' then 90 when 'crafting' then 60 when 'elite' then 30 end)*60*p_members
    *(case p_difficulty when 'standard' then 100 when 'veteran' then 140 when 'heroic' then 180 end)
    *(case p_stage when 1 then 80 when 2 then 100 else 120 end)/10000
$$;

-- Writes an event's nine contracts once; safe to call again.
create or replace function private.party_event_contracts_ensure_v1(p_event_id uuid)
returns void language sql security definer set search_path='' as $$
  insert into private.party_event_contracts_v1(event_id,stage,slot,kind,target_seconds)
  select i.id,s.stage,k.slot,k.kind,private.party_event_contract_target_v1(k.kind,i.difficulty,i.member_count,s.stage)
  from private.party_weekly_event_instances_v2 i
  cross join (select generate_series(1,3)::smallint as stage) s
  cross join lateral unnest(private.party_event_contract_kinds_v1(i.family,s.stage)) with ordinality as k(kind,slot)
  where i.id=p_event_id
  on conflict do nothing
$$;

-- Counts one verified play record toward the contracts of the stage the event is in. Everything
-- about the play (who, what kind, how long) is read from the server's own settlement record.
create or replace function private.party_event_contract_record_v1(p_event_id uuid,p_source_event_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_source public.social_contribution_outbox%rowtype;
  v_contract private.party_event_contracts_v1%rowtype;
  v_share record;
  v_seconds numeric;
  v_units numeric;
  v_total numeric;
  v_add numeric;
  v_activity text;
  v_combat boolean;
  v_elite boolean;
  v_crafting boolean;
  v_gathering boolean;
  v_points integer;
  v_awarded integer;
  v_completed integer:=0;
begin
  select * into v_source from public.social_contribution_outbox where source_event_id=p_source_event_id for share;
  if not found then raise exception 'PARTY_EVENT_UNVERIFIED_SOURCE';end if;
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  if not found or v_event.status<>'active' then raise exception 'PARTY_EVENT_NOT_ACTIVE';end if;
  if v_source.party_id_at_settlement is distinct from v_event.party_id
    or v_source.created_at<v_event.starts_at or v_source.created_at>=v_event.ends_at then raise exception 'PARTY_EVENT_SOURCE_PARTY_MISMATCH';end if;
  if not exists(select 1 from private.party_weekly_event_members_v2 m
    where m.event_id=p_event_id and m.account_id=v_source.account_id and m.joined_at<=v_source.created_at) then
    raise exception 'PARTY_EVENT_ACCOUNT_NOT_ENROLLED';end if;
  insert into private.party_event_contract_receipts_v1(event_id,account_id,source_event_id)
  values(p_event_id,v_source.account_id,p_source_event_id) on conflict do nothing;
  if not found then return jsonb_build_object('alreadyProcessed',true,'completed',0);end if;

  if coalesce(v_source.event_json#>>'{profile,category}','') not in ('combat','skilling')
    or jsonb_typeof(v_source.event_json->'units')<>'number'
    or jsonb_typeof(v_source.event_json#>'{profile,expectedSecondsPerUnit}')<>'number' then
    raise exception 'PARTY_EVENT_INVALID_SETTLEMENT_PAYLOAD';end if;
  v_seconds:=(v_source.event_json#>>'{profile,expectedSecondsPerUnit}')::numeric;
  v_units:=(v_source.event_json->>'units')::numeric;
  if v_seconds<=0 or v_seconds>3600 or v_units<1 or v_units>100000 or v_units<>trunc(v_units) or v_seconds*v_units>108000 then
    raise exception 'PARTY_EVENT_INVALID_ACTIVITY_DURATION';end if;
  v_total:=v_seconds*v_units;
  v_activity:=coalesce(v_source.event_json->>'activityKind','');
  v_combat:=v_source.event_json#>>'{profile,category}'='combat';
  v_elite:=v_combat and coalesce(v_source.event_json#>>'{profile,challenge}','') in ('elite','boss');
  v_crafting:=not v_combat and v_activity in ('crafting','processing','alchemy');
  v_gathering:=not v_combat and v_activity in ('gathering','fishing','hunting');

  perform private.party_event_contracts_ensure_v1(p_event_id);
  for v_contract in
    select * from private.party_event_contracts_v1 c
    where c.event_id=p_event_id and (c.stage=v_event.stage or c.slot>3) and c.completed_at is null
      and ((c.kind='combat' and v_combat) or (c.kind='elite' and v_elite) or (c.kind='crafting' and v_crafting) or (c.kind='gathering' and v_gathering))
    order by c.slot for update
  loop
    v_add:=least(v_total,v_contract.target_seconds-v_contract.progress_seconds);
    continue when v_add<=0;
    insert into private.party_event_contract_shares_v1(event_id,stage,slot,account_id,seconds)
    values(p_event_id,v_contract.stage,v_contract.slot,v_source.account_id,v_add)
    on conflict(event_id,stage,slot,account_id) do update set seconds=private.party_event_contract_shares_v1.seconds+excluded.seconds;
    update private.party_event_contracts_v1 set progress_seconds=progress_seconds+v_add,
      completed_at=case when progress_seconds+v_add>=target_seconds then now() end
    where event_id=p_event_id and stage=v_contract.stage and slot=v_contract.slot;
    continue when v_contract.progress_seconds+v_add<v_contract.target_seconds;

    -- Completed: every member who did at least a quarter of an equal share earns Event Points.
    v_completed:=v_completed+1;v_awarded:=0;
    for v_share in
      select s.account_id,m.special_points from private.party_event_contract_shares_v1 s
      join private.party_weekly_event_members_v2 m on m.event_id=s.event_id and m.account_id=s.account_id
      where s.event_id=p_event_id and s.stage=v_contract.stage and s.slot=v_contract.slot
        and s.seconds*v_event.member_count*4>=v_contract.target_seconds
      order by s.account_id for update of m
    loop
      v_points:=least(2,20-v_share.special_points);
      continue when v_points<=0;
      update private.party_weekly_event_members_v2 set special_points=special_points+v_points
      where event_id=p_event_id and account_id=v_share.account_id;
      update private.party_event_contract_shares_v1 set awarded_points=v_points
      where event_id=p_event_id and stage=v_contract.stage and slot=v_contract.slot and account_id=v_share.account_id;
      v_awarded:=v_awarded+v_points;
    end loop;
    update private.party_weekly_event_instances_v2 set event_points=least(target_points,event_points+v_awarded) where id=p_event_id;
  end loop;
  return jsonb_build_object('alreadyProcessed',false,'completed',v_completed);
end $$;

create or replace function private.party_event_contracts_process_v1(p_limit integer default 100)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_source record;
  v_response jsonb;
  v_processed integer:=0;
  v_completed integer:=0;
  v_rejected integer:=0;
begin
  if p_limit is null or p_limit not between 1 and 500 then raise exception 'PARTY_EVENT_INVALID_BATCH_LIMIT';end if;
  for v_source in
    select o.source_event_id,o.account_id,e.id as event_id
    from public.social_contribution_outbox o
    join private.party_weekly_event_instances_v2 e on e.party_id=o.party_id_at_settlement
      and o.created_at>=e.starts_at and o.created_at<e.ends_at
    join private.party_weekly_event_members_v2 m on m.event_id=e.id and m.account_id=o.account_id and o.created_at>=m.joined_at
    where e.status='active' and o.created_at>=now()-interval '8 days' and o.status in ('processed','processing','pending')
      and not exists(select 1 from private.party_event_contract_receipts_v1 r
        where r.event_id=e.id and r.account_id=o.account_id and r.source_event_id=o.source_event_id)
    order by o.created_at,o.source_event_id limit p_limit
  loop
    begin
      v_response:=private.party_event_contract_record_v1(v_source.event_id,v_source.source_event_id);
      v_processed:=v_processed+1;v_completed:=v_completed+coalesce((v_response->>'completed')::integer,0);
    exception when others then
      -- A record that cannot be counted is marked so it is not tried every minute.
      insert into private.party_event_contract_receipts_v1(event_id,account_id,source_event_id,counted)
      values(v_source.event_id,v_source.account_id,v_source.source_event_id,false) on conflict do nothing;
      v_rejected:=v_rejected+1;
    end;
  end loop;
  return jsonb_build_object('processed',v_processed,'completed',v_completed,'rejected',v_rejected);
end $$;
revoke all on function private.party_event_contract_kinds_v1(text,smallint),private.party_event_contract_target_v1(text,text,integer,smallint),
  private.party_event_contracts_ensure_v1(uuid),private.party_event_contract_record_v1(uuid,text),
  private.party_event_contracts_process_v1(integer) from public,anon,authenticated;
grant execute on function private.party_event_contract_kinds_v1(text,smallint),private.party_event_contract_target_v1(text,text,integer,smallint),
  private.party_event_contracts_ensure_v1(uuid),private.party_event_contract_record_v1(uuid,text),
  private.party_event_contracts_process_v1(integer) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Party path: once a day the party votes on one of three hidden ways forward.
-- A fork shows three signs; the node behind each is rolled here when the fork opens and is only
-- handed out once the vote is decided. What a fork offers depends on every earlier choice.
-- Mirrors weekly-party-path-v1.ts (sign table, cache and toll shares, bonus contract size).
-- ---------------------------------------------------------------------------------------------
create table if not exists private.party_event_path_forks_v1(
  event_id uuid not null references private.party_weekly_event_instances_v2(id) on delete cascade,
  day smallint not null check(day between 1 and 6),
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  status text not null default 'open' check(status in ('open','resolved')),
  chosen_slot smallint check(chosen_slot between 1 and 3),
  node text check(node in ('contract','cache','toll','camp','shrine','plunder','ambush','encounter','elite')),
  outcome jsonb,
  resolved_at timestamptz,
  primary key(event_id,day),
  check((status='open' and chosen_slot is null and node is null) or (status='resolved' and chosen_slot is not null and node is not null))
);
create table if not exists private.party_event_path_options_v1(
  event_id uuid not null,day smallint not null,
  slot smallint not null check(slot between 1 and 3),
  sign text not null check(sign in ('contract','cache','camp','danger','unknown')),
  node text not null check(node in ('contract','cache','toll','camp','shrine','plunder','ambush','encounter','elite')),
  primary key(event_id,day,slot),
  unique(event_id,day,sign),
  foreign key(event_id,day) references private.party_event_path_forks_v1(event_id,day) on delete cascade
);
create table if not exists private.party_event_path_ballots_v1(
  event_id uuid not null,day smallint not null,
  account_id uuid not null references auth.users(id) on delete cascade,
  slot smallint not null check(slot between 1 and 3),
  cast_at timestamptz not null default now(),
  primary key(event_id,day,account_id),
  foreign key(event_id,day) references private.party_event_path_forks_v1(event_id,day) on delete cascade
);
alter table private.party_event_path_forks_v1 enable row level security;
alter table private.party_event_path_options_v1 enable row level security;
alter table private.party_event_path_ballots_v1 enable row level security;
revoke all on private.party_event_path_forks_v1,private.party_event_path_options_v1,private.party_event_path_ballots_v1 from public,anon,authenticated;
grant all on private.party_event_path_forks_v1,private.party_event_path_options_v1,private.party_event_path_ballots_v1 to service_role;

-- A repeatable roll from a text key: the same event, day and earlier choices always roll the same.
create or replace function private.party_event_path_roll_v1(p_key text)
returns integer language sql immutable set search_path='' as $$
  select ('x'||substr(md5(p_key),1,7))::bit(28)::integer
$$;
-- The node a sign hides for a roll of 0-99. Must match PARTY_EVENT_PATH_SIGN_TABLE.
create or replace function private.party_event_path_node_v1(p_sign text,p_roll integer)
returns text language sql immutable set search_path='' as $$
  select case p_sign
    when 'contract' then 'contract'
    when 'cache' then case when p_roll<75 then 'cache' else 'toll' end
    when 'camp' then case when p_roll<70 then 'camp' else 'shrine' end
    when 'danger' then case when p_roll<30 then 'plunder' when p_roll<60 then 'encounter' when p_roll<85 then 'ambush' else 'elite' end
    when 'unknown' then case when p_roll<20 then 'plunder' when p_roll<40 then 'ambush' when p_roll<55 then 'encounter' when p_roll<65 then 'elite'
      when p_roll<75 then 'shrine' when p_roll<83 then 'cache' when p_roll<90 then 'toll' when p_roll<97 then 'contract' else 'camp' end
  end
$$;

-- Opens today's fork for a running event, once the earlier ones are decided. Returns the day
-- opened, or null when there was nothing to open.
create or replace function private.party_event_path_open_v1(p_event_id uuid)
returns smallint language plpgsql security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_day smallint;
  v_path text;
begin
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  if not found or v_event.status<>'active' or now()<v_event.starts_at or now()>=v_event.ends_at then return null;end if;
  v_day:=(floor(extract(epoch from now()-v_event.starts_at)/86400)::integer+1)::smallint;
  -- Six forks, one a day; the seventh day has none: it is the day of the finale.
  if v_day>6 then return null;end if;
  if exists(select 1 from private.party_event_path_forks_v1 f where f.event_id=p_event_id and (f.day>=v_day or f.status='open')) then return null;end if;
  select coalesce(string_agg(f.day||'-'||f.chosen_slot,',' order by f.day),'') into v_path
  from private.party_event_path_forks_v1 f where f.event_id=p_event_id;
  insert into private.party_event_path_forks_v1(event_id,day,opens_at,closes_at)
  values(p_event_id,v_day,now(),least(v_event.ends_at,v_event.starts_at+make_interval(days=>v_day)));
  insert into private.party_event_path_options_v1(event_id,day,slot,sign,node)
  select p_event_id,v_day,(row_number() over(order by t.roll,t.sign))::smallint,t.sign,
    private.party_event_path_node_v1(t.sign,private.party_event_path_roll_v1(v_event.seed||':'||v_day||':'||v_path||':'||t.sign||':node')%100)
  from (select s.sign,private.party_event_path_roll_v1(v_event.seed||':'||v_day||':'||v_path||':'||s.sign) as roll
    from unnest(array['contract','cache','camp','danger','unknown']) as s(sign) order by 2,1 limit 3) t;
  return v_day;
end $$;

-- Decides a fork once every member has voted or its day is over, and applies what the chosen
-- node does during the week. Most votes win; a tie goes to the leader's choice, then the first path.
create or replace function private.party_event_path_resolve_v1(p_event_id uuid,p_day smallint,p_force boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_fork private.party_event_path_forks_v1%rowtype;
  v_order private.party_weekly_event_supply_orders_v2%rowtype;
  v_members integer;
  v_ballots integer;
  v_top integer;
  v_slot smallint;
  v_node text;
  v_kind text;
  v_target integer;
  v_delta integer;
  v_outcome jsonb:='{}'::jsonb;
begin
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  if not found then return jsonb_build_object('resolved',false);end if;
  select * into v_fork from private.party_event_path_forks_v1 where event_id=p_event_id and day=p_day for update;
  if not found then return jsonb_build_object('resolved',false);end if;
  if v_fork.status='resolved' then return jsonb_build_object('resolved',true,'slot',v_fork.chosen_slot,'node',v_fork.node);end if;
  select count(*) into v_members from private.party_weekly_event_members_v2 m where m.event_id=p_event_id;
  select count(*),max(c.votes) into v_ballots,v_top from (
    select count(*) as votes from private.party_event_path_ballots_v1 b where b.event_id=p_event_id and b.day=p_day group by b.slot) c;
  select count(*) into v_ballots from private.party_event_path_ballots_v1 b where b.event_id=p_event_id and b.day=p_day;
  if not p_force and now()<v_fork.closes_at and v_ballots<v_members then return jsonb_build_object('resolved',false);end if;

  if v_top is null then
    -- Nobody voted: the trail picks for the party.
    v_slot:=(1+private.party_event_path_roll_v1(v_event.seed||':'||p_day||':nobody')%3)::smallint;
  else
    select b.slot into v_slot from private.party_event_path_ballots_v1 b
    where b.event_id=p_event_id and b.day=p_day
      and b.account_id=(select p.leader_account_id from public.parties p where p.id=v_event.party_id)
      and (select count(*) from private.party_event_path_ballots_v1 x where x.event_id=p_event_id and x.day=p_day and x.slot=b.slot)=v_top;
    if v_slot is null then
      select c.slot into v_slot from (select b.slot,count(*) as votes from private.party_event_path_ballots_v1 b
        where b.event_id=p_event_id and b.day=p_day group by b.slot) c where c.votes=v_top order by c.slot limit 1;
    end if;
  end if;
  select o.node into v_node from private.party_event_path_options_v1 o where o.event_id=p_event_id and o.day=p_day and o.slot=v_slot;

  if v_node='contract' then
    -- One extra contract at half the usual time. It can be filled in any stage.
    v_kind:=(array['combat','gathering','crafting','elite'])[1+private.party_event_path_roll_v1(v_event.seed||':'||p_day||':kind')%4];
    v_target:=greatest(60,private.party_event_contract_target_v1(v_kind,v_event.difficulty,v_event.member_count,v_event.stage)*50/100);
    insert into private.party_event_contracts_v1(event_id,stage,slot,kind,target_seconds)
    values(p_event_id,v_event.stage,(3+p_day)::smallint,v_kind,v_target) on conflict do nothing;
    v_outcome:=jsonb_build_object('kind',v_kind,'targetSeconds',v_target);
  elsif v_node in ('encounter','elite') then
    -- A fight. The Edge function fights it with the members' saved characters and records the result.
    v_outcome:=jsonb_build_object('pending',true,'tier',1+(p_day-1)/2+case when v_node='elite' then 2 else 0 end);
  elsif v_node in ('cache','toll') then
    -- The required order with the most still to deliver, this stage first.
    select * into v_order from private.party_weekly_event_supply_orders_v2 o
    where o.event_id=p_event_id and o.kind='required' and o.stage>=v_event.stage
      and o.target_quantity>greatest(o.donated_quantity,1)
    order by o.stage,(o.target_quantity-o.donated_quantity) desc,o.item_id limit 1 for update;
    if found and v_node='cache' then
      v_delta:=least(v_order.target_quantity-greatest(v_order.donated_quantity,1),ceil(v_order.target_quantity*40/100.0)::integer);
      update private.party_weekly_event_supply_orders_v2 set target_quantity=target_quantity-v_delta where id=v_order.id;
      v_outcome:=jsonb_build_object('itemId',v_order.item_id,'quantity',v_delta);
    elsif found then
      v_delta:=least(1000000-v_order.target_quantity,ceil(v_order.target_quantity*25/100.0)::integer);
      update private.party_weekly_event_supply_orders_v2 set target_quantity=target_quantity+v_delta where id=v_order.id;
      v_outcome:=jsonb_build_object('itemId',v_order.item_id,'quantity',v_delta);
    elsif v_node='cache' then
      -- Nothing left to lift: the party gets Event Points instead.
      update private.party_weekly_event_instances_v2 set event_points=least(target_points,event_points+3) where id=p_event_id;
      v_outcome:=jsonb_build_object('points',3);
    end if;
  end if;
  update private.party_event_path_forks_v1 set status='resolved',chosen_slot=v_slot,node=v_node,outcome=v_outcome,resolved_at=now()
  where event_id=p_event_id and day=p_day;
  return jsonb_build_object('resolved',true,'slot',v_slot,'node',v_node);
end $$;

create or replace function public.party_event_path_vote_server_v1(p_account_id uuid,p_event_id uuid,p_day integer,p_slot integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_event private.party_weekly_event_instances_v2%rowtype;
begin
  if not exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  if p_day is null or p_day not between 1 and 6 or p_slot is null or p_slot not between 1 and 3 then raise exception 'PARTY_EVENT_PATH_INVALID';end if;
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  if not found or v_event.status<>'active' then raise exception 'PARTY_EVENT_NOT_ACTIVE';end if;
  if not exists(select 1 from private.party_weekly_event_members_v2 m where m.event_id=p_event_id and m.account_id=p_account_id) then
    raise exception 'PARTY_EVENT_MEMBER_NOT_ENROLLED';end if;
  if not exists(select 1 from private.party_event_path_forks_v1 f
    where f.event_id=p_event_id and f.day=p_day and f.status='open' and now()<f.closes_at) then raise exception 'PARTY_EVENT_PATH_CLOSED';end if;
  insert into private.party_event_path_ballots_v1(event_id,day,account_id,slot) values(p_event_id,p_day::smallint,p_account_id,p_slot::smallint)
  on conflict(event_id,day,account_id) do update set slot=excluded.slot,cast_at=now();
  return private.party_event_path_resolve_v1(p_event_id,p_day::smallint)||jsonb_build_object('voted',true);
end $$;
-- An encounter waiting to be fought: the saved characters and what the fight needs. Read only.
create or replace function public.party_event_path_encounter_source_server_v1(p_event_id uuid,p_day integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_fork private.party_event_path_forks_v1%rowtype;
begin
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id;
  select * into v_fork from private.party_event_path_forks_v1 where event_id=p_event_id and day=p_day;
  if v_event.id is null or v_fork.event_id is null or v_fork.status<>'resolved' or v_fork.node not in ('encounter','elite')
    or coalesce(v_fork.outcome->>'pending','')<>'true' then return jsonb_build_object('pending',false);end if;
  return jsonb_build_object('pending',true,'day',v_fork.day,'elite',v_fork.node='elite','family',v_event.family,
    'difficulty',v_event.difficulty,'seed',v_event.seed,'startsAt',v_event.starts_at,'endsAt',v_event.ends_at,
    'roster',(select coalesce(jsonb_agg(l.snapshot_json order by l.account_id),'[]'::jsonb)
      from private.party_event_boss_loadouts_v2 l where l.event_id=p_event_id));
end $$;
-- Writes an encounter's result once. A win pays the party Event Points here; the finale edge is
-- read from the fork by the finale lock. Points must match PARTY_EVENT_PATH_ENCOUNTER_POINTS.
create or replace function public.party_event_path_encounter_record_server_v1(p_event_id uuid,p_day integer,p_result jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_fork private.party_event_path_forks_v1%rowtype;
  v_fought boolean;
  v_won boolean;
  v_points integer:=0;
begin
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  select * into v_fork from private.party_event_path_forks_v1 where event_id=p_event_id and day=p_day for update;
  if v_event.id is null or v_fork.event_id is null or v_fork.status<>'resolved' or v_fork.node not in ('encounter','elite') then
    raise exception 'PARTY_EVENT_PATH_INVALID';end if;
  if coalesce(v_fork.outcome->>'pending','')<>'true' then return jsonb_build_object('alreadyRecorded',true);end if;
  if jsonb_typeof(p_result) is distinct from 'object' or jsonb_typeof(p_result->'fought') is distinct from 'boolean'
    or jsonb_typeof(p_result->'won') is distinct from 'boolean' or jsonb_typeof(p_result->'bossLeft') is distinct from 'number'
    or (p_result->>'bossLeft')::numeric not between 0 and 1000 or octet_length(p_result::text)>40000 then raise exception 'PARTY_EVENT_PATH_INVALID_RESULT';end if;
  v_fought:=(p_result->>'fought')::boolean;
  v_won:=v_fought and (p_result->>'won')::boolean;
  if (p_result->>'won')::boolean and (p_result->>'bossLeft')::numeric>0 then raise exception 'PARTY_EVENT_PATH_INVALID_RESULT';end if;
  if v_won and v_event.status='active' then
    v_points:=case when v_fork.node='elite' then 5 else 3 end;
    update private.party_weekly_event_instances_v2 set event_points=least(target_points,event_points+v_points) where id=p_event_id;
  end if;
  update private.party_event_path_forks_v1 set outcome=jsonb_strip_nulls(jsonb_build_object('tier',(v_fork.outcome->>'tier')::integer,
    'fought',v_fought,'won',v_won,'points',nullif(v_points,0),'bossLeft',(p_result->>'bossLeft')::integer,
    'durationMs',p_result->'durationMs','replay',case when v_fought then p_result->'replay' end))
  where event_id=p_event_id and day=p_day;
  return jsonb_build_object('alreadyRecorded',false,'won',v_won,'points',v_points);
end $$;
revoke all on function public.party_event_path_encounter_source_server_v1(uuid,integer),
  public.party_event_path_encounter_record_server_v1(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.party_event_path_encounter_source_server_v1(uuid,integer),
  public.party_event_path_encounter_record_server_v1(uuid,integer,jsonb) to service_role;
revoke all on function private.party_event_path_roll_v1(text),private.party_event_path_node_v1(text,integer),
  private.party_event_path_open_v1(uuid),private.party_event_path_resolve_v1(uuid,smallint,boolean),
  public.party_event_path_vote_server_v1(uuid,uuid,integer,integer) from public,anon,authenticated;
grant execute on function private.party_event_path_roll_v1(text),private.party_event_path_node_v1(text,integer),
  private.party_event_path_open_v1(uuid),private.party_event_path_resolve_v1(uuid,smallint,boolean),
  public.party_event_path_vote_server_v1(uuid,uuid,integer,integer) to service_role;

-- With the path in place the event start also opens the first fork, and the finale lock decides
-- any fork still open and hands the walked nodes to the resolver.
create or replace function public.party_event_start_server_v1(p_account_id uuid,p_difficulty text,p_seed bigint,p_orders jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_party public.parties%rowtype;v_created jsonb;
begin
  if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  select p.* into v_party from public.party_members pm join public.parties p on p.id=pm.party_id
  where pm.account_id=p_account_id and pm.left_at is null and p.status='active' limit 1;
  if v_party.id is null then raise exception 'PARTY_EVENT_PARTY_REQUIRED';end if;
  if v_party.leader_account_id is distinct from p_account_id then raise exception 'PARTY_EVENT_LEADER_REQUIRED';end if;
  v_created:=private.party_event_create_with_supplies_v2(v_party.id,p_difficulty,p_seed,p_orders);
  -- The event's party contracts and its first fork are written with it. (The minute tick also does this, as a backstop.)
  if v_created->>'eventId' is not null then
    perform private.party_event_contracts_ensure_v1((v_created->>'eventId')::uuid);
    perform private.party_event_path_open_v1((v_created->>'eventId')::uuid);
  end if;
  return v_created;
end $$;
create or replace function public.party_event_finale_lock_server_v1(p_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_locked jsonb;
begin
  v_locked:=private.party_event_boss_lock_roster_v2(p_event_id);
  perform private.party_event_path_resolve_v1(p_event_id,f.day,true)
  from private.party_event_path_forks_v1 f where f.event_id=p_event_id and f.status='open';
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id;
  return v_locked||jsonb_build_object('family',v_event.family,'difficulty',v_event.difficulty,'seed',v_event.seed,
    'startsAt',v_event.starts_at,'endsAt',v_event.ends_at,'serverNow',now(),
    -- A fought encounter goes in as won or lost; one never fought changes nothing.
    'path',(select coalesce(jsonb_agg(case when f.node in ('encounter','elite') and (f.outcome->>'fought')='true'
        then f.node||case when (f.outcome->>'won')='true' then '_won' else '_lost' end else f.node end order by f.day),'[]'::jsonb)
      from private.party_event_path_forks_v1 f
      where f.event_id=p_event_id and f.status='resolved'),
    'orders',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('stage',o.stage,'kind',o.kind,'preparation',o.preparation,
      'itemId',o.item_id,'category',o.category,'tier',o.tier,'quantity',o.target_quantity,
      'estimatedGatherSeconds',o.estimated_gather_seconds,'donatedQuantity',o.donated_quantity))
      order by o.stage,o.kind,o.item_id),'[]'::jsonb)
      from private.party_weekly_event_supply_orders_v2 o where o.event_id=p_event_id));
end $$;

-- The minute tick. Does nothing at all while the event switch is off.
create or replace function private.party_event_tick_v1()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_week timestamptz;
  v_live record;
  v_options text[];
  v_credit jsonb;
  v_contracts jsonb;
  v_expired integer;
  v_honoured integer:=0;
begin
  if not exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled) then return jsonb_build_object('skipped',true);end if;
  -- Verified hunts, gathering and crafting become Event Points.
  v_credit:=private.party_event_process_verified_outbox_v2(100);
  -- The same play fills the party contracts of the stage each event is in.
  perform private.party_event_contracts_ensure_v1(i.id) from private.party_weekly_event_instances_v2 i
  where i.status='active' and now()>=i.starts_at and now()<i.ends_at
    and not exists(select 1 from private.party_event_contracts_v1 c where c.event_id=i.id);
  v_contracts:=private.party_event_contracts_process_v1(100);
  -- Keep every running event moving: decide and open the forks of the party path, then advance any
  -- stage whose points and supplies are in.
  for v_live in
    select i.id,i.family,i.stage,
      (select count(*) from private.party_weekly_event_members_v2 m where m.event_id=i.id) as members
    from private.party_weekly_event_instances_v2 i
    where i.status='active' and now()>=i.starts_at and now()<i.ends_at
  loop
    -- The party path: decide a fork everyone voted on or whose day is over, then open today's.
    perform private.party_event_path_resolve_v1(v_live.id,f.day)
    from private.party_event_path_forks_v1 f where f.event_id=v_live.id and f.status='open';
    perform private.party_event_path_open_v1(v_live.id);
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
  return jsonb_build_object('skipped',false,'credit',v_credit,'contracts',v_contracts,'expired',v_expired,'honoured',v_honoured);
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


-- ---------------------------------------------------------------------------------------------
-- Who the event is open for.
-- The gate (private.party_weekly_event_gate_v2) switches the machinery on. The audience decides who
-- sees it: only the accounts in private.party_event_testers_v1 until 'everyone' is set. So turning
-- the gate on opens Party Events to nobody but testers; release is
--   update private.party_event_audience_v1 set everyone=true;
-- For anyone outside the audience the status says "not released" (the app then shows nothing), and
-- planning, starting and joining an event are refused. Nothing else can be reached without an event.
-- ---------------------------------------------------------------------------------------------
create table if not exists private.party_event_audience_v1(
  id smallint primary key default 1 check(id=1),
  everyone boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into private.party_event_audience_v1(id,everyone) values(1,false) on conflict(id) do nothing;
create table if not exists private.party_event_testers_v1(
  account_id uuid primary key references auth.users(id) on delete cascade,
  note text,
  added_at timestamptz not null default now()
);
alter table private.party_event_audience_v1 enable row level security;
alter table private.party_event_testers_v1 enable row level security;
revoke all on private.party_event_audience_v1,private.party_event_testers_v1 from public,anon,authenticated;

create or replace function private.party_event_open_for_v1(p_account_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled)
    and (exists(select 1 from private.party_event_audience_v1 where id=1 and everyone)
      or exists(select 1 from private.party_event_testers_v1 where account_id=p_account_id));
$$;
revoke all on function private.party_event_open_for_v1(uuid) from public,anon,authenticated;

-- ---------------------------------------------------------------------------------------------
-- The event's flag in the social answer.
-- The app already asks public.social_notification_snapshot_v1 for its badges. The Party Event's
-- "needs you" flag rides along, so the dot costs no request of its own.
-- ---------------------------------------------------------------------------------------------
-- True when the caller's event has something with a deadline waiting for them: an open fork of the
-- party path without their vote, or a reward not yet collected. Reads only; it says nothing about
-- anyone but the caller. Mirrors partyEventNeedsAttention in the app.
create or replace function public.party_event_attention_v1()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_uid uuid:=auth.uid();
  v_enabled boolean:=false;
  v_event private.party_weekly_event_instances_v2%rowtype;
begin
  if v_uid is null then raise exception 'authentication_required';end if;
  v_enabled:=private.party_event_open_for_v1(v_uid);
  if not coalesce(v_enabled,false) then return jsonb_build_object('released',false,'attention',false);end if;
  -- The same event the status shows: the latest one this account is enrolled in.
  select i.* into v_event from private.party_weekly_event_members_v2 m
  join private.party_weekly_event_instances_v2 i on i.id=m.event_id
  where m.account_id=v_uid order by i.starts_at desc limit 1;
  if v_event.id is null then return jsonb_build_object('released',true,'attention',false);end if;
  return jsonb_build_object('released',true,'attention',
    exists(select 1 from private.party_weekly_event_reward_entitlements_v2 r
      where r.event_id=v_event.id and r.account_id=v_uid and r.status<>'granted')
    or (v_event.status='active' and now()>=v_event.starts_at and now()<v_event.ends_at
      and exists(select 1 from private.party_event_path_forks_v1 f
        where f.event_id=v_event.id and f.status='open'
          and not exists(select 1 from private.party_event_path_ballots_v1 b
            where b.event_id=f.event_id and b.day=f.day and b.account_id=v_uid))));
end $$;
revoke all on function public.party_event_attention_v1() from public,anon,service_role;
grant execute on function public.party_event_attention_v1() to authenticated;

-- The social answer as before (20261130093130), plus 'partyEvent'. A failed read leaves its key
-- null, so the app keeps what it had instead of clearing a badge.
create or replace function public.social_notification_snapshot_v1()
returns jsonb language plpgsql security invoker set search_path='' as $function$
declare
 v_incoming bigint;
 v_invites jsonb;
 v_chat jsonb;
 v_party_event jsonb;
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 begin
  select count(*) into v_incoming from public.friend_request_list() r where r.direction='incoming';
 exception when others then
  raise warning 'social_notification_snapshot_v1 friend count failed: %', sqlstate;
 end;
 begin
  v_invites := public.social_invitation_state_v1();
 exception when others then
  raise warning 'social_notification_snapshot_v1 invitation state failed: %', sqlstate;
 end;
 begin
  v_chat := public.social_chat_attention_state_v1();
 exception when others then
  raise warning 'social_notification_snapshot_v1 chat attention failed: %', sqlstate;
 end;
 begin
  v_party_event := public.party_event_attention_v1();
 exception when others then
  raise warning 'social_notification_snapshot_v1 party event attention failed: %', sqlstate;
 end;
 return jsonb_build_object('incoming',v_incoming,'invites',v_invites,'chat',v_chat,'partyEvent',v_party_event);
end;
$function$;
revoke all on function public.social_notification_snapshot_v1() from public,anon,service_role;
grant execute on function public.social_notification_snapshot_v1() to authenticated;

commit;
