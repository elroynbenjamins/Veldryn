import {createCatalogChoiceRewardPolicyV2,applyCatalogChoiceRewardV2} from './choice-loadout-catalog-rewards';
import {MONSTERS} from '../../apps/mobile/src/content/monsters';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {createCharacter,newGame} from '../../apps/mobile/src/core/game';
import {characterTotalXpAtLevel} from '../../apps/mobile/src/core/progression';
import {EQ2_GEAR_ITEMS} from '../../apps/mobile/src/content/equipment-v2-items';
import {draftCraftedGearInstance} from '../../apps/mobile/src/core/crafted-gear-instances';
import {combatTotalXpForLevelV2} from '../src/server/progression/v2/combat-xp-curve';
import {CONSTELLATION_POLICY_VERSION_V2} from '../src/server/combat/v2/stat-tree-constellation-authority';
import {initializeChoiceLoadoutsV2} from '../src/server/combat/v2/choice-loadout-review';
import {emptyCharacterBuildStateV2} from '../src/server/combat/v2/build-mutations';
import {transactionalChoiceLoadoutsV2,type ChoiceLoadoutSqlDepsV2} from '../src/server/combat/v2/choice-loadout-sql-review';
import {projectCanonicalChoiceInventoryV2} from './choice-loadout-canonical-context';
import {skillIdV2,variantIdV2,specializationIdV2} from '../src/server/combat/v2/skill-catalog';
import {launchPlayer} from '../src/server/combat/content/launch-combat';
import {createChoiceEncounterReviewLedgerV2} from './choice-loadout-encounter-ledger';
import {createRegionalChoiceSqlReviewV2} from './choice-regional-skills-sql';
import {REGIONAL_SKILLS_REVIEW_POLICY} from './choice-regional-skills-runtime';
import type {CombatV2SqlPool} from '../src/server/combat/v2/solo-reward-transactional-store';

const A='00000000-0000-4000-8000-000000000001',C='00000000-0000-4000-8000-000000000002',B='00000000-0000-4000-8000-000000000003';
const cls='WAYFINDER' as const,level=25;
async function main(){
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;
   create table public.characters(id uuid primary key,account_id uuid not null,class_id text not null,level integer not null,xp bigint not null default 0,gold bigint not null default 0);
   create table public.character_wallets(character_id uuid primary key,gold bigint not null);
   create table public.online_game_states(account_id uuid primary key,character_id uuid,revision bigint not null,state jsonb);
   insert into public.characters(id,account_id,class_id,level) values ('${C}','${A}','${cls}',25);`);
  await db.exec(readFileSync('docs/2-0/choice-loadout-storage-review.sql','utf8'));
  await db.exec(readFileSync('docs/2-0/choice-encounter-storage-review.sql','utf8'));
  const state=createCharacter(newGame(0),cls,'Ledger fixture');const c=state.character!;
  c.id=C;c.level=level;c.xp=characterTotalXpAtLevel(level);
  c.classSkills=[{skillId:'marksmanship',xp:combatTotalXpForLevelV2(level),level:1},{skillId:'tracking',xp:0,level:1}];
  state.account.longTermAccountScopeId=A;
  const weapon=EQ2_GEAR_ITEMS.find(x=>x.slot==='weapon'&&x.classRestriction===cls&&x.equipmentTier===1)!;
  const copy=draftCraftedGearInstance({itemId:weapon.id,ownerCharacterId:C,jobId:'ledger-weapon',createdAtMs:0,roll:.4});
  c.equipment={weapon:weapon.id};c.equipmentInstanceIds={weapon:copy.id};state.account.craftedGearInstances=[copy];
  await db.query('insert into public.online_game_states values($1::uuid,$2::uuid,9,$3::jsonb)',[A,C,JSON.stringify(state)]);
  let tail=Promise.resolve();
  // Deterministic server-clock boundary for catalog settlement; other SQL
  // continues to use the disposable database's real transaction semantics.
  let simulatedClock:number|undefined;
  const pool:CombatV2SqlPool={async connect(){const prior=tail;let unlock!:()=>void;tail=new Promise<void>(r=>{unlock=r;});await prior;return{
   query:async <Row>(sql:string,params:readonly unknown[]=[])=>({rows:simulatedClock!==undefined&&sql==='select floor(extract(epoch from transaction_timestamp())*1000)::bigint::text as now_ms'?(await db.query<Row>('select $1::bigint::text as now_ms',[simulatedClock])).rows:(await db.query<Row>(sql,[...params])).rows}),release:unlock};}};
  const deps:ChoiceLoadoutSqlDepsV2={pool,resolveContext:async(_tx,scope,game)=>{
   const inventory=projectCanonicalChoiceInventoryV2(game,scope);
   return {context:{authenticatedAccountId:scope.accountId,authenticatedCharacterId:scope.characterId,
    policyVersion:CONSTELLATION_POLICY_VERSION_V2,verified:inventory.verified,catalog:inventory.catalog,allowedSlots:[0]},activityVerified:true as const};
  },resolveInitial:async(_tx,ctx)=>initializeChoiceLoadoutsV2(ctx,emptyCharacterBuildStateV2(ctx.authenticatedCharacterId))};
  const choices=transactionalChoiceLoadoutsV2(deps);
  await choices.mutate(A,C,'create',{action:'create',slot:0,expectedRevision:0,name:'Ledger',selected:{specializationId:specializationIdV2(cls,'Deadeye'),equipment:{weapon:copy.id},activeSkills:[{skillId:skillIdV2(cls,'Windshot'),variantId:variantIdV2(cls,'Windshot','Gale')}],talentRanks:{},signaturePassiveIds:[],capstoneId:null}});
  await choices.mutate(A,C,'activate',{action:'activate',slot:0,expectedRevision:1});
  await choices.mutate(A,C,'node1',{action:'tree',slot:0,expectedRevision:2,operation:{kind:'allocate',nodeId:'WAYFINDER:2:t1'}});
  const ledger=createChoiceEncounterReviewLedgerV2(deps,true);
  assert.throws(()=>createChoiceEncounterReviewLedgerV2(deps),/disabled/);
  const foe=launchPlayer('Ravager',level),enemy={...foe,id:'E',team:'enemies' as const,role:'enemy' as const,abilities:[],stats:{...foe.stats,maxHp:100000,attackPower:1},tags:[]};
  const scope={accountId:A,characterId:C,reservationId:'ledger-1'};
  const req={...scope,actorId:'P',encounter:{seed:'private-fixed-ledger-seed',enemies:[enemy],maxDurationMs:40_000},enemySources:[{actorId:'E',kitId:'fixture',revision:1,resistanceBps:{}}]};
  const first=await ledger.reserve(req);assert.equal(first.duplicate,false);assert.equal(first.reservation.source.buildRevision,3);
  assert.equal((await ledger.reserve(req)).duplicate,true);
  await assert.rejects(ledger.reserve({...req,encounter:{...req.encounter,seed:'different'}}),/request_conflict/);
  await assert.rejects(ledger.resolve({...scope,accountId:B}),/ownership/);
  await choices.mutate(A,C,'node2',{action:'tree',slot:0,expectedRevision:3,operation:{kind:'allocate',nodeId:'WAYFINDER:2:t2'}});
  await db.exec('update public.online_game_states set revision=10');
  const retry=await ledger.reserve(req);assert.equal(retry.duplicate,true);assert.deepEqual(retry.reservation,first.reservation);
  const resolved=await Promise.all([ledger.resolve(scope),ledger.resolve(scope)]);
  assert.equal(resolved.filter(x=>x.duplicate).length,1);assert.deepEqual(resolved[0].receipt,resolved[1].receipt);
  assert.equal(resolved[0].receipt.rewardStatus,'not_granted');
  const q=await db.query('select state,revision::text as revision from public.online_game_states');assert.equal(q.rows[0].revision,'10');
  assert.deepEqual(q.rows[0].state,JSON.parse(JSON.stringify(state)));
  assert.equal((await db.query('select * from private.combat_v2_choice_outcomes_review_v1')).rows.length,1);
  // A database write failure must not create a partial result. Retry after
  // removing the fault writes exactly one receipt.
  const second={...req,reservationId:'ledger-2'};await ledger.reserve(second);
  await db.exec("alter table private.combat_v2_choice_outcomes_review_v1 add constraint qa_fail check(reservation_id<>'ledger-2')");
  await assert.rejects(ledger.resolve(second));
  assert.equal((await db.query('select * from private.combat_v2_choice_outcomes_review_v1')).rows.length,1);
  await db.exec('alter table private.combat_v2_choice_outcomes_review_v1 drop constraint qa_fail');
  assert.equal((await ledger.resolve(second)).duplicate,false);
  assert.equal((await ledger.resolve(second)).duplicate,true);
  // A tampered JSON value retaining the recorded digest cannot settle.
  const third={...req,reservationId:'ledger-3'};await ledger.reserve(third);
  await db.query("update private.combat_v2_choice_encounters_review_v1 set payload=jsonb_set(payload,'{input,seed}',to_jsonb('tampered'::text)) where reservation_id=$1",[third.reservationId]);
  await assert.rejects(ledger.resolve(third),/snapshot_integrity/);
  assert.equal((await db.query('select * from private.combat_v2_choice_outcomes_review_v1')).rows.length,2);
  console.log('PASS: locked immutable reservation, exact replay after save/build changes, owner and request scope, atomic unique result, rollback and tamper rejection; no live grants');
  // SQL contract fixture for the existing gameplay RPC. This is intentionally
  // not a claim that the full deployed RPC has passed a staging rehearsal.
  await db.query('insert into public.character_wallets values($1::uuid,$2)',[C,c.gold]);
  await db.query('update public.characters set gold=$2,xp=$3 where id=$1::uuid',[C,c.gold,c.xp]);
  await db.exec(`create function private.commerce_entitlements_v1(uuid) returns table(vip boolean,vip_plus boolean,supporter boolean) language sql as $fixture$select false,false,false$fixture$;
   create table private.qa_reward_gameplay_calls(request_id text primary key,request_hash text not null);
   create function public.commit_online_game_guild_pve_v1(a uuid,v bigint,gold_before bigint,rid text,h text,response jsonb,contrib jsonb,deleted uuid) returns jsonb language plpgsql as $fixture$
   declare hero jsonb:=response#>'{state,character}'; cid uuid:=(hero->>'id')::uuid;begin
    if deleted is not null or contrib<>'[]'::jsonb then raise exception 'unexpected arguments';end if;
    insert into private.qa_reward_gameplay_calls values(rid,h);
    update public.online_game_states set state=response->'state',revision=revision+1 where account_id=a and character_id=cid and revision=v;
    if not found then raise exception 'stale_state';end if;
    update public.character_wallets set gold=(hero->>'gold')::bigint where character_id=cid and gold=gold_before;
    if not found then raise exception 'wallet_mismatch';end if;
    update public.characters set gold=(hero->>'gold')::bigint,xp=(hero->>'xp')::bigint,level=(hero->>'level')::integer where id=cid and account_id=a;
    if not found then raise exception 'owner_mismatch';end if;
    return response;
   end $fixture$;`);
  const rewardLedger=createChoiceEncounterReviewLedgerV2(deps,true,{policyId:'fixture_reward_v1',approvedReview:true,quote:()=>({policyId:'fixture_reward_v1',characterXp:100,classXp:80,gold:12,items:[{itemId:'MOSS_FIBER',quantity:2}]})});
  const winning={...req,reservationId:'ledger-win',encounter:{...req.encounter,enemies:[{...enemy,stats:{...enemy.stats,maxHp:1}}]}};
  await rewardLedger.reserve(winning);
  await assert.rejects(rewardLedger.settleRewards(winning),/outcome_required/);
  const win=await rewardLedger.resolve(winning);assert.equal(win.receipt.victory,true);
  await db.exec("alter table private.combat_v2_choice_rewards_review_v1 add constraint qa_fail check(reservation_id<>'ledger-win')");
  await assert.rejects(rewardLedger.settleRewards(winning));
  assert.equal((await db.query('select * from private.qa_reward_gameplay_calls')).rows.length,0);
  assert.equal((await db.query('select revision::text from public.online_game_states')).rows[0].revision,'10');
  await db.exec('alter table private.combat_v2_choice_rewards_review_v1 drop constraint qa_fail');
  const credits=await Promise.all([rewardLedger.settleRewards(winning),rewardLedger.settleRewards(winning)]);
  assert.equal(credits.filter(x=>x.duplicate).length,1);assert.deepEqual(credits[0].receipt,credits[1].receipt);
  assert.equal((await db.query('select * from private.qa_reward_gameplay_calls')).rows.length,1);
  const credited=(await db.query<{revision:string;state:typeof state}>('select revision::text,state from public.online_game_states')).rows[0];
  assert.equal(credited.revision,'11');assert.equal(credited.state.character!.gold,c.gold+12);assert.equal(credited.state.character!.xp,c.xp+100);
  assert.equal(credited.state.character!.classSkills!.reduce((sum,x)=>sum+x.xp,0),c.classSkills!.reduce((sum,x)=>sum+x.xp,0)+80);
  assert.equal(credited.state.inventory.stacks.filter(x=>x.itemId==='MOSS_FIBER').reduce((n,x)=>n+x.quantity,0),state.inventory.stacks.filter(x=>x.itemId==='MOSS_FIBER').reduce((n,x)=>n+x.quantity,0)+2);
  assert.equal((await db.query('select * from private.combat_v2_choice_rewards_review_v1')).rows.length,1);
  // An outcome reserved without an approved reward policy cannot be credited.
  await assert.rejects(ledger.settleRewards(scope),/not_victorious|reward_policy_missing/);
  console.log('PASS: frozen reward quote, actual canonical gameplay SQL contract, rollback across wallet/XP/loot and receipt, one credit on concurrent retries');
  // Real catalog values, not the synthetic 100/80/12 fixture above.
  const rat=MONSTERS.find(m=>m.id==='MOSS_RAT')!;
  const catalogEnemy={...enemy,id:rat.id,name:rat.name,level:rat.level,stats:{...enemy.stats,maxHp:rat.hp,attackPower:rat.attack,defense:rat.defense}};
  const catalogSource={actorId:rat.id,kitId:rat.id,revision:1,resistanceBps:{}};
  const policy=createCatalogChoiceRewardPolicyV2(rat.id,catalogEnemy,catalogSource);
  const current=credited.state;
  const rewardChoice=first.reservation.source;
  const input={...first.reservation.input,enemies:[catalogEnemy]};
  const at=Date.UTC(2026,11,9,12);
  const q1=policy.quote(rewardChoice,input,[catalogSource],{character_id:C,revision:'11',state:current},at)!;
  assert.ok(q1.catalog&&q1.catalog.rawCharacterXp>0);
  assert.deepEqual(q1,policy.quote(rewardChoice,input,[catalogSource],{character_id:C,revision:'11',state:current},at));
  assert.throws(()=>policy.quote(rewardChoice,{...input,enemies:[{...catalogEnemy,stats:{...catalogEnemy.stats,maxHp:1}}]},[catalogSource],{character_id:C,revision:'11',state:current},at),/enemy_mismatch/);
  const applied=applyCatalogChoiceRewardV2(current,q1);
  assert.equal(applied.state.account.monsterMasteryPoints?.[rat.id],(current.account.monsterMasteryPoints?.[rat.id]??0)+1);
  assert.equal(applied.characterXp,Math.floor(q1.catalog!.rawCharacterXp+(current.rewardRemainders?.['combat:base-xp-fraction']??0)+1e-9));
  assert.equal(applied.classXp,q1.catalog!.rawClassXp);
  const catalogLedger=createChoiceEncounterReviewLedgerV2(deps,true,policy);
  const actual={...winning,reservationId:'ledger-catalog',encounter:{...winning.encounter,enemies:[catalogEnemy]},enemySources:[catalogSource]};
  simulatedClock=Date.now();
  const reservation=await catalogLedger.reserve(actual);
  assert.equal(reservation.reservation.rewardQuote?.catalog?.monsterId,rat.id);
  const competingHunt={...actual,reservationId:'ledger-catalog-next'};
  assert.equal((await catalogLedger.reserve(actual)).duplicate,true);
  await assert.rejects(catalogLedger.reserve(competingHunt),/catalog_hunt_pending/);
  const completion=reservation.reservation.rewardQuote!.catalog!.completedAtMs;
  simulatedClock=completion-1;
  await assert.rejects(catalogLedger.resolve(actual),/reward_not_complete/);
  assert.equal((await db.query('select * from private.combat_v2_choice_outcomes_review_v1 where reservation_id=$1',[actual.reservationId])).rows.length,0);
  simulatedClock=completion;
  const actualWin=await catalogLedger.resolve(actual);assert.equal(actualWin.receipt.victory,true);
  await assert.rejects(catalogLedger.reserve(competingHunt),/catalog_hunt_pending/);
  const grant=await catalogLedger.settleRewards(actual);
  assert.equal(grant.duplicate,false);
  assert.equal((await catalogLedger.settleRewards(actual)).duplicate,true);
  assert.equal((await db.query('select * from private.combat_v2_choice_rewards_review_v1')).rows.length,2);
  assert.equal((await catalogLedger.reserve(competingHunt)).duplicate,false);
  simulatedClock=undefined;
  console.log('PASS: catalog hunt exclusivity, completion boundary, idempotent retry and release after reward settlement');
  console.log('PASS: catalog reward policy, exact enemy binding, deterministic drops, fractional rewards and mastery');
  const eventId='EVT_ANNUAL_012_2026',end=Date.UTC(2026,11,27),start=end-10_000;
  const boosted={...structuredClone(current),account:{...current.account,
   liveEvent:{eventId,enabled:true,startsAtMs:Date.UTC(2026,11,3),endsAtMs:end,graceEndsAtMs:end+2*86400000},
   activeEventCandies:{combat:{eventId,itemId:eventId+':candy:combat',lastUpdatedAtMs:start-1000,remainingSeconds:6}},
   dailySupplies:{schemaVersion:2 as const,totalClaims:1,active:{combat_xp:{type:'combat_xp' as const,bonus:.1,seconds:3600,remainingSeconds:3600}},queued:{}}}};
  const plain={...boosted,account:{...boosted.account,activeEventCandies:{}}};
  const quoteAt=(state:typeof current,duration:number)=>policy.quote(rewardChoice,input,[catalogSource],{character_id:C,revision:'11',state},start,duration)!;
  const on=quoteAt(boosted,5000),off=quoteAt(boosted,5001),base=quoteAt(plain,5000);
  assert.ok(Math.abs(on.catalog!.rawCharacterXp/base.catalog!.rawCharacterXp-1.1)<1e-8,'candy applies at exact expiry');
  assert.ok(Math.abs(off.catalog!.rawCharacterXp/base.catalog!.rawCharacterXp-1)<1e-8,'candy cannot apply after expiry');
  assert.equal(on.catalog!.completedAtMs,start+5000);
  assert.equal(on.catalog!.supplyXpBase,base.catalog!.rawCharacterXp,'supply XP does not compound event candy');
  assert.equal(on.catalog!.eventDrops.length,1);
  assert.equal(quoteAt(boosted,10000).catalog!.eventDrops.length,0,'event currency ends at exclusive boundary');
  const paid=applyCatalogChoiceRewardV2(boosted,on);
  assert.equal(paid.supplyConsumedSeconds,5);
  assert.equal(paid.state.account.dailySupplies?.active?.combat_xp?.remainingSeconds,3595);
  assert.equal(paid.state.account.eventCurrencyBalanceById?.[eventId],(boosted.account.eventCurrencyBalanceById?.[eventId]??0)+on.catalog!.eventDrops[0].quantity);
  assert.throws(()=>applyCatalogChoiceRewardV2({...boosted,account:{...boosted.account,dailySupplies:{...boosted.account.dailySupplies,active:{combat_xp:{...boosted.account.dailySupplies.active.combat_xp,remainingSeconds:3500}}}}},on),/supply_changed/);
  assert.equal(boosted.account.dailySupplies.active.combat_xp.remainingSeconds,3600,'pure quote does not spend charge');
  console.log('PASS: completion-time candy expiry, event currency boundary, frozen XP charge and stale supply rejection');
  // Apply the release-candidate read/fence against the actual disposable
  // storage, not a second hand-authored SQL implementation.
  await db.exec(readFileSync('backend/supabase/release-candidates/gameplay-tree-authority-v2.sql','utf8'));
  const readTree=async(version:number,account=A,character=C)=>(await db.query<{projection:{accountId:string;characterId:string;gameRevision:number;buildRevision:number;nodes:string[]}}>('select public.read_gameplay_tree_server_v2($1::uuid,$2::uuid,$3) as projection',[account,character,version])).rows[0].projection;
  const beforeFence=(await db.query<{revision:number;state:typeof state}>('select revision::integer,state from public.online_game_states')).rows[0];
  const initialTree=await readTree(beforeFence.revision);
  assert.equal(initialTree.accountId,A);assert.equal(initialTree.characterId,C);
  assert.equal(initialTree.gameRevision,beforeFence.revision);
  assert.deepEqual(initialTree.nodes,['WAYFINDER:2:t1','WAYFINDER:2:t2']);
  await assert.rejects(readTree(beforeFence.revision,B,C),/stale_state/);
  const permissions=(await db.query<{anon:boolean;authenticated:boolean;service_role:boolean}>("select has_function_privilege('anon','public.read_gameplay_tree_server_v2(uuid,uuid,bigint)','execute') as anon,has_function_privilege('authenticated','public.read_gameplay_tree_server_v2(uuid,uuid,bigint)','execute') as authenticated,has_function_privilege('service_role','public.read_gameplay_tree_server_v2(uuid,uuid,bigint)','execute') as service_role")).rows[0];
  assert.deepEqual(permissions,{anon:false,authenticated:false,service_role:true});
  // A legitimate reset advances both build and gameplay revisions atomically.
  await choices.mutate(A,C,'fence-reset',{action:'tree',slot:0,expectedRevision:initialTree.buildRevision,operation:{kind:'reset'}});
  await assert.rejects(readTree(beforeFence.revision),/stale_state/);
  const afterFence=await readTree(beforeFence.revision+1);
  assert.equal(afterFence.buildRevision,initialTree.buildRevision+1);
  assert.deepEqual(afterFence.nodes,[]);
  const savedAfter=(await db.query<{revision:number;state:typeof state}>('select revision::integer,state from public.online_game_states')).rows[0];
  assert.deepEqual(savedAfter.state,beforeFence.state,'tree save must not overwrite character progress or equipment');
  assert.equal(savedAfter.revision,beforeFence.revision+1);
  // A retry is a receipt read, not another gameplay revision bump.
  await choices.mutate(A,C,'fence-reset',{action:'tree',slot:0,expectedRevision:initialTree.buildRevision,operation:{kind:'reset'}});
  assert.deepEqual(await readTree(savedAfter.revision),afterFence);
  // A failed receipt insert rolls back both the tree mutation and its fence.
  await db.exec("alter table private.combat_v2_choice_loadout_receipts_review_v1 add constraint qa_fence_fail check(request_id<>'fence-fail')");
  await assert.rejects(choices.mutate(A,C,'fence-fail',{action:'tree',slot:0,expectedRevision:afterFence.buildRevision,operation:{kind:'allocate',nodeId:'WAYFINDER:2:t1'}}));
  assert.deepEqual(await readTree(savedAfter.revision),afterFence);
  await db.exec('alter table private.combat_v2_choice_loadout_receipts_review_v1 drop constraint qa_fence_fail');
  // A stale regional reservation must be rejected before the existing
  // reservation or tonic writer can be invoked. Use actual SQL definitions
  // for the original receipt/cadence/tonic functions.
  await db.exec(`create schema if not exists auth;create table if not exists auth.users(id uuid primary key);insert into auth.users values('${A}');alter table public.online_game_states add column if not exists updated_at timestamptz;`);
  for(const name of ['20261025000000_regional_combat_runtime.sql','20261028000000_regional_combat_cadence.sql','20261207090000_regional_combat_boss_tonic.sql'])await db.exec(readFileSync('backend/supabase/migrations/'+name,'utf8'));
  const regionalArgs=[A,C,'tree-region-01','a'.repeat(64),'00000000-0000-4000-8000-000000000099','REGCOM_SUN_006_STANDARD','ZONE_006','standard','MON_025','tree-fixture',JSON.stringify({name:'fixture'}),savedAfter.revision,null];
  const reserve=(args:unknown[])=>db.query<{receipt:unknown}>('select public.reserve_regional_combat_tree_server_v2($1::uuid,$2::uuid,$3,$4,$5::uuid,$6,$7,$8,$9,$10,$11::jsonb,$12::bigint,$13) as receipt',args);
  const stale=[...regionalArgs];stale[11]=beforeFence.revision;
  await assert.rejects(reserve(stale),/stale_state/);
  assert.equal((await db.query('select * from public.regional_combat_receipts_v1')).rows.length,0);
  const reserved=(await reserve(regionalArgs)).rows[0].receipt;
  assert.deepEqual((await reserve(stale)).rows[0].receipt,reserved);
  assert.equal((await db.query('select * from public.regional_combat_receipts_v1')).rows.length,1);
  console.log('PASS: actual regional reservation SQL rejects stale builds and replays the original frozen receipt');

  // Regional Skills 2.0 uses the REAL existing regional receipt writer
  // inside the same transaction that freezes the selected build and gear.
  await db.exec(`create table public.active_region_content_records_v21(region_id text,record_type text,record_id text);
   create table public.region_progress_v21(account_id uuid,region_id text,story_completed integer);
   insert into public.active_region_content_records_v21 values ('REG_002','zone','ZONE_006'),('REG_002','monster','SUNMON_001');
   insert into public.region_progress_v21 values ('${A}','REG_002',1);
   update public.regional_combat_receipts_v1 set created_at=clock_timestamp()-interval '31 seconds';`);
  const regionalStrong=structuredClone(savedAfter.state);
  regionalStrong.character!.attack*=20;regionalStrong.character!.defense*=20;regionalStrong.character!.hp*=20;
  regionalStrong.character!.currentHp=regionalStrong.character!.hp;
  await db.query('update public.online_game_states set state=$2::jsonb,revision=revision+1 where account_id=$1::uuid',[A,JSON.stringify(regionalStrong)]);
  const regionalRequests=new Set<string>();let regionalRewardCalls=0,regionalSequence=100;
  const regionalReview=createRegionalChoiceSqlReviewV2(deps,{
   randomId:()=>`00000000-0000-4000-8000-${String(++regionalSequence).padStart(12,'0')}`,
   randomSeed:()=>'private-sql-skill-seed',
  },{async rpc<T>(name:string,args:Record<string,unknown>){
   assert.equal(name,'settle_regional_gem_source_server_v1');
   assert.equal(args.p_account_id,A);assert.equal(args.p_source_id,'ZONE_006');
   const key=String(args.p_receipt_key),duplicate=regionalRequests.has(key);
   regionalRequests.add(key);regionalRewardCalls++;
   return {eligible:true,duplicate,sourceId:'ZONE_006'} as T;
  }},true);
  const regionalRequest={accountId:A,characterId:C,requestId:'regional-sql-skill-01',encounterId:'REGCOM_SUN_006_STANDARD'};
  await assert.rejects(regionalReview.reserve({...regionalRequest,accountId:B}),/ownership/);
  await assert.rejects(regionalReview.reserve({...regionalRequest,encounterId:'REGCOM_SUN_010_BOSS'}),/encounter_unsupported/);
  await db.exec('update public.region_progress_v21 set story_completed=0');
  await assert.rejects(regionalReview.reserve(regionalRequest),/encounter_locked/);
  await db.exec('update public.region_progress_v21 set story_completed=1');
  // A refused receipt insert must roll back, leaving no alternate reward.
  await db.exec("alter table public.regional_combat_receipts_v1 add constraint qa_skill_reserve_fail check(request_id<>'regional-sql-skill-01')");
  await assert.rejects(regionalReview.reserve(regionalRequest));
  assert.equal((await db.query('select * from public.regional_combat_receipts_v1')).rows.length,1);
  await db.exec('alter table public.regional_combat_receipts_v1 drop constraint qa_skill_reserve_fail');
  const regionalFirst=await regionalReview.reserve(regionalRequest);
  assert.equal(regionalFirst.duplicate,false);
  assert.equal(regionalFirst.reservation.player.regionalSkillPolicy,REGIONAL_SKILLS_REVIEW_POLICY);
  assert.equal(regionalFirst.reservation.player.id,C);
  const regionId=regionalFirst.reservation.receiptId;
  assert.deepEqual((await regionalReview.reserve(regionalRequest)).reservation,regionalFirst.reservation);
  await assert.rejects(regionalReview.reserve({...regionalRequest,encounterId:'REGCOM_SUN_007_ELITE'}),/request_conflict/);
  await assert.rejects(regionalReview.reserve({...regionalRequest,requestId:'regional-sql-skill-02'}),/regional_combat_cooldown/);
  await assert.rejects(regionalReview.resolve(B,regionId),/not_found/);
  const regionCurrent=(await db.query<{revision:number}>('select revision::integer from private.combat_v2_choice_loadouts_review_v1')).rows[0].revision;
  await choices.mutate(A,C,'region-tree-edit',{action:'tree',slot:0,expectedRevision:regionCurrent,operation:{kind:'allocate',nodeId:'WAYFINDER:2:t1'}});
  assert.deepEqual((await regionalReview.reserve(regionalRequest)).reservation,regionalFirst.reservation);
  // A receipt write failure cannot create a partial reward or a new roll.
  await db.exec("alter table public.regional_combat_receipts_v1 add constraint qa_skill_result_fail check(result is null)");
  await assert.rejects(regionalReview.resolve(A,regionId));
  assert.equal(regionalRewardCalls,0);
  await db.exec('alter table public.regional_combat_receipts_v1 drop constraint qa_skill_result_fail');
  // A corrupt saved actor must be rejected before the existing result writer.
  const storedActor=JSON.stringify(regionalFirst.reservation.player);
  await db.query("update public.regional_combat_receipts_v1 set player_definition=jsonb_set(player_definition,'{stats,attackPower}','999999999'::jsonb) where receipt_id=$1::uuid",[regionId]);
  await assert.rejects(regionalReview.resolve(A,regionId),/evidence_integrity/);
  await db.query('update public.regional_combat_receipts_v1 set player_definition=$2::jsonb where receipt_id=$1::uuid',[regionId,storedActor]);
  const actualRegion=await regionalReview.resolve(A,regionId);
  assert.equal(actualRegion.duplicate,false);assert.equal(actualRegion.result.victory,true);
  const regionReplay=await regionalReview.resolve(A,regionId);
  assert.equal(regionReplay.duplicate,true);assert.deepEqual(regionReplay.result,actualRegion.result);
  assert.equal(regionalRequests.size,1);assert.equal(regionalRewardCalls,2);
  assert.ok(regionalRequests.has('regional:'+regionId));
  assert.equal((await db.query('select * from public.regional_combat_receipts_v1 where receipt_id=$1::uuid and result is not null',[regionId])).rows.length,1);
  assert.equal((await db.query<{state:typeof state}>('select state from public.online_game_states')).rows[0].state.character!.gold,regionalStrong.character!.gold);
  console.log('PASS: real regional SQL skill reservation, access and cadence, rollback, scoped frozen replay after allocation change, tamper rejection and unchanged idempotent gem handoff');

  console.log('PASS: service-only saved tree read, exact revision CAS fence, idempotency, rollback and unchanged gameplay state');

 }finally{await db.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
