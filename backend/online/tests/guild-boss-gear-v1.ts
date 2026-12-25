/** Guild boss V1 gear rule: worn gear, from the build assigned to Guild boss, as a bounded damage factor. */
import assert from 'node:assert/strict';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {saveCharacterLoadoutFull,setActivityLoadoutAutoSwitch,setActivityLoadoutBinding} from '../../../apps/mobile/src/core/character-loadouts';
import {characterTotalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import type {ClassId,GameState} from '../../../apps/mobile/src/core/types';
import {combatPowerRating} from '../../../apps/mobile/src/core/combat-power';
import {GUILD_BOSS_GEAR_MAX_BPS_V1,GUILD_BOSS_GEAR_MIN_BPS_V1,guildBossAttemptHandlerV1,guildBossGearReadHandlerV1,guildBossGearFactorBpsV1,guildBossGearV1,
 guildBossReferenceGearV1} from '../guild-boss-gear-v1';

const CLASSES:readonly ClassId[]=['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER'];
function character(classId:ClassId,level:number,equipment:Record<string,string>={}):GameState{
 const state=createCharacter(newGame(0),classId,'Aldric');
 state.character!.level=level;state.character!.xp=characterTotalXpAtLevel(level);
 state.character!.equipment=equipment as NonNullable<GameState['character']>['equipment'];
 return state;
}
(async()=>{
 // 1. The factor curve: 80% bare, 100% at the reference, 125% from 1.5 times the reference on, never outside.
 assert.equal(guildBossGearFactorBpsV1(0),8_000);assert.equal(guildBossGearFactorBpsV1(.5),9_000);
 assert.equal(guildBossGearFactorBpsV1(1),10_000);assert.equal(guildBossGearFactorBpsV1(1.25),11_250);
 assert.equal(guildBossGearFactorBpsV1(1.5),12_500);assert.equal(guildBossGearFactorBpsV1(40),12_500);
 for(const bad of [-1,Number.NaN,Number.NEGATIVE_INFINITY])assert.equal(guildBossGearFactorBpsV1(bad),8_000);
 assert.equal(guildBossGearFactorBpsV1(Number.POSITIVE_INFINITY),8_000,'a broken measurement never pays out the maximum');

 // 2. Every class at every gear tier: bare is the minimum, the reference set is exactly 100%, half of it sits between.
 for(const classId of CLASSES)for(const level of [5,12,20,30,40,45,60]){
  const reference=guildBossReferenceGearV1(classId,level) as Record<string,string>;
  assert.ok(Object.keys(reference).length>=6,classId+' '+level+' has a reference set');
  assert.equal(guildBossGearV1(character(classId,level)).gearBps,GUILD_BOSS_GEAR_MIN_BPS_V1,classId+' bare');
  const full=guildBossGearV1(character(classId,level,reference));
  assert.equal(full.gearBps,10_000,classId+' '+level+' in the reference set deals what it deals today');
  assert.equal(full.quality,1);
  const half=Object.fromEntries(Object.entries(reference).filter(([slot])=>['weapon','chest','legs','helmet'].includes(slot)));
  const partial=guildBossGearV1(character(classId,level,half));
  assert.ok(partial.gearBps>8_000&&partial.gearBps<10_000,classId+' '+level+' half dressed: '+partial.gearBps);
  // Gear a tier behind is worth less than gear of the level, and never less than the minimum.
  if(level>=30){
   const old=guildBossGearV1(character(classId,level,guildBossReferenceGearV1(classId,level-18) as Record<string,string>));
   assert.ok(old.gearBps<10_000&&old.gearBps>=8_000,classId+' '+level+' in old gear: '+old.gearBps);
  }
 }
 // Only stats count: whatever is worn, the factor is the curve applied to the character screen's own
 // "Gear, sets & gems" rating against the reference set's. Tier, rarity and item level are never consulted.
 {
  const rated=(state:GameState)=>combatPowerRating(state).rows.find(row=>row.id==='build')!.value;
  for(const classId of CLASSES){
   const reference=rated(character(classId,40,guildBossReferenceGearV1(classId,40) as Record<string,string>));
   for(const from of [12,20,30,40]){
    const state=character(classId,40,guildBossReferenceGearV1(classId,from) as Record<string,string>);
    assert.equal(guildBossGearV1(state).gearBps,guildBossGearFactorBpsV1(rated(state)/reference),classId+' wearing the level '+from+' set');
   }
  }
 }
 // Rolls on the very items the reference is made of count in full: the reference never borrows the player's copies.
 {
  const rated=(state:GameState)=>combatPowerRating(state).rows.find(row=>row.id==='build')!.value;
  for(const classId of CLASSES){
   const gear=guildBossReferenceGearV1(classId,40) as Record<string,string>,plain=character(classId,40,gear),rolled=character(classId,40,gear);
   rolled.character!.equipmentInstanceIds={};rolled.account.craftedGearInstances=[];
   for(const [slot,itemId] of Object.entries(gear)){
    (rolled.character!.equipmentInstanceIds as Record<string,string>)[slot]='gear:'+slot;
    rolled.account.craftedGearInstances.push({id:'gear:'+slot,itemId,ownerCharacterId:rolled.character!.id,rarity:'rare',quality:80,acquireSource:'craft',
     sourceReceiptKey:'test:'+slot,createdAtMs:1,enhancement:{rank:0,failures:0,gemIds:[]},statRoll:.5} as never);
   }
   const got=guildBossGearV1(rolled);
   assert.equal(got.gearBps,guildBossGearFactorBpsV1(rated(rolled)/rated(plain)),classId+': rolled copies of the reference items');
   assert.ok(got.gearBps>10_500,classId+': a rare quality-80 set is clearly above the plain one, got '+got.gearBps);
  }
 }
 // 3. Every class has an offhand of its own in the catalogue now (a Wayfinder carries a quiver), so an empty offhand is
 // a missing piece for everybody: a little below the reference, never below the minimum. This section used to expect
 // the full 100% for a Wayfinder without one, from the time when that class had no offhand at all.
 for(const classId of CLASSES){
  const full=guildBossReferenceGearV1(classId,30) as Record<string,string>;
  assert.ok(full.offhand,classId+' has an offhand');
  const without=guildBossGearV1(character(classId,30,Object.fromEntries(Object.entries(full).filter(([slot])=>slot!=='offhand')))).gearBps;
  assert.ok(without<10_000&&without>9_000,classId+' without an offhand: '+without);
 }
 // 4. Level 1 has no catalogue gear to fall short of.
 assert.equal(guildBossGearV1(character('IRONWARDEN',1)).gearBps,Object.keys(guildBossReferenceGearV1('IRONWARDEN',1)).length?8_000:10_000);

 // 5. The build assigned to Guild boss is what counts, and it brings its own companion.
 {
  const gear=guildBossReferenceGearV1('IRONWARDEN',30) as Record<string,string>;
  let state=character('IRONWARDEN',30,gear);
  state.account.unlockedCombatCompanionIds=['UNIT_001'];
  state.account.combatCompanionProgress={UNIT_001:{level:10,xp:0,ascensionTier:0,bondLevel:1,bondXp:0,bondTraitUnlocked:false}} as never;
  state.character!.equippedCombatCompanionId='UNIT_001';
  state=saveCharacterLoadoutFull(state,0,'Raid',1);
  state=setActivityLoadoutBinding(state,'guild_boss',0);
  // Everything comes off into the bank, and the companion is sent home.
  state={...state,character:{...state.character!,equipment:{},equippedCombatCompanionId:undefined},
   bank:{...state.bank,stacks:[...state.bank.stacks,...Object.values(gear).map(itemId=>({itemId,quantity:1}))]}};
  const off=guildBossGearV1(state);
  assert.equal(off.gearBps,8_000,'automatic switching off: what is worn counts');assert.equal(off.companionId,null);assert.equal(off.buildName,null);
  const before=JSON.stringify(state=setActivityLoadoutAutoSwitch(state,true));
  const on=guildBossGearV1(state);
  assert.equal(on.gearBps,10_000,'the assigned build counts');assert.equal(on.companionId,'UNIT_001');assert.equal(on.buildName,'Raid');
  assert.equal(JSON.stringify(state),before,'the save is not changed');

  // 6. The route: account from the session, factor and companion from the server's read of the save, nothing from the body.
  const calls:{name:string;args:Record<string,unknown>}[]=[];
  let refuse='';
  const handler=guildBossAttemptHandlerV1({enabled:true,authenticate:async token=>token==='good'?'11111111-1111-4111-8111-111111111111':null,
   rpc:async<T>(name:string,args:Record<string,unknown>)=>{
    calls.push({name,args});
    if(name==='load_online_game_server_v1')return {state} as T;
    if(refuse)throw Error(refuse);
    return {attemptsUsed:1,attemptCap:3,resolvesAt:'2026-12-23T12:00:00Z'} as T;
   }});
  const E='22222222-2222-4222-8222-222222222222';
  const post=(body:unknown,token='good')=>handler(new Request('https://x/gameplay?view=guild-boss&action=attempt',{method:'POST',
   headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)}));
  const ok=await post({encounterId:E,requestKey:'guild-boss-1-abcdef'});
  assert.equal(ok.status,200);
  assert.deepEqual(await ok.json(),{attemptsUsed:1,attemptCap:3,resolvesAt:'2026-12-23T12:00:00Z',gearBps:10_000,buildName:'Raid'});
  assert.deepEqual(calls[1],{name:'attempt_guild_pve_gear_server_v1',args:{p_account_id:'11111111-1111-4111-8111-111111111111',p_encounter:E,
   p_request_id:'guild-boss-1-abcdef',p_gear_bps:10_000,p_companion_id:'UNIT_001'}});
  // The screen's read gives the same factor and build, and needs a session.
  const read=guildBossGearReadHandlerV1({enabled:true,authenticate:async token=>token==='good'?'11111111-1111-4111-8111-111111111111':null,
   rpc:async<T>()=>({state}) as T});
  const shown=await read(new Request('https://x/gameplay?view=guild-boss',{headers:{authorization:'Bearer good'}}));
  assert.equal(shown.status,200);assert.deepEqual(await shown.json(),{gearBps:10_000,buildName:'Raid'});
  assert.equal((await read(new Request('https://x/gameplay?view=guild-boss'))).status,401);
  assert.equal((await read(new Request('https://x/gameplay?view=guild-boss',{method:'POST',headers:{authorization:'Bearer good'}}))).status,405);
  // A factor, companion or account in the request is refused outright.
  for(const body of [{encounterId:E,requestKey:'guild-boss-1-abcdef',gearBps:12_500},{encounterId:E,requestKey:'guild-boss-1-abcdef',accountId:'x'},
   {encounterId:'nope',requestKey:'guild-boss-1-abcdef'},{encounterId:E,requestKey:'short'},{encounterId:E}])assert.equal((await post(body)).status,400);
  assert.equal((await post({encounterId:E,requestKey:'guild-boss-1-abcdef'},'bad')).status,401);
  assert.equal((await handler(new Request('https://x/gameplay?view=guild-boss&action=attempt'))).status,405);
  // A raid rule is an answer (409, named as the database names it); anything else is an outage (503, unnamed).
  refuse='ATTEMPT_CAP_REACHED';
  const capped=await post({encounterId:E,requestKey:'guild-boss-2-abcdef'});
  assert.equal(capped.status,409);assert.deepEqual(await capped.json(),{error:'ATTEMPT_CAP_REACHED'});
  refuse='connection reset by peer';
  const down=await post({encounterId:E,requestKey:'guild-boss-3-abcdef'});
  assert.equal(down.status,503);assert.deepEqual(await down.json(),{error:'guild_boss_unavailable'});
 }
 // 7. Switched off, which is the default: neutral for everybody, and neither route reaches the save or the database.
 {
  const untouched={enabled:false,authenticate:async()=>{throw Error('qa_no_session_check');},rpc:async()=>{throw Error('qa_no_rpc');}};
  const shown=await guildBossGearReadHandlerV1(untouched)(new Request('https://x/gameplay?view=guild-boss',{headers:{authorization:'Bearer good'}}));
  assert.equal(shown.status,200);assert.deepEqual(await shown.json(),{enabled:false});
  const attempt=await guildBossAttemptHandlerV1(untouched)(new Request('https://x/gameplay?view=guild-boss&action=attempt',{method:'POST',
   headers:{authorization:'Bearer good'},body:JSON.stringify({encounterId:'22222222-2222-4222-8222-222222222222',requestKey:'guild-boss-1-abcdef'})}));
  assert.equal(attempt.status,404);assert.deepEqual(await attempt.json(),{error:'feature_disabled'});
 }
 assert.equal(GUILD_BOSS_GEAR_MAX_BPS_V1,12_500);
 console.log('guild-boss-gear-v1: ok');
})().catch(error=>{console.error(error);process.exit(1);});
