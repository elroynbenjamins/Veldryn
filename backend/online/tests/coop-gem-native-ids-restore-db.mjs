// The release candidate puts the current gem ids back into the co-op settlement and changes nothing else.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const supabase=new URL('../../supabase/',import.meta.url);
const read=name=>readFileSync(new URL(name,supabase),'utf8');
const functionFrom=(source,name)=>{
 const start=source.search(new RegExp(`create or replace function public\\.${name}\\(`,'i'));
 assert.ok(start>=0,name);
 const tail=source.slice(start),quote=/as\s+(\$\w*\$)/i.exec(tail);
 const end=tail.indexOf(quote[1],quote.index+quote[0].length)+quote[1].length;
 return tail.slice(0,tail.indexOf(';',end)+1);
};
const candidate=read('release-candidates/coop_gem_native_ids_restore_v1.sql'),rollback=read('release-candidates/coop_gem_native_ids_restore_v1_rollback.sql');
const db=new PGlite();
const settlement=functionFrom(read('migrations/20261220130000_frostmarch_boss_loot_settlement.sql'),'settle_coop_gem_reward_v1');
await db.exec(`create role service_role;create role anon;create role authenticated;set check_function_bodies=off;
create table public.expedition_runs(id uuid primary key,expedition_id text,coop_mode text,phase text,gem_reward_version smallint not null,route_graph_json jsonb);
create table public.online_game_states(account_id uuid primary key,state jsonb,revision integer default 0,updated_at timestamptz);
create table public.gem_coop_run_settlements_v1(account_id uuid,run_id uuid,source_id text,entitlement_id uuid,primary key(account_id,run_id));
create table public.gem_resonance_cache_live_clears_v1(account_id uuid,week_key date,run_id uuid,primary key(account_id,week_key,run_id));
create table public.entitlements(id uuid primary key,run_id uuid,recipient_account_id uuid,entitlement_kind text default 'participant',reward_stage text default 'clear',period_week_key date,claimed_at timestamptz);
create function public.veldryn_game_state_add_stackable_v1(p_state jsonb,p_item_id text,p_quantity integer,p_now_ms bigint) returns jsonb language sql as
 $$select jsonb_set(p_state,array['items',p_item_id],to_jsonb(coalesce((p_state#>>array['items',p_item_id])::integer,0)+p_quantity),true)$$;
-- Every chance succeeds, so that one claim shows the gem and the recipe.
create function public.veldryn_hash_roll_v1(p_key text) returns numeric language sql as $$select case when p_key like '%:cache-choice:%' then abs(hashtextextended(p_key,0)%1000000)::numeric/1000000 else 0 end$$;`);
await db.exec(read('migrations/20261211113000_native_gem_reward_identity_prepare_v2.sql'));
await db.exec(settlement);
const body=async()=>(await db.query("select prosrc,prosecdef,proconfig::text as config,proacl::text as acl from pg_proc where proname='settle_coop_gem_reward_v1'")).rows[0];

// Without the restored rate the candidate refuses to touch the function.
await assert.rejects(db.exec(candidate),/refusing to change it/);await db.exec('rollback');
await db.exec(read('migrations/20261224130614_restore_coop_gem_rate_quarter_v1.sql'));
await db.exec('create trigger settle before update on public.entitlements for each row execute function public.settle_coop_gem_reward_v1()');
const before=await body();

let next=0;const uuid=()=>`00000000-0000-4000-8000-${String(++next).padStart(12,'0')}`;
/** One player claims live clears of one dungeon; returns the resulting state. */
async function claim(version,source,boss,clears=1){
 const account=uuid();
 await db.query('insert into public.online_game_states values($1,$2)',[account,{account:{},items:{},character:{level:50}}]);
 for(let clear=0;clear<clears;clear++){
  const run=uuid(),id=uuid();
  await db.query("insert into public.expedition_runs values($1,$2,'live','completed',$3,$4)",[run,source,version,{nodes:[{kind:'boss',contentId:boss}]}]);
  await db.query("insert into public.entitlements(id,run_id,recipient_account_id,period_week_key) values($1,$2,$3,(date_trunc('week',clock_timestamp() at time zone 'UTC'))::date)",[id,run,account]);
  await db.query('update public.entitlements set claimed_at=now() where id=$1',[id]);
 }
 return (await db.query('select state from public.online_game_states where account_id=$1',[account])).rows[0].state;
}
const old=await claim(2,'EXP_005','BOSS_EXP_BELLBEAST');
assert.ok(old.items['raw_gem:effect_aegis:g3'],'the live body gives an old gem id to a version 2 run');

await db.exec(candidate);const after=await body();
assert.deepEqual([after.prosecdef,after.config,after.acl],[before.prosecdef,before.config,before.acl],'rights stay the same');
assert.match(after.prosrc,/v_pity\+1>=32\) or .*:gem-drop'\)<0\.045;/);assert.match(after.prosrc,/when 'EXP_005' then/);
assert.equal(after.prosrc.split('\n').filter(line=>!before.prosrc.split('\n').includes(line)).length,7,'seven lines differ');
await db.exec(candidate);assert.equal((await body()).prosrc,after.prosrc,'running it twice changes nothing');

const frost=await claim(2,'EXP_005','BOSS_EXP_BELLBEAST',3);
assert.equal(frost.items['raw_gem:effect2_aegis:g3'],3);
assert.deepEqual(frost.account.unlockedKnowledgeIds,['recipe_gem_v2_effect2_aegis']);assert.equal(frost.items.GEM_DUST,50,'a known recipe gives dust');
assert.equal(frost.account.resonanceCache.effectChoices?.length,3);assert.ok(frost.account.resonanceCache.effectChoices.every(id=>id.startsWith('effect2_')));
const versionOne=await claim(1,'EXP_001','BOSS_EXP_ROOT',3);
assert.equal(versionOne.items['raw_gem:effect_bulwark:g3'],3,'version 1 runs keep the ids they were reserved with');
assert.deepEqual(versionOne.account.unlockedKnowledgeIds,['recipe_gem_bulwark']);

await db.exec(rollback);assert.equal((await body()).prosrc,before.prosrc,'the rollback restores the exact body');
await db.exec(rollback);assert.equal((await body()).prosrc,before.prosrc);
await db.close();console.log('coop-gem-native-ids-restore: ok');
