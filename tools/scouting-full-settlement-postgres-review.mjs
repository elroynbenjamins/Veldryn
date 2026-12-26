import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {createInterface} from 'node:readline';
const require=createRequire(import.meta.url);
if(process.env.PGDATABASE!=='scouting_review_ci'||process.env.PGHOST!=='127.0.0.1')throw Error('disposable database only');
const {migrateCanonicalScoutingReview}=require('../apps/mobile/.core-build/backend/online/scouting-canonical-migration-review.js');
const {createScoutingSqlRepositoryReview}=require('../apps/mobile/.core-build/backend/online/scouting-sql-repository-review.js');
const {createScoutingRuntimeReview}=require('../apps/mobile/.core-build/backend/online/scouting-runtime-review.js');
const {newGame,createCharacter}=require('../apps/mobile/.core-build/apps/mobile/src/core/game.js');
const {totalXpAtLevel,accountExplorationLevelFromXp,accountExplorationTotalXpAtLevel}=require('../apps/mobile/.core-build/apps/mobile/src/core/progression.js');
const {defaultCompanionSanctuary}=require('../apps/mobile/.core-build/apps/mobile/src/core/combat-companions.js');
const {applyScoutingGameReview,loadScoutingGameReview,emptyScoutingHistory}=require('../apps/mobile/.core-build/backend/online/scouting-game-save-codec-review.js');
// Test-only pinned psql transport; no package dependency or hosted credentials.
// All parameters are fixed synthetic fixture values or trusted engine outputs.
const literal=v=>{
 if(v===null)return 'NULL';
 if(typeof v==='number'&&Number.isSafeInteger(v))return String(v);
 if(typeof v==='string')return "E'"+v.replaceAll('\\','\\\\').replaceAll("'","''")+"'";
 if(Array.isArray(v)&&v.every(x=>typeof x==='string'))return 'ARRAY['+v.map(literal).join(',')+']::text[]';
 throw Error('unsupported fixture SQL parameter');
};
function connection(){
 const proc=spawn('psql',['-X','-qAt','-v','ON_ERROR_STOP=1'],{stdio:['pipe','pipe','pipe']});
 let pending,serial=0,stderr='';
 proc.stderr.on('data',d=>{stderr+=d.toString()});
 const lines=createInterface({input:proc.stdout});
 lines.on('line',line=>{
  if(!pending)return;
  if(line===pending.marker){const p=pending;pending=undefined;p.resolve(p.lines.join('\n'));}else pending.lines.push(line);
 });
 const stopped=new Promise(resolve=>proc.once('close',code=>{if(pending){pending.reject(Error(stderr||'psql exited '+code));pending=undefined;}resolve(code)}));
 proc.on('error',error=>{if(pending){pending.reject(error);pending=undefined;}});
 const send=sql=>new Promise((resolve,reject)=>{
  if(pending||proc.exitCode!==null)return reject(Error('connection unavailable'));
  const marker='SCOUT_QA_END_'+(++serial);
  pending={marker,lines:[],resolve,reject};
  proc.stdin.write(sql+'\n\\echo '+marker+'\n');
 });
 return {send,async close(){if(proc.exitCode===null)proc.stdin.end('\\q\n');await stopped;}};
}
let failSave=false;
const db={async transaction(fn){
 const con=connection();
 try{
  await con.send('BEGIN;');
  const sql={async query(statement,params=[]){
   if(failSave&&statement.startsWith('update public.online_game_states set state='))throw Error('injected_save_failure');
   const expanded=statement.replace(/\$(\d+)/g,(_,n)=>{const index=Number(n)-1;if(index<0||index>=params.length)throw Error('missing SQL parameter');return literal(params[index]);});
   const data=await con.send("WITH q AS ("+expanded+") SELECT coalesce(json_agg(q),'[]'::json) FROM q;");
   return {rows:JSON.parse(data)};
  }};
  const result=await fn(sql);await con.send('COMMIT;');return result;
 }catch(error){try{await con.send('ROLLBACK;')}catch{/* failed connection already rolled back */}throw error;}
 finally{await con.close();}
}};
const A='00000000-0000-4000-8000-000000000101',C='00000000-0000-4000-8000-000000000102';
const read=async(sql,params=[])=>db.transaction(tx=>tx.query(sql,params).then(r=>r.rows));
// Compare every exact level boundary and the XP immediately below it across SQL and TypeScript.
const thresholds=Array.from({length:100},(_,i)=>accountExplorationTotalXpAtLevel(i+1));
const cases=thresholds.flatMap((xp,i)=>i===0?[[xp,1]]:[[xp-1,i],[xp,i+1]]);
const parity=await read('select xp, expected, public.scouting_skill_level_from_xp_v1(xp) as actual from (values '+cases.map(([xp,level])=>'('+xp+'::bigint,'+level+')').join(',')+') t(xp,expected)');
assert.equal(parity.length,cases.length);assert.ok(parity.every(r=>r.actual===r.expected),'SQL/account Exploration curve parity');
const state=createCharacter(newGame(Date.now()),'IRONWARDEN','Scouting QA');
state.character.id=C;state.character.gold=1000;delete state.character.equippedCombatCompanionId;
state.account.longTermAccountScopeId=A;
state.account.unlockedCombatCompanionIds=['UNIT_001'];
state.account.combatCompanionProgress={UNIT_001:{companionId:'UNIT_001',level:10,xp:0,ascensionTier:0,bondLevel:1,bondXp:0,bondTraitUnlocked:false}};
state.account.companionSanctuary={...defaultCompanionSanctuary(),expeditionPensLevel:2};
state.skills=state.skills.map(s=>s.skillId==='exploration'?{...s,level:20,xp:totalXpAtLevel(20)}:s);
state.exploredRouteIds=['SCOUT_GREENFIELDS'];
state.inventory.stacks=[{itemId:'TRAVEL_RATION',quantity:10}];
state.bank.stacks=[{itemId:'TRAVEL_RATION',quantity:90}];
await db.transaction(async sql=>{
 await sql.query('insert into auth.users(id) values($1) returning id',[A]);
 await sql.query('insert into public.characters(id,account_id,gold) values($1,$2,1000) returning id',[C,A]);
 await sql.query('insert into public.character_wallets(character_id,gold) values($1,1000) returning character_id',[C]);
 await sql.query('insert into public.online_game_states(account_id,character_id,state) values($1,$2,$3::jsonb) returning account_id',[A,C,JSON.stringify(state)]);
});
const repo=createScoutingSqlRepositoryReview(db,true);
const closed=createScoutingSqlRepositoryReview(db);
assert.throws(()=>closed.snapshot(A,C),/UNAVAILABLE/);
// Refuse conversion of a still-running legacy activity; no migration rows
// or XP can be partially persisted. The original state is restored in this fixture.
const blockedLegacy={...state,activity:{kind:'exploration',targetId:'SCOUT_GREENFIELDS',startedAtMs:0,lastClaimAtMs:0}};
await read('update public.online_game_states set state=$2::jsonb where account_id=$1 returning revision',[A,JSON.stringify(blockedLegacy)]);
await assert.rejects(repo.migrateAccount({accountId:A,nowMs:0}),/legacy_drain_required/);
assert.equal((await read('select account_id from public.account_exploration_v1 where account_id=$1',[A])).length,0);
assert.equal((await read('select character_id from public.character_scouting_access_v1 where account_id=$1',[A])).length,0);
await read('update public.online_game_states set state=$2::jsonb where account_id=$1 returning revision',[A,JSON.stringify(state)]);
const beforeMigration=(await read('select state,revision::text as revision from public.online_game_states where account_id=$1',[A]))[0];
const migrations=await Promise.all([repo.migrateAccount({accountId:A,nowMs:0}),repo.migrateAccount({accountId:A,nowMs:0})]);
assert.equal(migrations.filter(x=>!x.alreadyMigrated).length,1);
assert.equal(migrations[0].xp,totalXpAtLevel(20));
assert.equal(migrations[1].xp,migrations[0].xp);
const afterMigration=(await read('select state,revision::text as revision from public.online_game_states where account_id=$1',[A]))[0];
assert.deepEqual(afterMigration.state,{...beforeMigration.state,account:{...beforeMigration.state.account,explorationProgress:{version:1,accountId:A,xp:totalXpAtLevel(20),retainedSlots:migrations[0].retainedSlots}}},'migration changes only the account mirror');
assert.equal(Number(afterMigration.revision),Number(beforeMigration.revision)+1,'one migration advances revision exactly once');
assert.equal((await repo.snapshot(A,C)).account.level,accountExplorationLevelFromXp(totalXpAtLevel(20)));
assert.equal((await repo.snapshot(A,C)).character.discoveredRouteIds[0],'SCOUT_GREENFIELDS');
const migrateAgain=await repo.migrateAccount({accountId:A,nowMs:0});
assert.equal(migrateAgain.alreadyMigrated,true);
assert.equal(migrateAgain.xp,migrations[0].xp);
assert.equal((await read('select revision::text as revision from public.online_game_states where account_id=$1',[A]))[0].revision,afterMigration.revision);
// Rehearse an existing legacy SQL capture that lacks the canonical marker.
// Only the explicit repair path can change the save; no second XP award.
const repair=()=>db.transaction(sql=>migrateCanonicalScoutingReview(sql,A,'disposable-review'));
const captureBefore=await read('select * from public.account_exploration_v1 where account_id=$1',[A]);
const accessBefore=await read('select * from public.character_scouting_access_v1 where account_id=$1',[A]);
const noMarker=structuredClone(afterMigration.state);delete noMarker.account.explorationProgress;
const drift=structuredClone(noMarker);drift.skills=drift.skills.map(s=>s.skillId==='exploration'?{...s,xp:s.xp+1}:s);
await read('update public.online_game_states set state=$2::jsonb where account_id=$1 returning revision',[A,JSON.stringify(drift)]);
await assert.rejects(repair(),/projection_capture_drift/);
await read('update public.online_game_states set state=$2::jsonb where account_id=$1 returning revision',[A,JSON.stringify(noMarker)]);
await assert.rejects(repo.migrateAccount({accountId:A,nowMs:0}),/projection_reconciliation_required/);
const priorRepair=(await read('select revision::text as revision from public.online_game_states where account_id=$1',[A]))[0];
assert.equal((await repair()).alreadyMigrated,true);
const repaired=(await read('select state,revision::text as revision from public.online_game_states where account_id=$1',[A]))[0];
assert.deepEqual(repaired.state,afterMigration.state);assert.equal(Number(repaired.revision),Number(priorRepair.revision)+1);
assert.deepEqual(await read('select * from public.account_exploration_v1 where account_id=$1',[A]),captureBefore);
assert.deepEqual(await read('select * from public.character_scouting_access_v1 where account_id=$1',[A]),accessBefore);
await repair();assert.equal((await read('select revision::text as revision from public.online_game_states where account_id=$1',[A]))[0].revision,repaired.revision);
// A later legacy character can appear after the account capture. The scoped
// drain operator must credit its XP once and preserve its access evidence.
const B='00000000-0000-4000-8000-000000000103',D='00000000-0000-4000-8000-000000000104',E='00000000-0000-4000-8000-000000000105';
const later=structuredClone(state);later.account.longTermAccountScopeId=B;later.character.id=D;
await db.transaction(async sql=>{
 await sql.query('insert into auth.users(id) values($1) returning id',[B]);
 await sql.query('insert into public.characters(id,account_id,gold) values($1,$2,1000) returning id',[D,B]);
 await sql.query('insert into public.character_wallets(character_id,gold) values($1,1000) returning character_id',[D]);
 await sql.query('insert into public.online_game_states(account_id,character_id,state) values($1,$2,$3::jsonb) returning account_id',[B,D,JSON.stringify(later)]);
});
const firstLater=await db.transaction(sql=>migrateCanonicalScoutingReview(sql,B,'disposable-review'));
const newCharacter={...later.character,id:E,level:1,xp:0,gold:0,activityQueue:[]};
const withNew={...later,account:{...later.account,explorationProgress:{version:1,accountId:B,xp:firstLater.xp,retainedSlots:firstLater.retainedSlots}},otherCharacters:[{character:newCharacter,skills:later.skills.map(s=>s.skillId==='exploration'?{...s,level:1,xp:13}:s),inventory:later.inventory,overflow:later.overflow,activity:null,quests:[],currentRegionId:'GREENFIELDS',exploredRouteIds:[],unlockedMonsterIds:[],defeatedBossIds:[]}]};
await read("insert into public.characters(id,account_id,gold,created_at) select $1::uuid,$2::uuid,0,migrated_at-interval '1 day' from public.account_exploration_v1 where account_id=$2 returning id",[E,B]);
await read('update public.online_game_states set state=$2::jsonb where account_id=$1 returning revision',[B,JSON.stringify(withNew)]);
await assert.rejects(db.transaction(sql=>migrateCanonicalScoutingReview(sql,B)),/historical_character_reconciliation_required/);
const beforeLater=await read('select revision::text as revision from public.online_game_states where account_id=$1',[B]);
const reconciled=await db.transaction(sql=>migrateCanonicalScoutingReview(sql,B,'disposable-review'));
assert.equal(reconciled.xp,firstLater.xp+13);
assert.equal(reconciled.characters,2);
const [capturedLater]=await read('select xp::text,source_character_ids from public.account_exploration_v1 where account_id=$1',[B]);
assert.equal(Number(capturedLater.xp),firstLater.xp+13);
assert.deepEqual(capturedLater.source_character_ids.sort(),[D,E].sort());
assert.equal((await read('select character_id from public.character_scouting_access_v1 where account_id=$1',[B])).length,2);
const [savedLater]=await read('select state,revision::text as revision from public.online_game_states where account_id=$1',[B]);
assert.equal(savedLater.state.account.explorationProgress.xp,firstLater.xp+13);
assert.equal(Number(savedLater.revision),Number(beforeLater[0].revision)+1);
assert.equal((await db.transaction(sql=>migrateCanonicalScoutingReview(sql,B,'disposable-review'))).xp,firstLater.xp+13);
assert.equal((await read('select revision::text as revision from public.online_game_states where account_id=$1',[B]))[0].revision,savedLater.revision);
const moreLegacy=structuredClone(savedLater.state);
moreLegacy.skills=moreLegacy.skills.map(s=>s.skillId==='exploration'?{...s,xp:s.xp+161}:s);
await read('update public.online_game_states set state=$2::jsonb where account_id=$1 returning revision',[B,JSON.stringify(moreLegacy)]);
// Normal snapshots and migrations must not re-credit the projected legacy
// character rows or reject an otherwise fully migrated account.
const beforeDriftRead=await read('select state,revision::text as revision from public.online_game_states where account_id=$1',[B]);
const normalMigration=await db.transaction(sql=>migrateCanonicalScoutingReview(sql,B));
assert.equal(normalMigration.alreadyMigrated,true);
assert.equal(normalMigration.xp,firstLater.xp+13);
assert.equal((await repo.snapshot(B,D)).account.xp,normalMigration.xp);
assert.deepEqual(await read('select state,revision::text as revision from public.online_game_states where account_id=$1',[B]),beforeDriftRead);
assert.equal(Number((await read('select xp::text from public.account_exploration_v1 where account_id=$1',[B]))[0].xp),normalMigration.xp);
// The deliberately scoped operator repair path remains distinct.
const replayed=await db.transaction(sql=>migrateCanonicalScoutingReview(sql,B,'disposable-review'));
assert.equal(replayed.xp,firstLater.xp+174,'later legacy XP is credited once');
assert.equal((await db.transaction(sql=>migrateCanonicalScoutingReview(sql,B,'disposable-review'))).xp,replayed.xp,'replay cannot double credit');
assert.equal(Number((await read('select xp::text from public.account_exploration_v1 where account_id=$1',[B]))[0].xp),replayed.xp);
// A genuinely new character can gain tutorial XP or levels before the first
// Scouting visit. It must receive starter access, not another XP migration.
const F='00000000-0000-4000-8000-000000000106';
const [beforeNewAccount]=await read('select * from public.account_exploration_v1 where account_id=$1',[B]);
const [beforeNewSave]=await read('select state from public.online_game_states where account_id=$1',[B]);
const postCutover=structuredClone(beforeNewSave.state);
postCutover.otherCharacters.push({...structuredClone(withNew.otherCharacters[0]),character:{...newCharacter,id:F,level:3},skills:later.skills.map(s=>s.skillId==='exploration'?{...s,level:2,xp:527}:s)});
await read("insert into public.characters(id,account_id,gold,created_at) select $1::uuid,$2::uuid,0,migrated_at+interval '1 second' from public.account_exploration_v1 where account_id=$2 returning id",[F,B]);
await read('update public.online_game_states set state=$2::jsonb where account_id=$1 returning revision',[B,JSON.stringify(postCutover)]);
const [beforeNewRevision]=await read('select revision::text as revision from public.online_game_states where account_id=$1',[B]);
const recoveredNew=await db.transaction(sql=>migrateCanonicalScoutingReview(sql,B));
assert.equal(recoveredNew.xp,replayed.xp);
assert.equal(recoveredNew.characters,3);
assert.deepEqual(await read('select * from public.account_exploration_v1 where account_id=$1',[B]),[beforeNewAccount]);
assert.deepEqual(await read('select retained_region_ids,completed_route_ids from public.character_scouting_access_v1 where account_id=$1 and character_id=$2',[B,F]),[{retained_region_ids:['GREENFIELDS'],completed_route_ids:[]}]);
const [afterNewRevision]=await read('select state,revision::text as revision from public.online_game_states where account_id=$1',[B]);
assert.equal(Number(afterNewRevision.revision),Number(beforeNewRevision.revision)+1);
assert.deepEqual(afterNewRevision.state,postCutover);
assert.equal((await repo.snapshot(B,D)).account.xp,replayed.xp);
assert.equal((await db.transaction(sql=>migrateCanonicalScoutingReview(sql,B))).xp,replayed.xp);
assert.deepEqual(await read('select state,revision::text as revision from public.online_game_states where account_id=$1',[B]),[afterNewRevision]);

const camp={accountId:A,characterId:C,requestId:'camp_real_001',nowMs:0,command:{kind:'camp',missionId:'MISSION_SCOUT_2H',companionIds:['UNIT_001'],earnExplorationXp:true,food:[{itemId:'TRAVEL_RATION',quantity:34}]}};
const saved=async()=>{const [r]=await read('select state,revision::text as revision from public.online_game_states where account_id=$1',[A]);const [w]=await read('select gold::text as gold from public.character_wallets where character_id=$1',[C]);return {...r,wallet:Number(w.gold)}};
const trailProgress=s=>s.state.character.personalSeasonal?.progress??{};
const trailUnchanged=(b,a)=>assert.deepEqual(trailProgress(a),trailProgress(b),'no unclaimed/replayed report credit');
const trailAdded=(b,a,n)=>{
 for(const period of ['daily','weekly','monthly']){
  const old=trailProgress(b)[period],next=trailProgress(a)[period];
  const count=old?.key===next?.key?old?.counts.exploration??0:0;
  assert.equal(next?.counts.exploration,count+n,period+' claimed mission progress');
  assert.equal(a.state.account.seasonalContractProgress[period].counts.exploration,count+n,period+' active character mirror');
 }
};
const migratedState=structuredClone(afterMigration.state);
// Intentional food consumption must work even when protected from inventory disposal.
const protectedState={...migratedState,settings:{...migratedState.settings,lockedItemIds:['TRAVEL_RATION'],favoriteItemIds:['TRAVEL_RATION']},inventory:{...migratedState.inventory,stacks:migratedState.inventory.stacks.map(x=>({...x,locked:true}))},bank:{...migratedState.bank,stacks:migratedState.bank.stacks.map(x=>({...x,locked:true}))}};
await read('update public.online_game_states set state=$2::jsonb where account_id=$1 returning revision',[A,JSON.stringify(protectedState)]);
const protectedBefore=await saved();
await assert.rejects(repo.dispatch({...camp,command:{...camp.command,food:[{itemId:'TRAVEL_RATION',quantity:101}]}}),/missing_material/);
assert.deepEqual(await saved(),protectedBefore);
await read('update public.online_game_states set state=$2::jsonb where account_id=$1 returning revision',[A,JSON.stringify({...protectedState,character:{...protectedState.character,gold:999}})]);
await assert.rejects(repo.dispatch(camp),/wallet_reconciliation_required/);
await read('update public.online_game_states set state=$2::jsonb where account_id=$1 returning revision',[A,JSON.stringify(protectedState)]);
const initial=await saved();
// Exercise the canonical save bridge with trusted synthetic regional counter
// transitions, independently of the actual Asterfall camp tested below.
const recruitmentGame=structuredClone(initial.state);
recruitmentGame.account.companionUnlockProgress={'COMPANION_MISSIONS:REG_SUNSCAR':3,'COMPANION_S_GRADE:REG_SUNSCAR':1};
const recruitmentAccount={version:'account-exploration-v1',accountId:A,xp:accountExplorationTotalXpAtLevel(20),level:20,creditedDiscoveryIds:[],retainedSlots:1,sourceCharacterIds:[C]};
const recruitmentBefore=loadScoutingGameReview(recruitmentGame,recruitmentAccount,{[C]:{accountId:A,characterId:C,explorationLevel:20,explorationXp:recruitmentAccount.xp,discoveredRouteIds:[],visitedZoneIds:[]}}, {[C]:[]},emptyScoutingHistory(),initial.wallet);
assert.ok(!applyScoutingGameReview(recruitmentGame,recruitmentBefore,recruitmentBefore,Date.now()).account.unlockedCombatCompanionIds.includes('UNIT_014'));
const recruitmentAfter=structuredClone(recruitmentBefore);
recruitmentAfter.ledger.companionUnlockProgress={'COMPANION_MISSIONS:REG_SUNSCAR':4,'COMPANION_S_GRADE:REG_SUNSCAR':2};
const recruited=applyScoutingGameReview(recruitmentGame,recruitmentBefore,recruitmentAfter,Date.now());
assert.ok(recruited.account.unlockedCombatCompanionIds.includes('UNIT_014'),'fourth regional scouting claim must immediately recruit Oasis Djinnling');
assert.ok(recruited.account.unlockedCombatCompanionIds.includes('UNIT_015'),'second regional S grade must immediately recruit Solar Scarab');
assert.ok(!recruited.account.unlockedCombatCompanionIds.includes('UNIT_016'),'Prestige reward still requires its own challenge');
assert.equal(recruited.account.unlockedCombatCompanionIds.filter(id=>id==='UNIT_014').length,1);
assert.ok(!recruitmentGame.account.unlockedCombatCompanionIds.includes('UNIT_014'),'the pre-claim save must remain unchanged');
failSave=true;
try{await assert.rejects(repo.dispatch(camp),/injected_save_failure/);}finally{failSave=false;}
assert.deepEqual(await saved(),initial);
assert.equal((await read('select assignment_id from public.scouting_assignments_v1 where account_id=$1',[A])).length,0);
assert.equal((await read('select account_id from scouting_qa.full_history_v1 where account_id=$1',[A])).length,0);
const started=await Promise.all([repo.dispatch(camp),repo.dispatch(camp)]);
assert.equal(started.filter(r=>!r.idempotentReplay).length,1);
assert.deepEqual(started[0].assignment,started[1].assignment);
const debited=await saved();
trailUnchanged(initial,debited);
assert.equal(debited.wallet,700);
assert.equal(debited.state.character.gold,700);
assert.equal(debited.state.inventory.stacks.filter(x=>x.itemId==='TRAVEL_RATION').reduce((n,x)=>n+x.quantity,0),0);
assert.equal(debited.state.bank.stacks.find(x=>x.itemId==='TRAVEL_RATION').quantity,66);
assert.equal(debited.state.bank.stacks.find(x=>x.itemId==='TRAVEL_RATION').locked,true);
assert.deepEqual(debited.state.settings.lockedItemIds,initial.state.settings.lockedItemIds);
assert.deepEqual(debited.state.settings.favoriteItemIds,initial.state.settings.favoriteItemIds);
assert.equal(Number(debited.revision),Number(initial.revision)+1);
await assert.rejects(read("update public.online_game_states set state=jsonb_set(state,'{character,equippedCombatCompanionId}','\"UNIT_001\"') where account_id=$1 returning revision",[A]),/SCOUTING_COMPANION_RESERVED/);
await assert.rejects(repo.claim({accountId:A,characterId:C,assignmentId:camp.requestId,requestId:'claim_real_001',nowMs:0}),/not_ready/);
// Advance ONLY this disposable fixture's persisted receipt timestamps,
// preserving its frozen duration/reward; do not inject client time.
await db.transaction(async sql=>{
 const [{payload}]=(await sql.query('select payload from scouting_qa.full_history_v1 where account_id=$1 for update',[A])).rows;
 const r=payload.ledger.camps[0],duration=r.endsAt-r.startedAt;r.endsAt=Date.now()-1000;r.startedAt=r.endsAt-duration;
 await sql.query('update scouting_qa.full_history_v1 set payload=$2::jsonb where account_id=$1 returning account_id',[A,JSON.stringify(payload)]);
 await sql.query('update public.scouting_assignments_v1 set started_at=$3,ends_at=$4 where account_id=$1 and assignment_id=$2 returning assignment_id',[A,camp.requestId,new Date(r.startedAt).toISOString(),new Date(r.endsAt).toISOString()]);
});
assert.equal((await repo.snapshot(A,C)).assignments[0].status,'completed');
assert.equal((await repo.snapshot(A,C)).assignments[0].companionMasteryXpAwarded,undefined,'unclaimed outcomes remain private');
const claim={accountId:A,characterId:C,assignmentId:camp.requestId,requestId:'claim_real_001',nowMs:0};
const paid=await Promise.all([repo.claim(claim),repo.claim(claim)]);
assert.equal(paid.filter(r=>!r.idempotentReplay).length,1);
assert.deepEqual(paid[0].reward,paid[1].reward);
const after=await saved(),reward=paid[0].reward.companionReward;
trailAdded(debited,after,1);
const masteryAward=paid[0].reward.companionMasteryXpAwarded;
assert.ok(masteryAward>0);
assert.equal(masteryAward,(after.state.account.companionMasteryXp??0)-(debited.state.account.companionMasteryXp??0));
assert.equal((await repo.snapshot(A,C)).assignments.find(a=>a.assignmentId===camp.requestId).companionMasteryXpAwarded,masteryAward,'persisted report matches actual credited mastery XP');
assert.equal(after.wallet,700+reward.gold);
assert.equal(after.state.character.gold,after.wallet);
assert.equal(after.state.account.companionUnlockProgress?.['COMPANION_MISSIONS:REG_001'],(debited.state.account.companionUnlockProgress?.['COMPANION_MISSIONS:REG_001']??0)+1,'a real camp claim increments regional recruitment progress exactly once');
assert.equal(Number(after.revision),Number(debited.revision)+1);
assert.equal((await read('select assignment_id from public.scouting_claims_v1 where account_id=$1',[A])).length,1);
assert.equal((await repo.resolve({accountId:A,characterId:C,command:{operation:'claim',requestId:claim.requestId,assignmentId:camp.requestId}})).outcome,'committed');
const route={accountId:A,characterId:C,requestId:'survey_real_001',nowMs:0,command:{kind:'survey',routeId:'scout2:SCOUT_GREENFIELDS',companionIds:['UNIT_001'],trainingMinutes:5}};
const beforeCancellation=await saved();
assert.equal((await repo.resolve({accountId:A,characterId:C,command:{operation:'dispatch',requestId:route.requestId,command:route.command}})).outcome,'cancelled');
await assert.rejects(repo.dispatch(route),/scouting_request_cancelled/);
trailUnchanged(beforeCancellation,await saved());

const beforeAchievement=await saved();
const achievement=(id,request)=>read('select public.scouting_achievement_claim_review_v1($1,$2,$3) as result',[A,id,request]).then(rows=>rows[0].result);
await assert.rejects(achievement('exploration2_known_realm','ach_incomplete_001'),/ACHIEVEMENT_INCOMPLETE/);
assert.deepEqual(await saved(),beforeAchievement);
const ach=await Promise.all([achievement('exploration2_first_report','ach_first_001'),achievement('exploration2_first_report','ach_first_001')]);
assert.equal(ach.filter(r=>!r.idempotentReplay).length,1);
assert.deepEqual(ach[0].payout,{gold:100});
assert.equal((await saved()).wallet,beforeAchievement.wallet+100);
await assert.rejects(achievement('exploration2_first_report','ach_new_nonce_001'),/ACHIEVEMENT_ALREADY_CLAIMED/);
await assert.rejects(achievement('exploration2_known_realm','ach_first_001'),/ACHIEVEMENT_NONCE_CONFLICT/);
const special={accountId:A,characterId:C,requestId:'special_real_001',nowMs:0,command:{kind:'camp',missionId:'SCOUT_SPECIAL_GREENFIELDS',companionIds:['UNIT_001'],earnExplorationXp:false,food:[{itemId:'TRAVEL_RATION',quantity:34}]}};
const beforeSpecial=await saved(),beforeSpecialXp=(await repo.snapshot(A,C)).account.xp;
await assert.rejects(repo.dispatch({...special,command:{...special.command,earnExplorationXp:true}}),/special_mission_rewards_only/);
const specialStart=await repo.dispatch(special);
assert.equal(specialStart.assignment.explorationXp,0);
assert.equal(specialStart.assignment.bonusExplorationXp,900);
assert.equal(specialStart.snapshot.landmarks.length,0);
assert.equal((await saved()).wallet,beforeSpecial.wallet-100);
assert.equal((await repo.dispatch(special)).idempotentReplay,true);
await db.transaction(async sql=>{
 const [{payload}]=(await sql.query('select payload from scouting_qa.full_history_v1 where account_id=$1 for update',[A])).rows;
 const r=payload.ledger.specialMissions[0],duration=r.endsAt-r.startedAt;r.endsAt=Date.now()-1000;r.startedAt=r.endsAt-duration;
 await sql.query('update scouting_qa.full_history_v1 set payload=$2::jsonb where account_id=$1 returning account_id',[A,JSON.stringify(payload)]);
 await sql.query('update public.scouting_assignments_v1 set started_at=$3,ends_at=$4 where account_id=$1 and assignment_id=$2 returning assignment_id',[A,special.requestId,new Date(r.startedAt).toISOString(),new Date(r.endsAt).toISOString()]);
});
const specialClaim=await repo.claim({accountId:A,characterId:C,assignmentId:special.requestId,requestId:'special_claim_001',nowMs:0});
assert.equal(specialClaim.explorationXpAwarded,900);
assert.deepEqual(specialClaim.reward.materials,[{itemId:'GREENWOOD_LOG',quantity:24},{itemId:'COPPER_ORE',quantity:18}]);
assert.equal(specialClaim.snapshot.account.xp,beforeSpecialXp+900);
assert.equal(specialClaim.snapshot.landmarks[0].id,'SCOUT_LANDMARK_WAYSTONE');
assert.equal((await saved()).wallet,beforeSpecial.wallet-100);
const specialAfter=await saved();
trailAdded(beforeSpecial,specialAfter,1);
assert.equal((await repo.claim({accountId:A,characterId:C,assignmentId:special.requestId,requestId:'special_claim_002',nowMs:0})).idempotentReplay,true);
assert.equal((await saved()).wallet,specialAfter.wallet);
trailUnchanged(specialAfter,await saved());
assert.equal((await repo.snapshot(A,C)).account.xp,beforeSpecialXp+900);
await assert.rejects(repo.dispatch({...special,requestId:'special_real_002'}),/special_mission_already_reserved/);

// A real settled mapping must reach the same canonical save read by the
// existing travel/quest policies, without altering unrelated resources.
const mapped={accountId:A,characterId:C,requestId:'map_real_001',nowMs:0,command:{kind:'route',routeId:'scout2:SCOUT_SILVERBROOK',companionIds:[]}};
const beforeMapping=await saved(),xpBeforeMapping=(await repo.snapshot(A,C)).account.xp;
const mapStart=await repo.dispatch(mapped);
assert.ok(!(await saved()).state.exploredRouteIds.includes('SCOUT_SILVERBROOK'));
await db.transaction(async sql=>{
 const [{payload}]=(await sql.query('select payload from scouting_qa.full_history_v1 where account_id=$1 for update',[A])).rows;
 const r=payload.ledger.training.find(x=>x.requestId===mapped.requestId),duration=r.endsAt-r.startedAt;r.endsAt=Date.now()-1000;r.startedAt=r.endsAt-duration;
 await sql.query('update scouting_qa.full_history_v1 set payload=$2::jsonb where account_id=$1 returning account_id',[A,JSON.stringify(payload)]);
 await sql.query('update public.scouting_assignments_v1 set started_at=$3,ends_at=$4 where account_id=$1 and assignment_id=$2 returning assignment_id',[A,mapped.requestId,new Date(r.startedAt).toISOString(),new Date(r.endsAt).toISOString()]);
});
const mapClaim={accountId:A,characterId:C,assignmentId:mapStart.assignment.assignmentId,requestId:'map_claim_001',nowMs:0};
const mappedResult=await repo.claim(mapClaim);
assert.equal(mappedResult.explorationXpAwarded,42);
assert.equal(mappedResult.snapshot.account.xp,xpBeforeMapping+42);
assert.equal((await saved()).state.account.explorationProgress.xp,xpBeforeMapping+42);
const afterMap=await saved();
trailAdded(beforeMapping,afterMap,1);
assert.ok(afterMap.state.exploredRouteIds.includes('SCOUT_SILVERBROOK'));
assert.equal(afterMap.wallet,beforeMapping.wallet);
assert.equal((await repo.claim(mapClaim)).idempotentReplay,true);
assert.deepEqual(await saved(),afterMap);
// A settled survey is also one mission, even if its elite discovery roll is negative.
const survey={...route,requestId:'survey_settled_001'};
const preSurvey=await saved();
await repo.dispatch(survey);
trailUnchanged(preSurvey,await saved());
await assert.rejects(repo.claim({accountId:A,characterId:C,assignmentId:survey.requestId,requestId:'survey_claim_001',nowMs:0}),/not_ready/);
trailUnchanged(preSurvey,await saved());
await db.transaction(async sql=>{
 const [{payload}]=(await sql.query('select payload from scouting_qa.full_history_v1 where account_id=$1 for update',[A])).rows;
 const r=payload.ledger.training.find(x=>x.requestId===survey.requestId),duration=r.endsAt-r.startedAt;r.endsAt=Date.now()-1000;r.startedAt=r.endsAt-duration;
 payload.surveys[survey.requestId].endsAtMs=r.endsAt;
 await sql.query('update scouting_qa.full_history_v1 set payload=$2::jsonb where account_id=$1 returning account_id',[A,JSON.stringify(payload)]);
 await sql.query('update public.scouting_assignments_v1 set started_at=$3,ends_at=$4 where account_id=$1 and assignment_id=$2 returning assignment_id',[A,survey.requestId,new Date(r.startedAt).toISOString(),new Date(r.endsAt).toISOString()]);
});
const surveyClaim={accountId:A,characterId:C,assignmentId:survey.requestId,requestId:'survey_claim_001',nowMs:0};
assert.equal((await repo.claim(surveyClaim)).idempotentReplay,false);
const afterSurvey=await saved();
trailAdded(preSurvey,afterSurvey,1);
assert.equal((await repo.claim({...surveyClaim,requestId:'survey_claim_002'})).idempotentReplay,true);
trailUnchanged(afterSurvey,await saved());
const authenticate=async token=>token==='Bearer qa-fixture'?{accountId:A}:null;
const closedRuntime=createScoutingRuntimeReview({db,authenticate});
const runtime=createScoutingRuntimeReview({db,authenticate,enabled:true,cutover:()=>({phase:'scouting',releaseGatesPassed:true})});
const request=(path,body,token='qa-fixture')=>new Request('https://review.invalid/scouting'+path+'?characterId='+C,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
assert.equal((await closedRuntime(request(''))).status,404);
assert.equal((await runtime(request('',undefined,'foreign'))).status,401);
const httpSnapshot=await runtime(request(''));
assert.equal(httpSnapshot.status,200);assert.equal((await httpSnapshot.json()).account.accountId,A);
const resolved=await runtime(request('/resolve',{operation:'dispatch',requestId:special.requestId,command:special.command}));
assert.equal(resolved.status,200);assert.equal((await resolved.json()).outcome,'committed');
console.log('PASS real disposable PostgreSQL candidate: full camp, canonical wallet and provisions, cross-connection replay, rollback, custody, cancellation, achievements and special mission');

// Rotating expeditions explicitly enabled ONLY in this disposable database
// coordinator. Production runtime remains default-off.
const {ScoutingSettlementTransactionReview}=require('../apps/mobile/.core-build/backend/online/scouting-settlement-transaction-review.js');
const {createScoutingSqlStoreReview}=require('../apps/mobile/.core-build/backend/online/scouting-sql-store-review.js');
const {rollExpeditionRareDiscovery}=require('../apps/mobile/.core-build/backend/src/server/exploration/rotating-expedition-board-review.js');
const {EXPEDITION_RARE_FIND}=require('../apps/mobile/.core-build/backend/online/rotating-expedition-transaction-review.js');
const {rotatingExpeditionStaminaCost}=require('../apps/mobile/.core-build/apps/mobile/src/core/companion-provisions.js');
let rotatingSeed='disposable-board-fixture-0000000000001';
const rotating=()=>new ScoutingSettlementTransactionReview(createScoutingSqlStoreReview(db),true,()=>rotatingSeed,true,true);
const readHistory=async()=>(await read('select payload from scouting_qa.full_history_v1 where account_id=$1',[A]))[0].payload;
const initialBoardSave=await saved();
// Concurrent first reads must serialize one persisted rotation.
// The first board read must work even when gameplay save writes are unavailable.
let boardReads;
failSave=true;
try{boardReads=await Promise.all([rotating().snapshot(A,C),rotating().snapshot(A,C)]);}
finally{failSave=false;}
const board=boardReads[0].expeditionBoard;
assert.ok(board&&board.offers.length>=2&&board.offers.length<=6);
assert.deepEqual(boardReads[1].expeditionBoard,board);
assert.deepEqual(await saved(),initialBoardSave,'board refresh must not rewrite the gameplay save');
assert.deepEqual((await rotating().snapshot(A,C)).expeditionBoard,board);
assert.deepEqual(await saved(),initialBoardSave,'board refresh must not rewrite the gameplay save');
assert.equal((await repo.snapshot(A,C)).expeditionBoard,undefined);
const offer=board.offers.filter(o=>o.routeAvailableForCharacter).sort((a,b)=>a.template.minutes-b.template.minutes)[0];
assert.ok(offer);
const rotatingId='rotating_sql_001';
const privateOffer=(await readHistory()).ledger.expeditionBoard.offers.find(o=>o.offerId===offer.offerId);
for(let i=0;i<100000;i++){
 const seed='disposable-rare-fixture-000000000000:'+i;
 if(rollExpeditionRareDiscovery({accountId:A,assignmentId:rotatingId,offer:privateOffer,secret:seed})){rotatingSeed=seed;break;}
}
assert.ok(rollExpeditionRareDiscovery({accountId:A,assignmentId:rotatingId,offer:privateOffer,secret:rotatingSeed}));
const foodCount=Math.ceil(rotatingExpeditionStaminaCost(offer.template.minutes/60)*10/15);
const rotatingRequest={kind:'camp',requestId:rotatingId,offerId:offer.offerId,missionId:offer.template.id,companionIds:['UNIT_001'],earnExplorationXp:true,food:[{itemId:'TRAVEL_RATION',quantity:foodCount}]};
// Top up only the isolated fixture's provisions, not any live account.
const fixtureSave=(await saved()).state;
fixtureSave.bank.stacks=fixtureSave.bank.stacks.filter(x=>x.itemId!=='TRAVEL_RATION').concat({itemId:'TRAVEL_RATION',quantity:100});
await read('update public.online_game_states set state=$2::jsonb where account_id=$1 returning revision',[A,JSON.stringify(fixtureSave)]);
const preRotating=await saved(),preHistory=await readHistory();
await assert.rejects(rotating().dispatch(A,C,{...rotatingRequest,food:[]}),/missing_stamina/);
failSave=true;
try{await assert.rejects(rotating().dispatch(A,C,rotatingRequest),/injected_save_failure/);}finally{failSave=false;}
assert.deepEqual(await saved(),preRotating);
assert.deepEqual(await readHistory(),preHistory,'offer consumption must roll back with failed save');
assert.equal((await read('select assignment_id from public.scouting_assignments_v1 where account_id=$1 and assignment_id=$2',[A,rotatingId])).length,0);
const startedRotating=await Promise.all([rotating().dispatch(A,C,rotatingRequest),rotating().dispatch(A,C,rotatingRequest)]);
assert.equal(startedRotating.filter(x=>!x.idempotentReplay).length,1);
assert.ok(startedRotating.every(x=>x.assignment.offerId===offer.offerId));
const postRotating=await saved();
trailUnchanged(preRotating,postRotating);
assert.equal(postRotating.wallet,preRotating.wallet-offer.template.goldCost);
assert.equal(Number(postRotating.revision),Number(preRotating.revision)+1);
assert.equal(postRotating.state.bank.stacks.find(x=>x.itemId==='TRAVEL_RATION').quantity,100-foodCount);
const persisted=await readHistory();
assert.equal(persisted.ledger.expeditionBoard.offers.find(o=>o.offerId===offer.offerId).startedAssignmentId,rotatingId);
assert.deepEqual(persisted.ledger.camps.find(r=>r.requestId===rotatingId).privateRareDiscovery,{itemId:EXPEDITION_RARE_FIND[offer.template.region],quantity:1});
assert.ok(!JSON.stringify(startedRotating).includes('privateRareDiscovery'));
await assert.rejects(rotating().dispatch(A,C,{...rotatingRequest,requestId:'rotating_sql_002'}),/expedition_offer_unavailable/);
await assert.rejects(rotating().claim(A,C,{requestId:'rotating_claim_001',assignmentId:rotatingId}),/not_ready/);
await db.transaction(async sql=>{
 const [{payload}]=(await sql.query('select payload from scouting_qa.full_history_v1 where account_id=$1 for update',[A])).rows;
 const r=payload.ledger.camps.find(x=>x.requestId===rotatingId),duration=r.endsAt-r.startedAt;r.endsAt=Date.now()-1000;r.startedAt=r.endsAt-duration;
 await sql.query('update scouting_qa.full_history_v1 set payload=$2::jsonb where account_id=$1 returning account_id',[A,JSON.stringify(payload)]);
 await sql.query('update public.scouting_assignments_v1 set started_at=$3,ends_at=$4 where account_id=$1 and assignment_id=$2 returning assignment_id',[A,rotatingId,new Date(r.startedAt).toISOString(),new Date(r.endsAt).toISOString()]);
});
const rotatingClaim={requestId:'rotating_claim_001',assignmentId:rotatingId};
// Disabling new offers must still allow settlement and request recovery.
const paused=new ScoutingSettlementTransactionReview(createScoutingSqlStoreReview(db),true,undefined,true,false);
const paidRotating=await Promise.all([rotating().claim(A,C,rotatingClaim),paused.claim(A,C,rotatingClaim)]);
assert.equal(paidRotating.filter(x=>!x.idempotentReplay).length,1);
assert.deepEqual(paidRotating[0].reward,paidRotating[1].reward);
assert.deepEqual(paidRotating[0].reward.rareDiscovery,{itemId:EXPEDITION_RARE_FIND[offer.template.region],quantity:1});
assert.equal((await saved()).wallet,postRotating.wallet+paidRotating[0].reward.companionReward.gold);
trailAdded(postRotating,await saved(),1);
assert.equal((await read('select assignment_id from public.scouting_claims_v1 where account_id=$1 and assignment_id=$2',[A,rotatingId])).length,1);
assert.equal((await readHistory()).ledger.camps.find(r=>r.requestId===rotatingId).status,'claimed');
console.log('PASS real disposable PostgreSQL rotating board: concurrent snapshot, durable consumption, exact debit, rollback, private rare settlement and paused claim replay');

// 2.0.7 rollout: a camp that is still running is paid at once, one time, by the first request after the update.
const rollout=()=>new ScoutingSettlementTransactionReview(createScoutingSqlStoreReview(db),true,()=>rotatingSeed,true,false,{rolloutSettlement:true});
// This fixture settled everything above by hand, so an untouched read must not write anything.
const quiet=await saved(),quietHistory=await readHistory();
await rollout().snapshot(A,C);
assert.deepEqual(await saved(),quiet);assert.deepEqual(await readHistory(),quietHistory);
const running={...camp.command,requestId:'rollout_camp_001',earnExplorationXp:false};
const topUp=(await saved()).state;topUp.bank.stacks=topUp.bank.stacks.filter(x=>x.itemId!=='TRAVEL_RATION').concat({itemId:'TRAVEL_RATION',quantity:200});
await read('update public.online_game_states set state=$2::jsonb where account_id=$1 returning revision',[A,JSON.stringify(topUp)]);
await paused.dispatch(A,C,running);
const beforeRollout=await saved();
failSave=true;
try{assert.equal((await rollout().snapshot(A,C)).assignments.find(a=>a.assignmentId===running.requestId).status,'active','a payout that cannot be saved must not block the account');}finally{failSave=false;}
assert.deepEqual(await saved(),beforeRollout);
const devices=await Promise.all([rollout().snapshot(A,C),rollout().snapshot(A,C)]);
assert.equal(devices.filter(x=>x.gameplayRevisionChanged).length,1,'two devices pay one time');
assert.ok(devices.every(x=>x.assignments.find(a=>a.assignmentId===running.requestId).status==='claimed'));
const afterRollout=await saved();
trailAdded(beforeRollout,afterRollout,1);
assert.equal(Number(afterRollout.revision),Number(beforeRollout.revision)+1);
assert.equal(afterRollout.wallet,beforeRollout.wallet+devices[0].rolloutSettlement.gold);
assert.equal((await read('select assignment_id from public.scouting_claims_v1 where account_id=$1 and assignment_id=$2',[A,running.requestId])).length,1);
assert.equal((await rollout().claim(A,C,{requestId:'rollout_late_001',assignmentId:running.requestId})).idempotentReplay,true);
assert.equal((await saved()).wallet,afterRollout.wallet);
trailUnchanged(afterRollout,await saved());
await rollout().dispatch(A,C,{...running,requestId:'rollout_camp_002'});
assert.equal((await rollout().snapshot(A,C)).assignments.find(a=>a.assignmentId==='rollout_camp_002').status,'active','a trip started after the update runs its full time');
console.log('PASS real disposable PostgreSQL 2.0.7 rollout: one payout for two devices, save failure does not block, late claim replays, new trips run on');


// The active camp above must be settled before deleting its character. The
// existing custody trigger correctly refuses deletion while it is reserved.
await db.transaction(async sql=>{
 const [{payload}]=(await sql.query('select payload from scouting_qa.full_history_v1 where account_id=$1 for update',[A])).rows;
 const r=payload.ledger.camps.find(r=>r.requestId==='rollout_camp_002'),duration=r.endsAt-r.startedAt;r.endsAt=Date.now()-1000;r.startedAt=r.endsAt-duration;
 await sql.query('update scouting_qa.full_history_v1 set payload=$2::jsonb where account_id=$1 returning account_id',[A,JSON.stringify(payload)]);
 await sql.query('update public.scouting_assignments_v1 set started_at=$3,ends_at=$4 where account_id=$1 and assignment_id=$2 returning assignment_id',[A,r.requestId,new Date(r.startedAt).toISOString(),new Date(r.endsAt).toISOString()]);
});
const beforeLastCamp=await saved();
assert.equal((await rollout().claim(A,C,{requestId:'rollout_camp_002_claim',assignmentId:'rollout_camp_002'})).idempotentReplay,false);
trailAdded(beforeLastCamp,await saved(),1);
console.log('PASS Trail Survey canonical camp, special mission, route, survey, rotating and rollout reports count once, not dispatch, not-ready, cancellation or retry');
assert.equal((await read("select count(*)::int as n from public.scouting_assignments_v1 where account_id=$1 and status='active'",[A]))[0].n,0);
// A deleted character's access and receipts deliberately remain in the database
// after recreation; its discoveries must never be granted to the replacement.
const replacement='00000000-0000-4000-8000-000000000199';
const beforeRecreation=await saved(),historyBeforeRecreation=await readHistory();
const accountBeforeRecreation=await read('select * from public.account_exploration_v1 where account_id=$1',[A]);
const oldAccess=await read('select * from public.character_scouting_access_v1 where account_id=$1 and character_id=$2',[A,C]);
const oldClaims=await read('select * from public.scouting_claims_v1 where account_id=$1 order by request_id',[A]);
const fresh=createCharacter(newGame(Date.now()),'IRONWARDEN','Replacement');
fresh.character.id=replacement;fresh.character.gold=100;
fresh.account=beforeRecreation.state.account;fresh.otherCharacters=[];
await db.transaction(async sql=>{
 await sql.query('insert into public.characters(id,account_id,gold) values($1,$2,100) returning id',[replacement,A]);
 await sql.query('insert into public.character_wallets(character_id,gold) values($1,100) returning character_id',[replacement]);
 await sql.query('update public.online_game_states set character_id=$2,state=$3::jsonb where account_id=$1 returning revision',[A,replacement,JSON.stringify(fresh)]);
 await sql.query('delete from public.character_wallets where character_id=$1 returning character_id',[C]);
 await sql.query('delete from public.characters where id=$1 returning id',[C]);
});
await assert.rejects(repo.snapshot(A,replacement),/owner_mismatch|roster_reconciliation_required/,'missing active access still fails closed');
await read('insert into public.character_scouting_access_v1(account_id,character_id,migrated_at) values($1,$2,now()) returning character_id',[A,replacement]);
const recreatedBefore=await read('select state,revision::text as revision from public.online_game_states where account_id=$1',[A]);
const recreated=await repo.snapshot(A,replacement);
assert.equal(recreated.character.characterId,replacement);
assert.deepEqual(recreated.character.discoveredRouteIds,[]);
assert.deepEqual(recreated.character.retainedRegionIds,[]);
assert.equal(recreated.account.xp,accountBeforeRecreation[0].xp*1);
assert.ok(recreated.assignments.some(a=>a.assignmentId===mapped.requestId&&a.characterId===C&&a.status==='claimed'));
await assert.rejects(repo.claim({...mapClaim,characterId:replacement,requestId:'replacement_map_repeat_001'}),/owner_mismatch/);
assert.equal((await repo.resolve({accountId:A,characterId:replacement,command:{operation:'claim',originCharacterId:C,requestId:mapClaim.requestId,assignmentId:mapClaim.assignmentId}})).outcome,'committed');
assert.equal((await repo.resolve({accountId:A,characterId:replacement,command:{operation:'dispatch',originCharacterId:C,requestId:mapped.requestId,command:mapped.command}})).outcome,'committed');
await assert.rejects(repo.resolve({accountId:A,characterId:replacement,command:{operation:'claim',originCharacterId:C,requestId:'replacement_uncommitted_001',assignmentId:mapClaim.assignmentId}}),/owner_mismatch/);
await assert.rejects(repo.snapshot(A,C),/owner_or_clock_invalid/);
assert.deepEqual(await read('select state,revision::text as revision from public.online_game_states where account_id=$1',[A]),recreatedBefore);
assert.deepEqual(await readHistory(),historyBeforeRecreation);
assert.deepEqual(await read('select * from public.character_scouting_access_v1 where account_id=$1 and character_id=$2',[A,C]),oldAccess);
assert.deepEqual(await read('select * from public.scouting_claims_v1 where account_id=$1 order by request_id',[A]),oldClaims);
assert.deepEqual(await read('select * from public.account_exploration_v1 where account_id=$1',[A]),accountBeforeRecreation);
console.log('PASS deletion/recreation retains historic receipts and source identities, fails closed for missing live access, no wrong-character reward or save mutation');
