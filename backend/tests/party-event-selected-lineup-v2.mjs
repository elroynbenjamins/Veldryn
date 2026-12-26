/** Real co-op HTTP route + disposable PostgreSQL, no live database. PGlite serializes statements, so
 * Promise.all tests request interleaving and transaction guard behavior, not multi-connection locking. */
import assert from 'node:assert/strict';
import {makeRealPartyPg,installRealPartyLeaveFixture} from './party-event-real-pg-harness.mjs';
import {PGlite} from '@electric-sql/pglite';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {PARTY_EVENT_TEST_SCHEMA,PARTY_EVENT_TEST_SCHEMA_LIVE,partyEventHero,partyEventMigrations} from './party-events-fixture.mjs';
const require=createRequire(import.meta.url),built='../dist/online/';
const {coopHandler}=require(built+'backend/online/coop.js');
const {GameplayError}=require(built+'backend/online/gameplay.js');
const {awardClassSkillXp,combinedClassCombatSkillProgress}=require(built+'apps/mobile/src/core/class-skills.js');
const {effectiveStats}=require(built+'apps/mobile/src/core/game.js');
const {projectCharacter}=require(built+'apps/mobile/src/core/account-roster.js');
const {compileGameplayTreeV2}=require(built+'backend/online/gameplay-tree-authority-v2.js');
const {equipmentBonusConfig,equipmentBonusRange,equipmentBonusMintVersion}=require(built+'apps/mobile/src/core/equipment-bonus-rolls.js');
const {CONSTELLATION_POLICY_VERSION_V2,statTreeV2}=require(built+'apps/mobile/src/core/stat-tree-concept-v2.js');
const {createHash}=require('node:crypto');
const real=await makeRealPartyPg();
const db=real?.db??await PGlite.create(),id=n=>String(n).padStart(8,'0')+'-1111-4111-8111-111111111111';
const [A,B,C,CA,CB,ALT,PARTY]=[1,2,3,11,12,13,20].map(id);
const value=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0]??{})[0];
let turn=Promise.resolve(),lastFormationLock;
const service=async(name,args)=>{if(real){try{const result=await real.service(name,args);if(name==='party_event_finale_lock_server_v3')lastFormationLock=result;return result;}catch(e){if(e.code==='P0001')throw new GameplayError(e.message);throw e;}}const keys=Object.keys(args);const run=turn.then(async()=>{
 await db.exec('set role service_role');
 try{const result=await value('select public.'+name+'('+keys.map((key,i)=>key+'=>$'+(i+1)).join(',')+')',keys.map(k=>args[k]));if(name==='party_event_finale_lock_server_v3')lastFormationLock=result;return result;}
 catch(e){if(e.code==='P0001')throw new GameplayError(e.message);throw e;}finally{await db.exec('reset role');}
 });turn=run.catch(()=>{});return run;};
const makeHandler=extra=>coopHandler({authenticate:async token=>[A,B,C].includes(token)?token:null,randomId:()=>id(99),randomRoll:()=>.42,rpc:service,...extra});
const handler=makeHandler({});
const call=async(account,method,action='',body,handle=handler)=>{
 const response=await handle(new Request('https://x.test/functions/v1/coop/party-event'+(action?'/'+action:''),{method,headers:{authorization:'Bearer '+account},...(body?{body:JSON.stringify(body)}:{})}));
 return {status:response.status,body:await response.json()};
};
const ok=async(...args)=>{const r=await call(...args);assert.equal(r.status,200,JSON.stringify(r));return r.body;};
const fromDb=(event,account)=>value('select snapshot_json from private.party_event_boss_loadouts_v2 where event_id=$1 and account_id=$2',[event,account]);
const saveState=account=>value("select jsonb_build_object('revision',revision,'state',state) from public.online_game_states where account_id=$1",[account]);
try{
 await db.exec(real?PARTY_EVENT_TEST_SCHEMA.replace(/^ create role .*$/m,''):PARTY_EVENT_TEST_SCHEMA);await db.exec(PARTY_EVENT_TEST_SCHEMA_LIVE);
 if(real)await installRealPartyLeaveFixture(db);
 for(const {sql,name} of partyEventMigrations({startFence:true}))await db.exec(sql).catch(e=>{throw Error(name+': '+e.message);});
 await db.exec(readFileSync(new URL('../supabase/migrations/20261209092024_combat_v2_choice_loadout_storage_guarded_v1.sql',import.meta.url),'utf8'));
 const a=partyEventHero('IRONWARDEN',CA,'Active tank',25),alt=partyEventHero('WAYFINDER',ALT,'Alternate ranger',25);
 alt.character=awardClassSkillXp(alt.character,10000).character;alt.character.id=ALT;alt.character.level=25;
 const full=structuredClone(alt.character.equipment),light={weapon:full.weapon};
 alt.character.savedLoadouts=[{id:'full',slotIndex:0,name:'Full gear',classId:'WAYFINDER',equipment:full,createdAtMs:1,updatedAtMs:1},
  {id:'light',slotIndex:1,name:'Light gear',classId:'WAYFINDER',equipment:light,createdAtMs:1,updatedAtMs:1}];
 a.otherCharacters=[{character:alt.character,inventory:alt.inventory,overflow:alt.overflow,skills:alt.skills,quests:alt.quests,currentRegionId:alt.currentRegionId,
  activity:{kind:'mining',targetId:'COPPER_ORE',startedAtMs:1,lastClaimAtMs:1}}];
 a.activity={kind:'combat',targetId:'MOSS_RAT',startedAtMs:1,lastClaimAtMs:1};
 const b=partyEventHero('DAWNKEEPER',CB,'Edda',25);
 for(const state of [a,b]){
  state.account.unlockedCombatCompanionIds=['UNIT_001','UNIT_002'];
  state.account.combatCompanionProgress=Object.fromEntries(state.account.unlockedCombatCompanionIds.map(id=>[id,{level:10,xp:0,ascensionTier:0,bondLevel:1,bondXp:0,bondTraitUnlocked:false}]));
  state.account.companionAssignments=[{assignmentId:'old-trip',companionIds:['UNIT_001'],status:'active'}];
  state.scoutingCustody={reservedCompanionIds:['UNIT_002']};
 }
 for(const account of [A,B,C])await db.query('insert into auth.users(id) values($1)',[account]);
 for(const [account,character] of [[A,a.character],[A,alt.character],[B,b.character]])await db.query(
  'insert into public.characters(id,account_id,name,gold,class_id,level,xp) values($1,$2,$3,1000,$4,$5,$6)',
  [character.id,account,character.name,character.classId,character.level,character.xp]);
 for(const [account,state] of [[A,a],[B,b]]){
  await db.query('insert into public.character_wallets(character_id,gold) values($1,1000)',[state.character.id]);
  await db.query('insert into public.online_game_states(account_id,character_id,revision,state) values($1,$2,7,$3::jsonb)',[account,state.character.id,JSON.stringify(state)]);
 }
 await db.query('insert into public.parties(id,leader_account_id,leader_character_id) values($1,$2,$3)',[PARTY,A,CA]);
 for(const [account,character] of [[A,CA],[B,CB]])await db.query('insert into public.party_members(party_id,account_id,character_id) values($1,$2,$3)',[PARTY,account,character]);
 for(const account of [A,B])await db.query("select * from private.live_mode_testers_add_v1($1,'','party_events')",[account]);
 await db.exec('select private.party_event_testing_start_v1(5,60,2)');
 const started=await ok(A,'POST','start',{difficulty:'standard',family:'broken_wards'}),eventId=started.eventId;
 const view=await ok(A,'GET');assert.equal(view.loadoutOptions.accountId,A);
 assert.equal(view.loadoutOptions.skillMode,'legacy');
 assert.deepEqual(view.loadoutOptions.characters.find(c=>c.characterId===ALT).loadouts,[{id:'full',name:'Full gear'},{id:'light',name:'Light gear'}]);
 assert.deepEqual(view.loadoutOptions.companions,[{id:'UNIT_001'},{id:'UNIT_002'}]);
 assert.equal((await ok(C,'GET')).released,false);
 const baseA=await saveState(A),baseB=await saveState(B);
 const intent=(characterId,loadoutId,companionId)=>({eventId,characterId,loadoutId,companionId});
 assert.equal((await call(A,'POST','loadout',intent(CB,null,null))).status,400);
 assert.equal((await call(A,'POST','loadout',intent(ALT,'missing','UNIT_001'))).status,400);
 assert.equal((await call(A,'POST','loadout',intent(ALT,'full','UNIT_003'))).status,400);
 assert.equal((await call(C,'POST','loadout',intent(ALT,'full','UNIT_001'))).status,403);
 assert.equal((await call(A,'POST','loadout',{...intent(ALT,'full','UNIT_001'),accountId:B})).status,400);
 // Both accounts own the same canonical companion. Their concurrent requests can only yield one committed use.
 const proveCompanionRace=real?.arm('party_event_loadout_save_server_v2');
 const pair=await Promise.all([call(A,'POST','loadout',intent(ALT,'full','UNIT_001')),call(B,'POST','loadout',intent(CB,null,'UNIT_001'))]);
 proveCompanionRace?.();
 assert.equal(pair.filter(r=>r.status===200).length,1,JSON.stringify(pair));
 assert.equal(pair.find(r=>r.status!==200).body.error,'party_event_companion_already_selected');
 if(pair[1].status===200){await ok(B,'POST','loadout',intent(CB,null,'UNIT_002'));await ok(A,'POST','loadout',intent(ALT,'full','UNIT_001'));}
 else await ok(B,'POST','loadout',intent(CB,null,'UNIT_002'));
 const strong=await fromDb(eventId,A),support=await fromDb(eventId,B);
 assert.equal(strong.characterId,ALT);assert.equal(strong.actor.classId,'WAYFINDER');assert.equal(strong.actor.role,'damage');
 assert.equal(strong.selection.companionId,'UNIT_001');assert.ok(strong.actor.tags.includes('companion:UNIT_001'));
 assert.ok(strong.actor.abilities.some(x=>x.id===ALT+':UNIT_001:assist'));assert.equal(strong.selection.skillMode,'legacy');
 assert.ok(support.actor.abilities.some(x=>x.id===CB+':UNIT_002:assist'));
 assert.equal((await ok(A,'POST','loadout',intent(ALT,'full','UNIT_001'))).changed,false);
 assert.equal((await ok(A,'POST','loadout',{})).changed,false,'legacy refresh does not switch back to active character');
 await ok(A,'POST','loadout',intent(ALT,'light','UNIT_001'));
 const weak=await fromDb(eventId,A);assert.equal(weak.selection.loadoutId,'light');
 assert.ok(strong.actor.stats.maxHp>weak.actor.stats.maxHp||strong.actor.stats.defense>weak.actor.stats.defense);
 assert.deepEqual(strong.actor.abilities.filter(a=>!a.tags?.includes('combat_companion')),weak.actor.abilities.filter(a=>!a.tags?.includes('combat_companion')),'legacy lane uses the same authored class kit, never claims selected custom skill execution');
 const stale={p_event_id:eventId,p_account_id:A,p_character_id:ALT,p_loadout_id:strong.loadoutId,p_revision:7,p_snapshot_hash:strong.snapshotHash,p_snapshot:strong,p_expected_snapshot_hash:strong.snapshotHash,p_explicit:true};
 await assert.rejects(()=>service('party_event_loadout_save_server_v2',stale),/stale_state/);
 assert.equal((await fromDb(eventId,A)).snapshotHash,weak.snapshotHash);
 if(real){
  const proveSameAccount=real.arm('party_event_loadout_save_server_v2');
  const competing=await Promise.all([call(A,'POST','loadout',intent(ALT,'full','UNIT_001')),call(A,'POST','loadout',intent(CA,null,null))]);
  proveSameAccount();assert.equal(competing.filter(r=>r.status===200).length,1,JSON.stringify(competing));
  assert.equal(competing.find(r=>r.status!==200).status,409,JSON.stringify(competing));
  const chosen=await fromDb(eventId,A),retry=await ok(A,'POST','loadout',intent(chosen.characterId,chosen.selection.loadoutId,chosen.selection.companionId));
  assert.equal(retry.changed,false);assert.equal((await fromDb(eventId,A)).snapshotHash,chosen.snapshotHash);
  await ok(A,'POST','loadout',intent(ALT,'light','UNIT_001'));
  console.log('PASS concurrent same-account different selection CAS, stale loser, exact no-op retry');
 }

 // Actual server tree/skill lane, only when independent existing gates are set in this disposable handler.
 const nodes=[statTreeV2('WAYFINDER').nodes.find(n=>n.root&&n.stat==='accuracyBps').id];
 const skills={specializationId:'v2:spec:wayfinder:deadeye',capstoneId:null,activeSkills:[{skillId:'v2:skill:wayfinder:windshot',variantId:'v2:skill:wayfinder:windshot:gale'}],talentRanks:{},signaturePassiveIds:[]};
 await db.query('insert into private.combat_v2_choice_loadouts_review_v1(character_id,account_id,revision,state) values($1,$2,1,$3::jsonb)',[ALT,A,JSON.stringify({
  schema:'choice-loadout-review-v1',accountId:A,policyVersion:CONSTELLATION_POLICY_VERSION_V2,trees:[[],nodes],builds:{characterId:ALT,revision:1,selectedSlot:0,
   presets:[{selected:skills},{selected:skills}]}})]);
 const gated=makeHandler({statTreeAuthorityFromMs:1,coopSkillTreeAuthorityFromMs:1});
 await ok(A,'POST','loadout',intent(ALT,'light','UNIT_001'),gated);
 const selected=await fromDb(eventId,A);assert.equal(selected.selection.skillMode,'selected');assert.equal(selected.selection.buildRevision,1);
 assert.ok(selected.actor.stats.accuracy>weak.actor.stats.accuracy,'explicit slot 1 tree, not currently selected slot 0');
 assert.equal(selected.actor.combatV2.specializationId,skills.specializationId);
 assert.ok(selected.actor.abilities.some(x=>x.id==='WF_SHOT:v2:0'));
 assert.deepEqual(await saveState(A),baseA);assert.deepEqual(await saveState(B),baseB,'no activity, equipment, resource or companion mission mutation');
 // Membership changes cannot select on behalf of departed members. Prior enrolled snapshot remains eligible for historical settlement.
 await db.query('update public.party_members set left_at=now() where party_id=$1 and account_id=$2',[PARTY,B]);
 assert.equal((await call(B,'POST','loadout',intent(CB,null,null))).body.error,'party_event_member_not_in_party');
 assert.equal((await fromDb(eventId,B)).snapshotHash,support.snapshotHash);
 await db.query('update public.party_members set left_at=null where party_id=$1 and account_id=$2',[PARTY,B]);
 // Actual immutable finale: old authored kit (use legacy explicit refresh before fight for shipped bundle).
 await ok(A,'POST','loadout',intent(ALT,'light','UNIT_001'));
 await db.query("update private.party_weekly_event_instances_v2 set starts_at=starts_at-interval '8 days',ends_at=ends_at-interval '8 days' where id=$1",[eventId]);
 await db.query("update private.party_weekly_event_members_v2 set week_start=week_start-interval '8 days' where event_id=$1",[eventId]);
 const frozen=await service('party_event_finale_lock_server_v3',{p_event_id:eventId});
 assert.equal(frozen.roster.find(r=>r.accountId===A).selection.characterId,ALT);
 assert.deepEqual((await service('party_event_finale_lock_server_v3',{p_event_id:eventId})).roster,frozen.roster);
 assert.equal((await call(A,'POST','loadout',intent(ALT,'full',null))).body.error,'party_event_loadout_frozen');
 assert.ok((await ok(A,'GET')).event.finale?.replay?.some(t=>t.party?.some(member=>member.by===A&&member.companionId==='UNIT_001')));
 // New formation capability is separately opt-in, never implicit for old clients.
 const version='party-event-formation-v1',formationRequest={difficulty:'standard',family:'broken_wards',formationVersion:version};
 const candidate=makeHandler({partyEventFormationAuthority:true,statTreeAuthorityFromMs:1,coopSkillTreeAuthorityFromMs:1});
 assert.equal((await ok(A,'GET','',undefined,candidate)).formationAvailable,false,'owner gate initially absent');
 assert.equal((await call(A,'POST','start',formationRequest,candidate)).body.error,'party_event_formation_unavailable');
 await db.exec('insert into private.party_event_formation_settings_v1(singleton,enabled) values(true,true)');
 assert.equal((await ok(A,'GET')).formationAvailable,false,'default service incapable even with test DB gate on');
 assert.equal((await call(A,'POST','start',formationRequest)).body.error,'party_event_formation_unavailable');
 assert.equal((await call(A,'POST','start',{difficulty:'standard',family:'broken_wards'})).body.error,'party_event_formation_unavailable','unopted old app cannot start a legacy event while B is enabled');
 assert.equal((await ok(C,'GET','',undefined,candidate)).released,false,'unlisted player remains blocked');
 const startB=await ok(A,'POST','start',formationRequest,candidate),formationEvent=startB.eventId;
 assert.notEqual(formationEvent,eventId);assert.equal(startB.formationVersion,version);
 assert.equal((await ok(A,'POST','start',formationRequest,candidate)).eventId,formationEvent,'exact HTTP retry reads back event');
 assert.equal((await call(A,'POST','start',{...formationRequest,difficulty:'heroic'},candidate)).status,409);
 assert.equal((await call(A,'POST','start',{difficulty:'standard',family:'broken_wards'})).body.error,'party_event_formation_unavailable');
 const selectB=(characterId,loadoutId,companionId)=>({eventId:formationEvent,characterId,loadoutId,companionId});
 const initial=await ok(A,'GET','',undefined,candidate);
 assert.equal(initial.formationAvailable,true);assert.equal(initial.event.strategy.version,version);assert.equal(initial.event.strategy.targetOrder,'healers_first');
 assert.equal(initial.event.strategy.revision,1);assert.equal(initial.event.strategy.intel.unknownCount,2);
 assert.equal(initial.event.strategy.intel.knownEnemies.length,1);
 assert.equal(initial.event.strategy.intel.knownEnemies[0].role,'boss');
 // Enabling the separate mitigation option cannot change an active old B event.
 await db.exec('update private.party_event_formation_settings_v1 set mitigation_enabled=true');
 assert.equal((await service('party_event_formation_status_server_v1',{p_account_id:A,p_event_id:formationEvent})).strategy.mitigationPolicy,undefined);
 const incapable=await ok(A,'GET');assert.equal(incapable.formationAvailable,false);assert.equal(incapable.event.strategy.canEdit,false);
 assert.equal(incapable.loadoutError,'party_event_formation_unavailable');
 assert.equal((await call(A,'POST','strategy',{eventId:formationEvent,targetOrder:'boss_first',expectedRevision:1})).body.error,'party_event_formation_unavailable');

 assert.ok(!JSON.stringify(initial.event.strategy).includes('formationSeed')&&!Object.hasOwn(initial.event.strategy,'seed'),'private seed never crosses HTTP');
 assert.equal((await fromDb(formationEvent,B)).selection.skillMode,'default','no custom skill record uses authoritative default kit');
 await ok(A,'POST','loadout',selectB(ALT,'light','UNIT_001'),candidate);
 await ok(B,'POST','loadout',selectB(CB,null,'UNIT_002'),candidate);
 assert.equal((await fromDb(formationEvent,A)).selection.skillMode,'selected');
 // Own-only counter guidance is projected from the actual alternate selected character's frozen actor.
 const hintedA=(await ok(A,'GET','',undefined,candidate)).event.members;
 const ownHintA=hintedA.find(member=>member.accountId===A).selection;
 assert.equal(ownHintA.characterId,ALT);assert.equal(ownHintA.loadoutId,'light');
 assert.ok(ownHintA.counterSetup.skills.some(a=>a.name==='Windshot'&&a.variantIndex===0));
 assert.ok(ownHintA.counterSetup.companionKinds.includes('weaken'));
 assert.equal(hintedA.find(member=>member.accountId===B).selection.counterSetup,undefined);
 const hintedB=(await ok(B,'GET','',undefined,candidate)).event.members;
 assert.ok(hintedB.find(member=>member.accountId===B).selection.counterSetup.skills.length>0);
 assert.equal(hintedB.find(member=>member.accountId===A).selection.counterSetup,undefined);
 assert.equal((await fromDb(formationEvent,A)).selection.counterSetup,undefined,'presentation metadata must not change frozen snapshot');

 const strategy=(targetOrder,expectedRevision)=>({eventId:formationEvent,targetOrder,expectedRevision});
 assert.equal((await call(B,'POST','strategy',strategy('boss_first',1),candidate)).status,403);
 assert.equal((await ok(A,'POST','strategy',strategy('damage_first',1),candidate)).revision,2);
 assert.equal((await ok(A,'POST','strategy',strategy('damage_first',1),candidate)).changed,false);
 assert.equal((await call(A,'POST','strategy',strategy('boss_first',1),candidate)).status,409);
 assert.equal((await ok(A,'POST','strategy',strategy('boss_first',2),candidate)).revision,3);
 assert.equal((await call(A,'POST','strategy',strategy('arbitrary',3),candidate)).status,400);
 // Guarantee a genuine camp path option in this disposable fixture, then resolve through real player votes.
 const firstFork=initial.event.path.forks[0],camp=firstFork.options.find(opt=>opt.sign==='camp');
 const slot=camp?.slot??firstFork.options.find(opt=>opt.sign!=='danger').slot;
 if(!camp)await db.query("update private.party_event_path_options_v1 set sign='camp',node='camp' where event_id=$1 and day=1 and slot=$2",[formationEvent,slot]);
 else await db.query("update private.party_event_path_options_v1 set node='camp' where event_id=$1 and day=1 and slot=$2",[formationEvent,slot]);
 await ok(A,'POST','path',{eventId:formationEvent,day:1,slot},candidate);
 await ok(B,'POST','path',{eventId:formationEvent,day:1,slot},candidate);
 const learned=(await ok(A,'GET','',undefined,candidate)).event.strategy.intel;
 assert.equal(learned.unknownCount,1);assert.equal(learned.knownEnemies.length,2);
 assert.ok(learned.knownEnemies[1].abilities?.length,'only revealed enemy ability metadata');
 await db.query("update private.party_event_path_forks_v1 set outcome=outcome where event_id=$1 and day=1",[formationEvent]);
 assert.deepEqual((await ok(A,'GET','',undefined,candidate)).event.strategy.intel,learned,'duplicate resolution does not discover another guard');
 // A lost first encounter cannot reveal more on a later tester replay. This seed-only setup
 // deliberately writes the first outcome to exercise the persistence guard independently of balance.
 await db.query("insert into private.party_event_path_forks_v1(event_id,day,opens_at,closes_at,status,chosen_slot,node,outcome,resolved_at) values($1,2,now(),now(),'resolved',1,'elite',$2::jsonb,now())",[formationEvent,{pending:true}]);
 await db.query("update private.party_event_path_forks_v1 set outcome=$2::jsonb where event_id=$1 and day=2",[formationEvent,{fought:true,won:false}]);
 await db.query("update private.party_event_path_forks_v1 set outcome=$2::jsonb where event_id=$1 and day=2",[formationEvent,{fought:true,won:true,attempt:1}]);
 assert.deepEqual((await ok(A,'GET','',undefined,candidate)).event.strategy.intel,learned,'later successful tester retry cannot acquire unearned intel');
 // Move the tester to finale with explicit strategy and selected custom skill still in use.
 await db.query("update private.party_weekly_event_members_v2 set activity_points=20 where event_id=$1",[formationEvent]);
 const finale=(await ok(A,'POST','test',{eventId:formationEvent,action:'to_finale'},candidate)).event;
 assert.ok(finale.finale?.replay?.some(t=>t.formation?.enemies.length===3),JSON.stringify(finale.finale));
 assert.equal(finale.strategy.targetOrder,'boss_first');assert.equal(finale.strategy.canEdit,false);
 const record=await value('select result_json from private.party_event_boss_results_v2 where event_id=$1',[formationEvent]);
 assert.deepEqual(record.formationStrategy,{formationVersion:version,targetOrder:'boss_first'});
 const firstEnemies=record.replay.tiers[0].formation.enemies.map(({enemyId,name,role,artKey})=>({enemyId,name,role,artKey}));
 assert.ok(firstEnemies.some(e=>e.enemyId===learned.knownEnemies[1].enemyId&&e.name===learned.knownEnemies[1].name),'preparation intel matches actual battle');
 assert.equal((await call(A,'POST','strategy',strategy('healers_first',3),candidate)).body.error,'party_event_strategy_locked');
 const rerun=(await ok(A,'POST','test',{eventId:formationEvent,action:'finale_again'},candidate)).event;
 assert.ok(rerun.finale?.replay?.some(t=>t.formation?.enemies.length===3));
 const nextRecord=await value('select result_json from private.party_event_boss_results_v2 where event_id=$1',[formationEvent]);
 assert.deepEqual(nextRecord.replay.tiers[0].formation.enemies.map(({enemyId,name,role,artKey})=>({enemyId,name,role,artKey})),firstEnemies,'combat RNG rerun does not change hidden formation');
 // The prospective mitigation event travels through the actual dedicated
 // production controller and exact existing canonical shared actions.
 const fs=await import('node:fs/promises'),os=await import('node:os'),path=await import('node:path'),urls=await import('node:url');
 const edgeDir=await fs.mkdtemp(path.join(os.tmpdir(),'party-prod-real-artifact-'));
 const edgePath=path.join(edgeDir,'party-formation.mjs');
 const productionOrigin='https://nyjwigipamnvpdvpauuv.supabase.co';
 let compiledHandler;const previousDeno=globalThis.Deno;
 try{
  await fs.copyFile(new URL('../supabase/functions/party-formation/index.ts',import.meta.url),edgePath);
  globalThis.Deno={env:{get:key=>({SUPABASE_URL:productionOrigin,SUPABASE_ANON_KEY:'fake-only-public',SUPABASE_SERVICE_ROLE_KEY:'fake-only-service',PARTY_FORMATION_AUTHORITY_V1:'true',PARTY_FORMATION_TREE_ACTIVE_FROM_MS:'1',PARTY_FORMATION_TEST_CONTROLS_V1:'false'})[key]},serve:callback=>{compiledHandler=callback;}};
  await import(urls.pathToFileURL(edgePath).href);
 }finally{globalThis.Deno=previousDeno;await fs.rm(edgeDir,{recursive:true,force:true});}
 assert.equal(typeof compiledHandler,'function');
 // Actual generated production Edge: only mock Auth/release policy; every
 // service RPC executes against the disposable database, never the network.
 let productionDepth=0,originalFetch;
 const production=async request=>{
  const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
  if(productionDepth++===0){originalFetch=globalThis.fetch;globalThis.fetch=async (input,init)=>{
   const u=new URL(String(input)),h=new Headers(init?.headers);assert.equal(u.origin,productionOrigin);
   if(u.pathname==='/rest/v1/app_release_policy')return reply([{platform:'android',latest_version:'2.0.7',minimum_version:'0.1.0',force_after:null,maintenance_mode:false}]);
   if(u.pathname==='/auth/v1/user'){const token=h.get('authorization')?.slice(7);return [A,B,C].includes(token)?reply({id:token}):reply({},401);}
   assert.equal(h.get('authorization'),'Bearer fake-only-service');assert.ok(u.pathname.startsWith('/rest/v1/rpc/'));
   try{return reply(await service(u.pathname.split('/').at(-1),JSON.parse(String(init?.body))));}
   catch(e){if(e instanceof GameplayError)return reply({code:'P0001',message:e.message},400);throw e;}
  };}
  try{return await compiledHandler(request);}finally{if(--productionDepth===0){globalThis.fetch=originalFetch;originalFetch=undefined;}}
 };
 const prodPath=(action,eventId)=>productionOrigin+'/functions/v1/party-formation/v1/'+action+(eventId?'?eventId='+eventId:'');
 const productionCandidate=async request=>{
  const action=new URL(request.url).pathname.split('/').at(-1),headers=request.headers,method=request.method;
  if(method==='GET'&&action==='party-event'){
   const cap=await production(new Request(prodPath('capability'),{headers})),read=await cap.json();
   if(read.eventId)return production(new Request(prodPath('status',read.eventId),{headers}));
   const legacy=await handler(request);return new Response(JSON.stringify({...await legacy.json(),formationAvailable:read.available}),{status:legacy.status});
  }
  if(method==='POST'&&['start','loadout','strategy','test'].includes(action)){
   const body=await request.clone().json(),cap=await production(new Request(prodPath('capability'),{headers})),read=await cap.json();
   if(action==='start'&&body.formationVersion||action!=='start'&&read.eventId)
    return production(new Request(prodPath(action,action==='start'?null:read.eventId),{headers,method,body:JSON.stringify(body)}));
  }
  return handler(request); // canonical enrollment, path, donations, rewards, rankings, shop
 };
 // New policy can only be reserved on creation, after the old B result is frozen.
 const actualA=(await saveState(A)).state,actualB=(await saveState(B)).state;
 const alternate=actualA.otherCharacters.find(row=>row.character.id===ALT).character;
 const copies=[];
 for(const [slot,stat,gem] of [['ring','ward','gem:stat2_fortitude:g1'],['amulet','penetration','gem:stat2_sharpness:g1']]){
  const itemId=alternate.equipment[slot],rarity='rare',bonusVersion=equipmentBonusMintVersion(itemId),cfg=equipmentBonusConfig(itemId,rarity,bonusVersion);
  assert.ok(cfg.pool.includes(stat));
  const pool=[stat,...cfg.pool.filter(s=>s!==stat)].slice(0,cfg.count),bonuses=pool.map(s=>({stat:s,basisPoints:equipmentBonusRange(cfg.tier,s,cfg.slot,rarity,bonusVersion)[0]}));
  copies.push({id:'mitigation:'+slot,itemId,ownerCharacterId:ALT,rarity,quality:80,acquireSource:'craft',sourceReceiptKey:'receipt:mitigation:'+slot,createdAtMs:1,equipmentBonuses:bonuses,equipmentBonusRollVersion:bonusVersion,enhancement:{rank:0,failures:0,gemIds:[],statGemId:gem,statGemRollPercent:120}});
 }
 alternate.equipmentInstanceIds=Object.fromEntries(copies.map((copy,i)=>[['ring','amulet'][i],copy.id]));
 alternate.savedLoadouts.find(p=>p.id==='full').equipmentInstanceIds=structuredClone(alternate.equipmentInstanceIds);
 actualA.account.craftedGearInstances=copies;
 actualB.character=awardClassSkillXp(actualB.character,10000).character;
 const wardNodes=['DAWNKEEPER:2:t1','DAWNKEEPER:2:t2'];
 const wardTree=compileGameplayTreeV2('DAWNKEEPER',combinedClassCombatSkillProgress(actualB.character).level,wardNodes);
 assert.ok(wardTree.wardBps>0);
 await db.query('insert into private.combat_v2_choice_loadouts_review_v1(character_id,account_id,revision,state) values($1,$2,1,$3::jsonb)',[CB,B,JSON.stringify({schema:'choice-loadout-review-v1',accountId:B,policyVersion:CONSTELLATION_POLICY_VERSION_V2,trees:[wardNodes,[]],builds:{characterId:CB,revision:1,selectedSlot:0,presets:[null,null]}})]);
 for(const [account,state] of [[A,actualA],[B,actualB]])await db.query('update public.online_game_states set state=$2::jsonb,revision=revision+1 where account_id=$1',[account,state]);
 const expectedA=await saveState(A),expectedB=await saveState(B);
 const startMitigation=await ok(A,'POST','start',formationRequest,productionCandidate),mitigationEvent=startMitigation.eventId;
 assert.notEqual(mitigationEvent,formationEvent);
 assert.equal(await value('select status from private.party_weekly_event_instances_v2 where id=$1',[formationEvent]),'completed','new B does not cancel historical B');
 assert.equal((await ok(A,'POST','start',formationRequest,productionCandidate)).eventId,mitigationEvent,'actual generated dedicated POST retry is readback');
 assert.equal((await call(A,'POST','start',{...formationRequest,family:'nightfall_hunt'},productionCandidate)).status,409);
 assert.equal((await call(A,'POST','start',{difficulty:'standard',family:'broken_wards'})).body.error,'party_event_formation_unavailable','canonical old client cannot cancel active dedicated event');
 const mitigationPolicy='party-event-mitigation-v1';
 const serviceStrategy=(await service('party_event_formation_status_server_v1',{p_account_id:A,p_event_id:mitigationEvent})).strategy;
 assert.equal(serviceStrategy.mitigationPolicy,mitigationPolicy);
 // Canonical scope covers shared actions without arming the real compiler.
 const canonicalB=await ok(A,'GET');assert.equal(canonicalB.event.strategy.version,version);assert.equal(canonicalB.formationAvailable,false);
 const setupB=await ok(A,'GET','',undefined,productionCandidate);assert.equal(setupB.event.eventId,mitigationEvent);
 // Both enrolled members can vote through the existing canonical path. Force
 // an ordinary camp option in this disposable event only; no hidden reveal forgery.
 const fork=setupB.event.path.forks[0],option=fork.options.find(o=>o.sign==='camp')??fork.options.find(o=>o.sign!=='danger');
 await db.query("update private.party_event_path_options_v1 set sign='camp',node='camp' where event_id=$1 and day=1 and slot=$2",[mitigationEvent,option.slot]);
 await ok(A,'POST','path',{eventId:mitigationEvent,day:1,slot:option.slot});
 await ok(B,'POST','path',{eventId:mitigationEvent,day:1,slot:option.slot});
 assert.equal((await ok(A,'GET','',undefined,productionCandidate)).event.strategy.intel.unknownCount,1);

 // Switching the flag off cannot change existing reserved events.
 await db.exec('update private.party_event_formation_settings_v1 set mitigation_enabled=false');
 assert.equal((await service('party_event_formation_status_server_v1',{p_account_id:A,p_event_id:mitigationEvent})).strategy.mitigationPolicy,mitigationPolicy);
 await assert.rejects(()=>db.query('update private.party_event_formation_strategy_v1 set mitigation_policy=null where event_id=$1',[mitigationEvent]),/MITIGATION_IMMUTABLE/);
 const intentM=(characterId,loadoutId,companionId)=>({eventId:mitigationEvent,characterId,loadoutId,companionId});
 await ok(A,'POST','loadout',intentM(ALT,'full','UNIT_001'),productionCandidate);
 await ok(B,'POST','loadout',intentM(CB,null,'UNIT_002'),productionCandidate);
 const fullM=await fromDb(mitigationEvent,A),defaultM=await fromDb(mitigationEvent,B);
 const workingA=projectCharacter(structuredClone(actualA),ALT),fullStats=effectiveStats(workingA);
 const defaultStats=effectiveStats(actualB,wardTree);
 assert.deepEqual(fullM.partyEventMitigation,{policy:mitigationPolicy,ward:Math.min(1,fullStats.ward),penetration:Math.min(1,fullStats.penetration)});
 assert.equal(fullM.selection.skillMode,'selected');assert.ok(fullM.partyEventMitigation.ward>0&&fullM.partyEventMitigation.penetration>0);
 assert.deepEqual(defaultM.partyEventMitigation,{policy:mitigationPolicy,ward:Math.min(1,defaultStats.ward),penetration:Math.min(1,defaultStats.penetration)});
 assert.equal(defaultM.selection.skillMode,'default');assert.ok(!defaultM.actor.combatV2&&defaultM.partyEventMitigation.ward>0);
 // Same selected character, actually weaker owned gear preset and a different tree slot.
 await ok(A,'POST','loadout',intentM(ALT,'light','UNIT_001'),productionCandidate);
 const lightM=await fromDb(mitigationEvent,A);
 assert.ok(lightM.partyEventMitigation.ward<fullM.partyEventMitigation.ward&&lightM.partyEventMitigation.penetration<fullM.partyEventMitigation.penetration);
 assert.notEqual(lightM.snapshotHash,fullM.snapshotHash);
 const publicM=await ok(A,'GET','',undefined,productionCandidate);
 assert.ok(!JSON.stringify(publicM).includes('partyEventMitigation')&&!JSON.stringify(publicM).includes('mitigationPolicy'),'server-only sidecar does not leak into public status');
 assert.equal((await call(A,'POST','loadout',{...intentM(ALT,'full','UNIT_001'),partyEventMitigation:{ward:1,penetration:1}},productionCandidate)).status,400);
 assert.deepEqual(await saveState(A),expectedA);assert.deepEqual(await saveState(B),expectedB);
 // DB rejects malformed snapshots and missing sidecars. The route also binds
 // the hash; only the full checked loadout is permitted for the real finale.
 await assert.rejects(()=>db.query("update private.party_event_boss_loadouts_v2 set snapshot_json=snapshot_json-'partyEventMitigation' where event_id=$1 and account_id=$2",[mitigationEvent,A]),/INVALID_MITIGATION_SNAPSHOT/);
 await assert.rejects(()=>db.query("update private.party_event_boss_loadouts_v2 set snapshot_json=jsonb_set(snapshot_json,'{partyEventMitigation,ward}','2'::jsonb) where event_id=$1 and account_id=$2",[mitigationEvent,A]),/INVALID_MITIGATION_SNAPSHOT/);
 await ok(A,'POST','loadout',intentM(ALT,'full','UNIT_001'),productionCandidate);
 // Canonical enrollment and donation use the exact same event and receipt.
 await ok(A,'POST','enroll',{eventId:mitigationEvent});
 const order=setupB.event.supplyOrders.find(o=>o.stage===1&&o.targetQuantity>0);
 const currentSave=await saveState(A),stock=currentSave.state.inventory.stacks.find(s=>s.itemId===order.itemId&&!s.instanceId);
 if(stock)stock.quantity+=2;else currentSave.state.inventory.stacks.push({itemId:order.itemId,quantity:2});
 await db.query('update public.online_game_states set state=$2::jsonb,revision=revision+1 where account_id=$1',[A,currentSave.state]);
 const donation={orderId:order.orderId,quantity:1,requestId:'party-production-donation-proof'};
 const paid=await ok(A,'POST','donate',donation),donatedSave=await saveState(A);
 const repeated=await ok(A,'POST','donate',donation);assert.equal(paid.alreadyProcessed,false);assert.equal(repeated.alreadyProcessed,true);assert.deepEqual(await saveState(A),donatedSave);
 // The daily path's actual one-enemy combat is resolved only on the
 // dedicated B status route; canonical clients can still submit votes.
 assert.equal((await call(A,'POST','test',{eventId:mitigationEvent,action:'next_day'},productionCandidate)).status,403,'tester mutation is off in dedicated production artifact');
 // Advance only the disposable fixture's clock and run the same path-open
 // worker as a normal weekly event; no player tester control is needed.
 await db.query("select private.party_event_test_shift_v1(id,starts_at+interval '1 day'-now()+interval '1 second') from private.party_weekly_event_instances_v2 where id=$1",[mitigationEvent]);
 await db.query('select private.party_event_path_open_v1($1)',[mitigationEvent]);
 const day2=(await ok(A,'GET','',undefined,productionCandidate)).event.path.forks.find(f=>f.status==='open');
 assert.ok(day2&&day2.day===2);
 const fightOption=day2.options.find(o=>o.sign==='danger')??day2.options[0];
 await db.query("update private.party_event_path_options_v1 set sign='danger',node='encounter' where event_id=$1 and day=$2 and slot=$3",[mitigationEvent,day2.day,fightOption.slot]);
 await ok(A,'POST','path',{eventId:mitigationEvent,day:day2.day,slot:fightOption.slot});
 await ok(B,'POST','path',{eventId:mitigationEvent,day:day2.day,slot:fightOption.slot});
 const pendingPath=(await ok(A,'GET')).event.path.forks.find(f=>f.day===day2.day);
 assert.equal(pendingPath.outcome.pending,true,'legacy incapable status cannot resolve B daily combat');
 const resolvedPath=(await ok(A,'GET','',undefined,productionCandidate)).event.path.forks.find(f=>f.day===day2.day);
 assert.equal(resolvedPath.outcome.fought,true);assert.notEqual(resolvedPath.outcome.pending,true);
 assert.deepEqual((await ok(A,'GET','',undefined,productionCandidate)).event.path.forks.find(f=>f.day===day2.day).outcome,resolvedPath.outcome,'repeated status never fights the same encounter again');
 await db.query('update private.party_weekly_event_members_v2 set activity_points=20 where event_id=$1',[mitigationEvent]);
 await ok(A,'POST','loadout',intentM(ALT,'full','UNIT_001'),productionCandidate);
 await ok(B,'POST','loadout',intentM(CB,null,'UNIT_002'),productionCandidate);
 if(real){
  const previous=await fromDb(mitigationEvent,B),proveLeaveRace=real.arm(['party_event_loadout_save_server_v2','leave_persistent_party_v16']);
  const [selection,left]=await Promise.all([call(B,'POST','loadout',intentM(CB,null,null),productionCandidate),real.memberLeave(B,PARTY,'party-lineup-leave-race')]);
  proveLeaveRace();assert.equal(left,PARTY);const after=await fromDb(mitigationEvent,B);
  if(selection.status===200)assert.equal(after.selection.companionId,null);else{assert.match(selection.body.error,/member_not_in_party/);assert.equal(after.snapshotHash,previous.snapshotHash);}
  assert.equal((await value('select count(*)::int from private.party_weekly_event_members_v2 where event_id=$1 and account_id=$2',[mitigationEvent,B])),1,'departed enrolled member keeps immutable settlement eligibility');
  assert.equal(await real.memberJoin(B,PARTY,CB,'support','party-lineup-rejoin-race'),PARTY);
  await ok(B,'POST','loadout',intentM(CB,null,'UNIT_002'),productionCandidate);
  console.log('PASS actual leave versus selected snapshot; valid pre-leave commit or closed refusal, no stale overwrite; actual rejoin preserves event roster');
 }
 await db.query("select private.party_event_test_shift_v1(id,ends_at-now()+interval '1 hour 1 second') from private.party_weekly_event_instances_v2 where id=$1",[mitigationEvent]);
 // Canonical status cannot lock/resolve the B finale; ordinary dedicated GET
 // settles the due event even with all player tester controls off.
 assert.equal((await ok(A,'GET')).event.finaleDue,true);
 let newFinale;
 if(real){
  const proveFinaleRace=real.arm(['party_event_strategy_save_server_v1','party_event_finale_lock_server_v3']);
  const ended=await Promise.allSettled([service('party_event_strategy_save_server_v1',{p_account_id:A,p_event_id:mitigationEvent,p_target_order:'buffers_first',p_expected_revision:1}),service('party_event_finale_lock_server_v3',{p_event_id:mitigationEvent})]);
  proveFinaleRace();assert.equal(ended[0].status,'rejected');assert.match(ended[0].reason.message,/STRATEGY_LOCKED/);assert.equal(ended[1].status,'fulfilled');
  const accepted=ended[1].value;assert.equal(accepted.formationStrategy.mitigationPolicy,mitigationPolicy);
  // Soft drain: disable new B starts, retain runtime for already reserved events.
  await db.exec('update private.party_event_formation_settings_v1 set enabled=false,mitigation_enabled=false');
  assert.equal((await service('party_event_formation_status_server_v1',{p_account_id:A,p_event_id:mitigationEvent})).formationAvailable,false);
  assert.equal((await call(A,'POST','start',{difficulty:'standard',family:'broken_wards'})).status,409,'old client denied while expired B is draining');
  const proveRecordRace=real.arm('party_event_finale_record_server_v3');
  const recorded=await Promise.all([ok(A,'GET','',undefined,productionCandidate),ok(B,'GET','',undefined,productionCandidate)]);
  proveRecordRace();assert.ok(recorded.every(r=>r.event.status==='completed'&&r.event.finale));
  newFinale=recorded[0].event;
  const finalRows=await value('select count(*)::int from private.party_event_boss_results_v2 where event_id=$1',[mitigationEvent]);assert.equal(finalRows,1);
  assert.equal(await value('select count(*)::int from private.party_weekly_event_reward_entitlements_v2 where event_id=$1',[mitigationEvent]),2);
  const seed=await service('party_event_formation_status_server_v1',{p_account_id:A,p_event_id:mitigationEvent});assert.equal(seed.strategy.seed,accepted.formationStrategy.formationSeed);assert.equal(seed.strategy.targetOrder,accepted.formationStrategy.targetOrder);
  console.log('PASS concurrent expired strategy/finale, immutable policy/seed, two real finale workers, one result/two entitlements, B disabled drain');
 }else newFinale=(await ok(A,'GET','',undefined,productionCandidate)).event;
 assert.ok(newFinale.finale?.replay?.some(t=>t.formation?.enemies.length===3));
 const newRecord=await value('select result_json from private.party_event_boss_results_v2 where event_id=$1',[mitigationEvent]);
 assert.equal(newRecord.formationStrategy.mitigationPolicy,mitigationPolicy);
 const frozenM=lastFormationLock;
 assert.equal(frozenM.formationStrategy.mitigationPolicy,mitigationPolicy);
 assert.deepEqual(frozenM.roster.find(r=>r.accountId===A).partyEventMitigation,fullM.partyEventMitigation);
 assert.deepEqual(frozenM.roster.find(r=>r.accountId===B).partyEventMitigation,defaultM.partyEventMitigation);
 // The final reward and a repeated request use the same canonical receipt;
 // dedicated transport may never grant Gold/XP or buy shop offers.
 const claimM={eventId:mitigationEvent,choice:'warrior'};
 const claim1=await ok(A,'POST','reward',claimM),afterClaim=await saveState(A);
 const claim2=await ok(A,'POST','reward',claimM);assert.ok(['claimed','already_claimed','closed_unpaid'].includes(claim1.status));
 assert.ok(['already_claimed','closed_unpaid'].includes(claim2.status));assert.deepEqual(await saveState(A),afterClaim);
 console.log('PASS actual generated dedicated B start/status/loadout/daily/finale with tester controls OFF, canonical enroll/path/donation/reward repeat, no duplicate gameplay writes');

 console.log('PASS new B policy only at creation; actual owned affix/gem presets + default Ward tree, immutable hash, HTTP/DB final lock, client cannot forge or see sidecar');
 if(real){
  const before=await saveState(B),sigilsBefore=Number(await value('select coalesce((select balance from public.party_sigil_wallets_v1 where account_id=$1),0)',[B]));
  const proveClaimRace=real.arm(['party_event_reward_commit_server_v1','leave_persistent_party_v16'],3);
  const request={eventId:mitigationEvent,choice:'warrior'};
  const [paid,replayed,left]=await Promise.all([ok(B,'POST','reward',request,candidate),ok(B,'POST','reward',request,candidate),real.memberLeave(B,PARTY,'party-claim-leave-race')]);
  proveClaimRace();assert.equal(left,PARTY);assert.deepEqual([paid.status,replayed.status].sort(),['already_claimed','claimed']);
  const receipt=[paid,replayed].find(r=>r.status==='claimed'),after=await saveState(B);
  assert.equal(after.revision,before.revision+1);assert.equal(after.state.character.gold,before.state.character.gold+receipt.bundle.gold);
  assert.equal(await value('select balance from public.party_sigil_wallets_v1 where account_id=$1',[B]),sigilsBefore+receipt.sigilsGranted);
  assert.equal(await value('select count(*)::int from private.party_event_test_payouts_v1 where event_id=$1 and account_id=$2',[mitigationEvent,B]),1);
  assert.equal(await value("select count(*)::int from public.party_sigil_ledger_v1 where account_id=$1 and source_key='event:'||$2::text",[B,mitigationEvent]),1);
  assert.equal(await value('select gold from public.character_wallets where character_id=$1',[CB]),after.state.character.gold);
  assert.equal(await value('select gold from public.characters where id=$1',[CB]),after.state.character.gold);
  assert.equal((await service('party_event_formation_status_server_v1',{p_account_id:B,p_event_id:mitigationEvent})).strategy.mitigationPolicy,mitigationPolicy);
  await db.exec("update private.party_event_testing_v1 set expires_at=now()-interval '1 second' where id=1");
  assert.equal((await ok(B,'GET','',undefined,productionCandidate)).released,false);
  assert.equal((await call(B,'POST','reward',request,candidate)).status,403);
  assert.deepEqual(await saveState(B),after);
  await db.exec("update private.party_event_testing_v1 set expires_at=now()+interval '1 day' where id=1");
  assert.equal((await ok(B,'POST','reward',request,candidate)).status,'already_claimed');assert.deepEqual(await saveState(B),after);
  console.log('PASS concurrent exact reward settlement/replay vs actual party leave; one wallet/save/ledger receipt, expired access denies, reopening preserves earned reward');
 }

 // After the owner drains and disables B, legacy operation is still usable.
 // It must not cancel the old B result rows or make an earned receipt disappear.
 if(real)await real.memberJoin(B,PARTY,CB,'support','party-after-drain-rejoin');
 const oldB=await value('select to_jsonb(i) from private.party_weekly_event_instances_v2 i where id=$1',[mitigationEvent]);
 await db.exec('update private.party_event_formation_settings_v1 set enabled=false,mitigation_enabled=false');
 const newLegacy=await ok(A,'POST','start',{difficulty:'standard',family:'broken_wards'});
 assert.notEqual(newLegacy.eventId,mitigationEvent);
 assert.deepEqual(await value('select to_jsonb(i) from private.party_weekly_event_instances_v2 i where id=$1',[mitigationEvent]),oldB);
 assert.deepEqual(await value('select result_json from private.party_event_boss_results_v2 where event_id=$1',[mitigationEvent]),newRecord);
 assert.ok(['already_claimed','closed_unpaid'].includes((await ok(A,'POST','reward',claimM)).status));
 console.log('PASS canonical legacy start after B drain preserves historical B event/result/earned reward replay');
 console.log('PASS: actual B route readiness gate, selected skill authority, leader CAS, no hidden intel/seed, daily choice and retry-safe intel, 3-actor combat, locked strategy and immutable composition on rerun');
 console.log('PASS: selected alternate character, two distinct gear presets, distinct actual companion assists, concurrent conflict/CAS, optional gated selected skills, no save mutation, frozen finale and recorded companion replay');
}finally{await db.close();}
