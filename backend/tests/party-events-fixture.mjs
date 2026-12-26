/**
 * Party Events: the disposable schema the database tests share. The tables are the ones the migrations read,
 * with the columns production has; the rest of the game's schema is left out.
 */
import {readFileSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';

const folder=new URL('../supabase/migrations/',import.meta.url);
/** The nine private foundation migrations, the shared tester list with its refund, the live service and the tester controls, in order. */
export function partyEventMigrations({selectedLineup=false,formation=false,mitigation=false,lockOrder=false,startFence=false}={}){
 const foundation=readdirSync(folder).filter(name=>/^20261108\d+_party_/.test(name)).sort();
 return [...foundation,'20261224165000_live_mode_testers_v1.sql','20261224180000_party_events_live_service_v1.sql','20261224180100_party_events_tester_controls_v1.sql',...(selectedLineup||formation||mitigation||lockOrder||startFence?['20261226130621_party_event_selected_lineup_v2.sql']:[]),...(formation||mitigation||lockOrder||startFence?['20261226131728_party_event_formation_strategy_v1.sql']:[]),...(mitigation||lockOrder||startFence?['20261226152000_party_event_mitigation_policy_v1.sql']:[]),...(lockOrder||startFence?['20261226152100_party_event_start_strategy_lock_order_v1.sql']:[]),...(startFence?['20261226162303_party_event_formation_start_admission_v1.sql']:[])]
  .map(name=>({name,sql:readFileSync(new URL(name,folder),'utf8')}));
}
export const PARTY_EVENT_ROLLBACK=()=>readFileSync(new URL('../supabase/release-candidates/party_events_live_service_v1.rollback.sql',import.meta.url),'utf8');

export const PARTY_EVENT_TEST_SCHEMA=`
 create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create schema private;
 create function auth.uid() returns uuid language sql stable as
  'select nullif(current_setting(''app.test_uid'',true),'''')::uuid';
 create table auth.users(id uuid primary key);
 create table public.characters(id uuid primary key,account_id uuid not null,name text not null,gold bigint not null default 0,
  class_id text not null default 'BASTION',level integer not null default 1,xp bigint not null default 0,equipment jsonb not null default '{}',profile_title text,
  profile_background_id text not null default 'asterfall-night',created_at timestamptz not null default now(),updated_at timestamptz default now());
 create table public.player_profiles(account_id uuid primary key,profile_title text,profile_background_id text not null default 'asterfall-night',active_character_id uuid,social_name text,updated_at timestamptz default now());
 create table public.character_wallets(character_id uuid primary key,gold bigint not null,updated_at timestamptz default now());
 create table public.parties(id uuid primary key,status text not null default 'active',short_name text,leader_account_id uuid not null,leader_character_id uuid);
 create table public.party_members(party_id uuid not null,account_id uuid not null,character_id uuid,left_at timestamptz,joined_at timestamptz default now());
 create table public.online_game_states(account_id uuid primary key,character_id uuid,state jsonb,revision bigint not null default 1,updated_at timestamptz default now());
 create table public.social_contribution_outbox(id uuid primary key default gen_random_uuid(),source_event_id text not null unique,account_id uuid not null,
  party_id_at_settlement uuid,party_name_at_settlement text,event_json jsonb not null,targets_json jsonb not null,status text not null default 'pending',
  attempts integer not null default 0,last_error text,available_at timestamptz not null default now(),locked_at timestamptz,processed_at timestamptz,
  result_json jsonb,created_at timestamptz not null default now());
 -- What the shared list of testers reads and writes (20261224165000).
 create table public.ops_remote_config(config_key text primary key,category text not null default 'general',label text not null,description text not null default '',
  value_type text not null,default_value jsonb not null,current_value jsonb not null,enabled boolean not null default true,exposure text not null default 'server_only',risk_tier text not null default 'medium',
  rollout_percent numeric(5,2) not null default 100,active_from timestamptz,active_until timestamptz,updated_at timestamptz not null default now());
 create table private.reward_inbox_v1(id uuid primary key default gen_random_uuid(),account_id uuid not null,source_key text not null,source_kind text not null,source_id uuid not null,title text not null,
  body text not null default '',attachments jsonb not null default '[]',created_at timestamptz not null default now(),claimed_at timestamptz,unique(account_id,source_key));
 create table public.guilds(id uuid primary key,tag text,tag_color_id text);
 create table public.guild_members(guild_id uuid,account_id uuid primary key);
 create table public.player_name_styles_v1(account_id uuid primary key,mode text not null default 'default',solid_color text,vip_fallback_color text,
  gradient_colors text[] not null default '{}',animation text not null default 'none',updated_at timestamptz default now());
 create table private.account_commerce_entitlements_v1(account_id uuid primary key,vip boolean default false,vip_plus boolean default false,
  supporter_active boolean default false,supporter_expires_at timestamptz);
 -- The Ultra Luxe name layer that is live in production (20261129171006): it outranks every other style.
 create table private.test_ultra_luxe_names(account_id uuid primary key,style jsonb not null);
 create function private.ultra_luxe_name_style_v1(p_account_id uuid) returns jsonb language sql stable as
  $$ select style from private.test_ultra_luxe_names where account_id=p_account_id $$;
 create function private.commerce_entitlements_v1(p_account_id uuid) returns table(vip boolean,vip_plus boolean,supporter boolean)
 language sql stable as $$ select coalesce(e.vip,false),coalesce(e.vip_plus,false),coalesce(e.supporter_active,false)
  from (select 1) seed left join private.account_commerce_entitlements_v1 e on e.account_id=p_account_id $$;
 create table private.player_collectible_badges_v1(account_id uuid not null,badge_id text not null,awarded_at timestamptz default now(),primary key(account_id,badge_id));
`;
/** What production has besides: the foreign keys that decide what a deletion takes along, the weekly party
 * contract the effort function also writes, and the parts of the social answer. */
export const PARTY_EVENT_TEST_SCHEMA_LIVE=`
 alter table public.characters add foreign key(account_id) references auth.users(id) on delete cascade;
 alter table public.parties add column if not exists created_at timestamptz default now();
 alter table public.party_members add foreign key(party_id) references public.parties(id) on delete cascade;
 alter table public.party_members add foreign key(account_id) references auth.users(id) on delete cascade;
 alter table public.online_game_states add foreign key(account_id) references auth.users(id) on delete cascade;
 grant usage on schema public,private,auth to service_role,authenticated;
 -- Exactly what the service role may touch directly in production; everything else goes through functions.
 grant select,insert,update on public.online_game_states,public.character_wallets,public.social_contribution_outbox to service_role;
 grant select on public.guild_members to service_role;
 create table public.party_weekly_effort_coverage_v1(account_id uuid,week_start timestamptz,covered tstzmultirange not null default '{}',primary key(account_id,week_start));
 create table public.party_contract_instances_v16(id uuid primary key default gen_random_uuid(),key text unique);
 create function public.create_party_contract_instance_v16(p_key text,p_party uuid,p_contract text,p_version integer,p_week text,p_from timestamptz,p_to timestamptz)
 returns uuid language sql as $$ insert into public.party_contract_instances_v16(key) values(p_key) on conflict(key) do update set key=excluded.key returning id $$;
 create table public.party_contract_member_progress_v16(instance_id uuid,account_id uuid,effort_seconds numeric,normalized_points integer,updated_at timestamptz default now(),primary key(instance_id,account_id));
 create table public.party_contract_progress_v16(instance_id uuid,objective_id text,units numeric,normalized_points integer,updated_at timestamptz default now(),primary key(instance_id,objective_id));
 create table public.party_contract_reward_entitlements_v16(instance_id uuid,account_id uuid,reward_key text,reward_json jsonb,primary key(instance_id,account_id,reward_key));
 create function private.party_weekly_tiers_for_week_v1(timestamptz) returns table(tier text,gold integer,target_points integer,personal_points integer)
 language sql as $$ select 'bronze'::text,100,1000000,1 $$;
 create table public.expedition_runs(id uuid primary key,status text,party_id uuid,created_at timestamptz default now(),completed_at timestamptz);
 create table public.coop_reward_entitlements(run_id uuid,recipient_account_id uuid,entitlement_kind text,reward_stage text);
 create function public.friend_request_list() returns table(direction text) language sql as $$ select 'incoming'::text $$;
 create function public.social_invitation_state_v1() returns jsonb language sql as $$ select '[]'::jsonb $$;
 create function public.social_chat_attention_state_v1() returns jsonb language sql as $$ select '{}'::jsonb $$;
`;

const require=createRequire(import.meta.url),built=name=>require('../dist/online/'+name);
/** A dressed character of this class, as the game saves it. */
export function partyEventHero(classId,characterId,name,level=30){
 const {createCharacter,newGame}=built('apps/mobile/src/core/game.js'),{characterTotalXpAtLevel}=built('apps/mobile/src/core/progression.js');
 const {EQ2_GEAR_ITEMS}=built('apps/mobile/src/content/equipment-v2-items.js');
 const state=createCharacter(newGame(0),classId,name),character=state.character;
 character.id=characterId;character.xp=characterTotalXpAtLevel(level);character.level=level;character.gold=1000;
 character.equipment=Object.fromEntries(['weapon','offhand','helmet','chest','legs','boots','gloves','cape','amulet','ring'].flatMap(slot=>{
  const options=EQ2_GEAR_ITEMS.filter(item=>!item.id.startsWith('EQ2_PARTY_')&&item.slot===slot&&item.requiredLevel<=level
   &&(!item.classRestriction||item.classRestriction===classId)&&(!item.classRestrictions||item.classRestrictions.includes(classId)))
   .sort((a,b)=>b.equipmentTier-a.equipmentTier||a.id.localeCompare(b.id));
  return options.length?[[slot,options[0].id]]:[];}));
 return state;
}
/** The real co-op controller on a real database: each service call becomes the SQL function call it is in
 * production, made as the service role. */
export function partyEventController(call){
 const {makePartyEventController}=built('backend/online/party-events.js');
 return makePartyEventController({authenticate:async()=>null,randomId:()=>'id',randomRoll:()=>Math.random(),
  rpc:async(name,args)=>{
   const keys=Object.keys(args);
   return call('select public.'+name+'('+keys.map((key,index)=>key+'=>$'+(index+1)).join(',')+') as value',keys.map(key=>args[key]));}});
}
