/** Existing V109/V110 reserve / freeze / fight / settle with compact-policy
 * equipment fixtures and frozen selected choices. Memory storage only. */
import assert from 'node:assert/strict';
import {enemyV2SnapshotDigest as digest} from '../src/server/combat/v2/enemy-engine-authority';
import {compileConstellationV2,CONSTELLATION_POLICY_VERSION_V2} from '../src/server/combat/v2/stat-tree-constellation-authority';
import {harnessCharactersV108} from '../src/server/combat/v2/__tests__/world-boss-fight-harness-v108';
import {qaWorldBossPolicyV110,qaWorldBossSourceV110} from '../src/server/combat/v2/__tests__/world-boss-roster-qa-v110';
import {createWorldBossLiveRosterSourceV110,snapshotWorldBossCharacterV110,compileWorldBossSnapshotV110,type WorldBossCharacterSnapshotV110,type WorldBossCharacterSourceV110,type WorldBossSnapshotStoreV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import {fightWorldBossRosterV109,playWorldBossAttemptV109,worldBossCombatPortsV109} from '../src/server/combat/v2/world-boss-fight-v109';
import {attackWorldBossV109,type WorldBossPortsV109} from '../src/server/combat/v2/world-boss-service-v109';
import {createWorldBossEventV108} from '../src/server/combat/v2/world-boss-season-v108';
import {WorldBossMemoryStoreV109} from '../src/server/combat/v2/__tests__/world-boss-memory-store-v109';
import type {LockedChoiceEncounterV2} from '../src/server/combat/v2/choice-loadout-sql-review';
const A='QA_WB_CHOICE_ACCOUNT',E='QA_WB_CHOICE_EVENT',START=1_800_000_000_000;
const policy=qaWorldBossPolicyV110('hollowroot');
const party=harnessCharactersV108('hollowroot',[{classId:'IRONWARDEN',spec:0,grade:0},{classId:'WAYFINDER',spec:0,grade:0},{classId:'STONECALLER',spec:0,grade:0}],A);
const sources=party.map(qaWorldBossSourceV110);
function chosen(s:WorldBossCharacterSourceV110,nodes:readonly string[]):WorldBossCharacterSourceV110{
 const body:Omit<LockedChoiceEncounterV2,'digest'>={reservationId:'choice-world-boss-fixture',accountId:A,characterId:s.characterId,gameRevision:String(s.sourceRevision),buildRevision:3,selected:{
  slot:0,revision:3,selected:s.selection,extras:null,source:{actorId:s.actorId!,accountId:A,characterId:s.characterId,classId:s.classId,level:s.level,revision:4,policyVersion:CONSTELLATION_POLICY_VERSION_V2,selectedNodeIds:nodes},
  effects:compileConstellationV2(s.classId,s.level,nodes),releaseActivation:false}};
 return {...s,choice:{...body,digest:digest(body)}};
}
let withNodes=true;
const sourceRows=()=>sources.map(s=>chosen(s,withNodes&&s.classId==='WAYFINDER'?['WAYFINDER:2:t1','WAYFINDER:2:t2']:[]));
const rows=new Map<string,WorldBossCharacterSnapshotV110[]>();
const snapshots:WorldBossSnapshotStoreV110={
 put:async({accountId,digest:h,snapshots:ss})=>{if(!rows.has(accountId+'|'+h))rows.set(accountId+'|'+h,JSON.parse(JSON.stringify(ss)));},
 get:async({accountId,digest:h})=>structuredClone(rows.get(accountId+'|'+h)??null)};
const roster=createWorldBossLiveRosterSourceV110({reader:{read:async({accountId,characterIds})=>{
 if(accountId!==A)throw Error('fixture_not_owned');return characterIds.map(id=>sourceRows().find(s=>s.characterId===id)!);
}},snapshots,policies:[policy],currentPolicyVersion:policy.version});
const ids=sources.map(s=>s.characterId);
async function main(){
 const frozen=await roster.freeze({accountId:A,eventId:E,characterIds:ids});
 const input={bossId:'hollowroot' as const,phase:'armored' as const,characters:frozen.characters,seed:'QA_CHOICE_WORLD_BOSS_SEED',accountId:A,eventId:E,attempt:1,rosterDigest:frozen.digest,camp:{fortifications:1 as const,fieldProvisions:1 as const,siegecraft:1 as const}};
 const first=playWorldBossAttemptV109(input);
 assert.equal(first.fight.review.releaseReady,false);assert.equal(first.fight.review.globalHpCredited,0);
 assert.ok(first.fight.review.guardReview?.trace.length);assert.ok(first.fight.review.protection);
 assert.equal(first.fight.review.binding.scope.rosterDigest,frozen.digest);
 assert.ok(first.result.matchedSubsetMaximum>=first.result.localBossHpLoss);assert.equal(first.replay.party.length,3);
 assert.deepEqual(playWorldBossAttemptV109(input).result,first.result);
 const attack=first.fight.review.combat.players.find(p=>p.definition.classId==='Wayfinder')!.definition.stats.attackPower;
 withNodes=false;
 const blank=await roster.freeze({accountId:A,eventId:E,characterIds:ids});assert.notEqual(blank.digest,frozen.digest);
 const noTree=playWorldBossAttemptV109({...input,characters:blank.characters,rosterDigest:blank.digest});
 assert.equal(attack,noTree.fight.review.combat.players.find(p=>p.definition.classId==='Wayfinder')!.definition.stats.attackPower+1);
 assert.deepEqual(playWorldBossAttemptV109({...input,characters:await roster.thaw({accountId:A,digest:frozen.digest})}).result,first.result);
 const unprepared=fightWorldBossRosterV109({...input,camp:{fortifications:0,fieldProvisions:0,siegecraft:0}});
 assert.ok(first.fight.review.combat.players[0].definition.stats.maxHp>unprepared.review.combat.players[0].definition.stats.maxHp);
 const bad=sourceRows()[0],invalid={...bad,choice:{...bad.choice!,accountId:'foreign'}};
 assert.throws(()=>compileWorldBossSnapshotV110(snapshotWorldBossCharacterV110(invalid,A,policy.version),policy),/choice_snapshot/);
 const stored=rows.get(A+'|'+frozen.digest)!,backup=structuredClone(stored);
 (stored[1].choice!.selected.source.selectedNodeIds as string[]).push('unearned');
 await assert.rejects(roster.thaw({accountId:A,digest:frozen.digest}),/roster_snapshot_changed/);rows.set(A+'|'+frozen.digest,backup);
 assert.throws(()=>fightWorldBossRosterV109({...input,characters:[frozen.characters[0],party[1]]}),/choice_scope/);
 const store=new WorldBossMemoryStoreV109(),event=createWorldBossEventV108({eventId:E,bossId:'hollowroot',startsAtMs:START,endsAtMs:START+72*3600000,worldMaxHp:400000});
 store.addEvent({event:event.event,world:event.world,campLevels:input.camp,shopClosesAtMs:START+14*86400000});
 const combat=worldBossCombatPortsV109(roster);let crashed=true,seeds=0,fights=0;
 const ports:WorldBossPortsV109={store,nowMs:()=>START+3600000,seed:()=>{seeds++;return 'QA_CHOICE_WORLD_BOSS_SEED';},freezeRoster:combat.freezeRoster,
  fight:async req=>{fights++;if(crashed){crashed=false;throw Error('fixture_worker_crash');}return combat.fight(req);},
  chestRoll:()=>0,openChest:()=>({resources:[],gear:null}),displayName:async()=> 'Choice fixture'};
 withNodes=true;
 const cmd={accountId:A,eventId:E,requestId:'choice-attack-one',characterIds:ids};
 await assert.rejects(attackWorldBossV109(ports,cmd),/fixture_worker_crash/);
 const pending=store.data.accounts[E+'|'+A].reservation!;
 assert.equal(pending.roster.digest,frozen.digest);assert.equal(store.data.events[E].world.remainingHp,400000);
 withNodes=false;
 const paid=await attackWorldBossV109(ports,cmd);
 assert.equal(paid.receipt.creditedDamage,Math.floor(first.result.matchedSubsetMaximum));assert.equal(seeds,1);
 assert.equal(store.data.events[E].world.remainingHp,400000-paid.receipt.worldHpDamage);
 const world=structuredClone(store.data),replay=await attackWorldBossV109(ports,cmd);
 assert.equal(replay.repeated,true);assert.deepEqual(replay.receipt,paid.receipt);assert.deepEqual(store.data,world);assert.equal(fights,2);
 console.log('PASS: V110 saved choices and exact-copy compiler, camp/guard and real protection, subset floor, frozen recovery and V109 single-settlement transaction');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
