/**
 * Hidden World Boss V110 evidence: saved characters as stored snapshots.
 * Real Combat 2.0 fights of the synthetic fixture; nothing here is live.
 */
import {strict as assert} from 'node:assert';
import {playWorldBossAttemptV109,type WorldBossCompiledCharacterV109} from '../world-boss-fight-v109';
import {bareWorldBossLoadoutV110,compileWorldBossSnapshotV110,createWorldBossLiveRosterSourceV110,defaultWorldBossSelectionV110,
 snapshotWorldBossCharacterV110,WORLD_BOSS_ROSTER_LIVE_V110,type WorldBossCharacterReaderV110,type WorldBossCharacterSnapshotV110,
 type WorldBossCharacterSourceV110,type WorldBossSnapshotStoreV110} from '../world-boss-roster-live-v110';
import {WORLD_BOSS_RUNTIME_V110_LIVE} from '../world-boss-runtime-v110';
import {WORLD_BOSS_STORE_PG_V110_LIVE} from '../world-boss-store-pg-v110';
import {harnessCharactersV108} from './world-boss-fight-harness-v108';
import {qaWorldBossLevelV110,qaWorldBossPolicyV110,qaWorldBossSourceV110} from './world-boss-roster-qa-v110';

assert.equal(WORLD_BOSS_ROSTER_LIVE_V110,false);
assert.equal(WORLD_BOSS_RUNTIME_V110_LIVE,false);
assert.equal(WORLD_BOSS_STORE_PG_V110_LIVE,false);

const ACC='QA_WB110_ACCOUNT',EVT='QA_WB110_EVENT';
const policy=qaWorldBossPolicyV110('hollowroot');
const party=(grade:0|1)=>harnessCharactersV108('hollowroot',[{classId:'IRONWARDEN',spec:0,grade},{classId:'WAYFINDER',spec:0,grade},
 {classId:'STONECALLER',spec:0,grade}],ACC);
const play=(characters:readonly WorldBossCompiledCharacterV109[],seed='QA_WB110_SEED')=>
 playWorldBossAttemptV109({bossId:'hollowroot',phase:'armored',characters,seed,accountId:ACC,eventId:EVT,attempt:1}).result;
const rejects=async(work:()=>Promise<unknown>,code:string)=>{
 let message='resolved';
 try{await work();}catch(error){message=(error as Error).message;}
 assert.equal(message,code);
};
function memoryStore(){
 const rows=new Map<string,string>();
 const store:WorldBossSnapshotStoreV110={
  put:async({accountId,digest,snapshots})=>{if(!rows.has(accountId+'|'+digest))rows.set(accountId+'|'+digest,JSON.stringify(snapshots));},
  get:async({accountId,digest})=>{const raw=rows.get(accountId+'|'+digest);return raw?JSON.parse(raw) as WorldBossCharacterSnapshotV110[]:null;},
 };
 return {rows,store};
}

async function main(){
 // 1. A character that went through snapshot -> JSON -> compile fights EXACTLY like the fixture the balance was tuned on.
 const direct=play(party(1));
 const viaJson=party(1).map(c=>compileWorldBossSnapshotV110(
  JSON.parse(JSON.stringify(snapshotWorldBossCharacterV110(qaWorldBossSourceV110(c),ACC,policy.version))),policy));
 assert.deepEqual(play(viaJson),direct);
 assert.ok(direct.localBossHpLoss>0);

 // 2. Freeze stores the roster; thaw fights the stored one even after the player changed gear.
 let grade:0|1=1;
 const ids=party(1).map(c=>c.runtime.characterId);
 const reader:WorldBossCharacterReaderV110={read:async({accountId,characterIds})=>{
  assert.equal(accountId,ACC);
  return party(grade).filter(c=>characterIds.includes(c.runtime.characterId)).map(qaWorldBossSourceV110);
 }};
 const mem=memoryStore();
 const source=createWorldBossLiveRosterSourceV110({reader,snapshots:mem.store,policies:[policy],currentPolicyVersion:policy.version});
 const epic=await source.freeze({accountId:ACC,eventId:EVT,characterIds:ids});
 assert.match(epic.digest,/^[a-f0-9]{64}$/);
 assert.deepEqual(play(epic.characters),direct);
 grade=0;
 assert.deepEqual(play(await source.thaw({accountId:ACC,digest:epic.digest})),direct,'the frozen gear is fought, not the current gear');
 const common=await source.freeze({accountId:ACC,eventId:EVT,characterIds:ids});
 assert.notEqual(common.digest,epic.digest);
 assert.ok(play(common.characters).localBossHpLoss<direct.localBossHpLoss,'weaker gear deals less');
 // The same roster at the same save is one snapshot, however often it is frozen.
 assert.equal((await source.freeze({accountId:ACC,eventId:EVT,characterIds:ids})).digest,common.digest);
 assert.equal(mem.rows.size,2);

 // 3. Fail closed.
 await rejects(()=>source.thaw({accountId:ACC,digest:'0'.repeat(64)}),'world_boss_v110_unknown_roster_snapshot');
 await rejects(()=>source.thaw({accountId:'QA_OTHER_ACCOUNT',digest:epic.digest}),'world_boss_v110_unknown_roster_snapshot');
 await rejects(()=>source.freeze({accountId:ACC,eventId:EVT,characterIds:[ids[0],'QA_NOT_MINE']}),'world_boss_v110_character_not_owned');
 await rejects(()=>source.freeze({accountId:ACC,eventId:EVT,characterIds:[ids[0],ids[0]]}),'world_boss_v110_invalid_roster');
 // A stored roster that was edited no longer matches its digest.
 const key=ACC+'|'+epic.digest,stored=JSON.parse(mem.rows.get(key)!) as WorldBossCharacterSnapshotV110[];
 mem.rows.set(key,JSON.stringify(stored.map((s,i)=>i?s:{...s,level:s.level+10})));
 await rejects(()=>source.thaw({accountId:ACC,digest:epic.digest}),'world_boss_v110_roster_snapshot_changed');
 // No approved policy: World Boss stays closed. An unknown version in a stored roster is never guessed.
 const closed=createWorldBossLiveRosterSourceV110({reader,snapshots:mem.store,policies:[policy],currentPolicyVersion:null});
 await rejects(()=>closed.freeze({accountId:ACC,eventId:EVT,characterIds:ids}),'world_boss_v110_no_combat_policy');
 const retired=createWorldBossLiveRosterSourceV110({reader,snapshots:mem.store,policies:[],currentPolicyVersion:null});
 await rejects(()=>retired.thaw({accountId:ACC,digest:common.digest}),'world_boss_v110_unknown_policy_version');
 // Two characters cannot wear the same physical copy.
 const twin:WorldBossCharacterReaderV110={read:async()=>{
  const [a,b]=party(1).map(qaWorldBossSourceV110);
  const stolen=a.items[0],slot=stolen.owned.slot;
  const items=[...b.items.filter(i=>i.owned.slot!==slot),{...stolen,instance:{...stolen.instance,ownerCharacterId:b.characterId},
   receipt:{...stolen.receipt,ownerCharacterId:b.characterId}}];
  return [a,{...b,selection:{...b.selection,equipment:{...b.selection.equipment,[slot]:stolen.instance.id}},items}];
 }};
 let twinError='resolved';
 try{await createWorldBossLiveRosterSourceV110({reader:twin,snapshots:mem.store,policies:[policy],currentPolicyVersion:policy.version})
  .freeze({accountId:ACC,eventId:EVT,characterIds:ids.slice(0,2)});}catch(error){twinError=(error as Error).message;}
 assert.notEqual(twinError,'resolved','a shared copy is refused');

 // 4. A character with no saved Combat 2.0 build and no Equipment 2.0 gear still compiles and fights (default build, bare).
 const level=qaWorldBossLevelV110('hollowroot');
 const bare:WorldBossCharacterSourceV110={characterId:'QA_BARE_RAVAGER',name:'Brannoc',classId:'RAVAGER',level,sourceRevision:7,
  ...await bareWorldBossLoadoutV110({sql:{query:async()=>({rows:[]})},accountId:ACC,characterId:'QA_BARE_RAVAGER',classId:'RAVAGER',
   level,revision:7,state:{}})};
 assert.deepEqual(bare.selection,defaultWorldBossSelectionV110('RAVAGER',level));
 assert.equal(bare.selection.activeSkills.length,2);
 const naked=play([compileWorldBossSnapshotV110(snapshotWorldBossCharacterV110(bare,ACC,policy.version),policy)]);
 const geared=play(harnessCharactersV108('hollowroot',[{classId:'RAVAGER',spec:0,grade:1}],ACC));
 assert.ok(naked.localBossHpLoss>0&&naked.localBossHpLoss<geared.localBossHpLoss,'bare deals damage, but less than geared');
 console.log('world-boss-roster-live-v110: PASS',{geared3:direct.localBossHpLoss,common3:play(common.characters).localBossHpLoss,
  bare1:naked.localBossHpLoss,geared1:geared.localBossHpLoss});
}
main().catch(error=>{console.error(error);process.exit(1);});
