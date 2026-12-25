/** A saved hunt may never lock a player out.
 *
 * Every command settles the running hunt first, so one saved mid-fight row a
 * validator refuses blocks claim, stop, craft and equip alike. This table saves
 * each checkpoint type, moves the clock past the offline cap, changes level and
 * equipment or damages the row, and requires every settlement path to go on
 * without granting more than the same hunt grants with no checkpoint at all. */
import assert from 'node:assert/strict';
import {activeCombatHitProjection,claimActivity,previewActivityReward,soloHuntEffectiveStats} from '../src/core/game';
import {executeGameCommand} from '../src/core/game-commands';
import {compactSupportCooldownsV2,compactTimedSupportStateV2,type CompactSkillProfileV2} from '../src/core/compact-skill-runtime-v2';
import {readCompactSupportCooldownsV2,readCompactTimedSupportV2,readNativeSoloDefenseCheckpointV2,readNativeSoloSupportCheckpointV2,readNativeSustenanceCheckpointV2,readSoloHuntRetaliationV2,reportHuntRepairsV2,savedNativeSoloSupportV2,savedTimedSupportV2,type HuntRepairReasonV2} from '../src/core/hunt-checkpoint-repair-v2';
import {normalizeNativeSoloSupportCheckpointV2} from '../src/core/native-solo-support-v2';
import {normalizeNativeSoloDefenseCheckpointV2} from '../src/core/native-solo-defense-v2';
import {normalizeNativeSustenanceCheckpointV2} from '../src/core/native-solo-sustenance-v2';
import {offlineCapSeconds} from '../src/core/offline-cap';
import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../src/core/regional-combat-fixtures';
import {CLASSES} from '../src/content/classes';
import type {ActiveActivity,ClassId,GameState} from '../src/core/types';

const T0=1_798_000_000_000,OWNER='lockout-owner';
const base={version:'compact-direct-skills-v2-20261211',statBonus:{hp:0,speed:0,attack:0,defense:0,healing:0,accuracy:0,critChance:0,critMultiplier:0},unresolved:[],passiveRanks:{}};
/** Shield, heal over time and a delayed cast on one resource: every timed row at once. */
const dawn={...base,classId:'DAWNKEEPER',resource:'radiance',timedSupport:true,supportStoryTimeline:true,timedSupportModifiers:true,selectedIds:['SMITE','HOT','WARD'],
 direct:[{id:'SMITE',name:'Sun Smite',damage:[{coeff:.975,channel:'fire'}],priority:40,cooldownMs:5500}],
 support:[{id:'HOT',name:'Sunthread',effects:[{kind:'hot',coeff:.447984,tickMs:2000,durationMs:6000}],priority:80,condition:'threatened',cooldownMs:9300},
  {id:'WARD',name:'Dawn Ward',effects:[{kind:'shield',coeff:3}],priority:70,condition:'threatened',cooldownMs:8000}]} as unknown as CompactSkillProfileV2;
const delayed={...dawn,selectedIds:['SMITE','CAST'],support:[{id:'CAST',name:'Slow Mercy',effects:[{kind:'heal',coeff:1}],priority:80,condition:'threatened',cooldownMs:9000,castTimeMs:3000}]} as unknown as CompactSkillProfileV2;

const mend={...dawn,selectedIds:['SMITE','MEND','WARD'],support:[{id:'MEND',name:'Dawn Mending',effects:[{kind:'heal',coeff:4}],priority:80,condition:'always',cooldownMs:4000},dawn.support![1]]} as unknown as CompactSkillProfileV2;
const oath={...base,classId:'IRONWARDEN',resource:'guard',guardTauntTimeline:true,timedSupport:true,selectedIds:['OATH'],direct:[],
 support:[{id:'OATH',name:'Oathwall',priority:90,cooldownMs:6000,condition:'threatened',effects:[{kind:'shield',coeff:1.25,reflectPct:.15}]}]} as unknown as CompactSkillProfileV2;

type Setup={classId:ClassId;profile?:CompactSkillProfileV2;effects:Record<string,number>;families?:string[];monster?:number};
const SETUPS:Record<string,Setup>={
 support:{classId:'DAWNKEEPER',profile:dawn,effects:{retaliationBps:100}},
 cast:{classId:'DAWNKEEPER',profile:delayed,effects:{maxHpFlat:1}},
 reflect:{classId:'IRONWARDEN',profile:oath,effects:{maxHpFlat:1}},
 gems:{classId:'DAWNKEEPER',profile:mend,effects:{maxHpFlat:1},families:['effect2_benediction','effect2_mercy','effect2_sustenance']},
 guard:{classId:'DAWNKEEPER',effects:{retaliationBps:200},families:['effect2_bulwark','effect2_last_stand','effect2_retaliation']},
 retaliation:{classId:'DREADGUARD',effects:{retaliationBps:1200}},
};
const starterWeapon=(classId:string)=>CLASSES.find(row=>row.id===classId)!.starterEquipment.weapon!;
function hunt(setup:Setup):GameState{
 const f=regionalCombatFixture(REGIONAL_COMBAT_FIXTURES[setup.monster??0],'underprepared',setup.classId);
 const state={...f,createdAtMs:T0-1000,account:{...f.account,longTermAccountScopeId:OWNER},
  inventory:{...f.inventory,stacks:[...f.inventory.stacks,{itemId:starterWeapon(setup.classId),quantity:1},{itemId:f.character!.equippedFoodId!,quantity:50_000}]},
  activity:{kind:'combat',targetId:REGIONAL_COMBAT_FIXTURES[setup.monster??0].monsterId,combatTacticId:'balanced',startedAtMs:T0,lastClaimAtMs:T0,sessionKills:0,
   soloHuntTreeV2:{accountId:OWNER,characterId:f.character!.id,buildRevision:1,effects:setup.effects,...(setup.families?{effectFamilies:setup.families}:{}),...(setup.profile?{compactSkills:setup.profile}:{})}}} as unknown as GameState;
 state.character!.currentHp=soloHuntEffectiveStats(state).hp;
 return state;
}
const json=<T>(value:T):T=>JSON.parse(JSON.stringify(value)) as T;
/** The first mid-fight save of a hunt that really carries the wanted rows. */
function savedWith(name:string,wanted:(a:ActiveActivity)=>boolean,fraction=1){
 const start=hunt(SETUPS[name]);
 start.character!.currentHp=Math.max(2,Math.round(start.character!.currentHp*fraction));
 for(let ms=1500;ms<240_000;ms+=500){
  const state=claimActivity(json(start),T0+ms).state,a=state.activity;
  if(a?.kind==='combat'&&(a.progressFraction??0)>0&&wanted(a))return {state:json(state),atMs:T0+ms};
 }
 throw Error('no natural save carries '+name);
}
const patched=(state:GameState,patch:Partial<ActiveActivity>):GameState=>json({...state,activity:{...state.activity!,...patch}});
const checkpointKeys=['compactSupportCooldownsV2','compactTimedSupportV2','nativeSustenanceCheckpointV2','nativeSoloSupportCheckpointV2','nativeSoloDefenseCheckpointV2','soloHuntRetaliationV2','pendingSoloHuntTreeV2','soloTalentCheckpointV2'] as const;

// ------------------------------------------------------ the saved rows
const hots=savedWith('support',a=>!!a.compactTimedSupportV2?.hots.length);
const shields=savedWith('support',a=>!!a.compactTimedSupportV2?.shields.length);
const charges=savedWith('support',a=>(a.compactTimedSupportV2?.resource?.stacks??0)>0);
// Hunts no longer schedule delayed casts, but one frozen by an older version still carries the row.
const casting=savedWith('cast',()=>true),cast={...casting,state:patched(casting.state,{compactSupportCooldownsV2:{CAST:casting.atMs+9000},compactTimedSupportV2:{shields:[],hots:[],pendingCast:{id:'CAST',startedAtMs:casting.atMs-1000,completesAtMs:casting.atMs+2000}}})};
const renewals=savedWith('gems',a=>!!a.nativeSoloSupportCheckpointV2?.renewals.length,.4);
const barriers=savedWith('gems',a=>!!a.nativeSoloSupportCheckpointV2?.barriers.length);
const gemCharges=savedWith('gems',a=>!!a.nativeSoloSupportCheckpointV2?.charges.length);
const sustenance=savedWith('gems',a=>(a.nativeSustenanceCheckpointV2?.readyAt??0)>0,.4);
const defense=savedWith('guard',a=>!!a.nativeSoloDefenseCheckpointV2?.armorExpiries.length);
const history=savedWith('retaliation',a=>!!a.soloHuntRetaliationV2?.length);
type Saved={state:GameState;atMs:number};
const reflect=savedWith('reflect',a=>!!a.compactTimedSupportV2?.shields.length);
const natural:Record<string,Saved>={'reflecting shield':reflect,'heal over time':hots,shield:shields,'resource charges':charges,'pending cast':cast,'gem renewals':renewals,'gem barriers':barriers,'gem charges':gemCharges,'gem sustenance':sustenance,'keystone guard gems':defense,'retaliation history':history};

const skills=(saved:Saved)=>saved.state.activity!.soloHuntTreeV2!;
const timed=hots.state.activity!.compactTimedSupportV2!,native=renewals.state.activity!.nativeSoloSupportCheckpointV2!,guard=defense.state.activity!.nativeSoloDefenseCheckpointV2!;
const damage=(saved:Saved,patch:Partial<ActiveActivity>):Saved=>({state:patched(saved.state,patch),atMs:saved.atMs});
const FUTURE=T0+90*86400000;
const damaged:Record<string,Saved>={
 'cooldown of a removed skill':damage(hots,{compactSupportCooldownsV2:{GONE:hots.atMs+5000}}),
 'cooldown from the future':damage(hots,{compactSupportCooldownsV2:{HOT:FUTURE}}),
 'cooldowns not a table':damage(hots,{compactSupportCooldownsV2:[] as never}),
 'heal of a removed skill':damage(hots,{compactTimedSupportV2:{...timed,hots:timed.hots.map(h=>({...h,id:'GONE'}))}}),
 'heal from the future':damage(hots,{compactTimedSupportV2:{...timed,hots:timed.hots.map(h=>({...h,nextAtMs:FUTURE,endAtMs:FUTURE}))}}),
 'empty heal rows':damage(hots,{compactTimedSupportV2:{...timed,hots:[null,{}] as never}}),
 'shield of a removed skill':damage(shields,{compactTimedSupportV2:{shields:[{id:'GONE',name:'Gone',remaining:999999}],hots:[]}}),
 'shield without an amount':damage(shields,{compactTimedSupportV2:{shields:[{id:'WARD',name:'Dawn Ward',remaining:null as never}],hots:[]}}),
 'charges over the limit':damage(charges,{compactTimedSupportV2:{...timed,resource:{resource:'radiance',stacks:99,lastEarnedAt:{}} as never}}),
 'charges of another class':damage(charges,{compactTimedSupportV2:{...timed,resource:{resource:'guard',stacks:1,lastEarnedAt:{}} as never}}),
 'support state not a table':damage(hots,{compactTimedSupportV2:'x' as never}),
 'cast of a removed skill':damage(cast,{compactTimedSupportV2:{shields:[],hots:[],pendingCast:{id:'GONE',startedAtMs:cast.atMs,completesAtMs:cast.atMs+3000}}}),
 'cast from the future':damage(cast,{compactTimedSupportV2:{shields:[],hots:[],pendingCast:{id:'CAST',startedAtMs:FUTURE,completesAtMs:FUTURE+3000}}}),
 'bastion of a removed passive':damage(hots,{compactTimedSupportV2:{shields:[],hots:[],ironLastBastionAtMs:hots.atMs-1000}}),
 'renewals from the future':damage(renewals,{nativeSoloSupportCheckpointV2:{...native,renewals:[{nextAt:FUTURE,expiresAt:FUTURE,amount:5}]}}),
 'gem support not a table':damage(renewals,{nativeSoloSupportCheckpointV2:[] as never}),
 'gem sustenance from the future':damage(sustenance,{nativeSustenanceCheckpointV2:{readyAt:FUTURE,barrierFraction:.01}}),
 'gem sustenance too large':damage(sustenance,{nativeSustenanceCheckpointV2:{readyAt:0,barrierFraction:9}}),
 'guard gems from the future':damage(defense,{nativeSoloDefenseCheckpointV2:{...guard,armorExpiries:[FUTURE],armorReady:FUTURE}}),
 'guard gems without a flag':damage(defense,{nativeSoloDefenseCheckpointV2:{...guard,lastStandUsed:undefined as never}}),
 'retaliation from the future':damage(history,{soloHuntRetaliationV2:[{atMs:history.atMs+60000,amount:1}]}),
 'retaliation out of order':damage(history,{soloHuntRetaliationV2:[{atMs:history.atMs,amount:1},{atMs:history.atMs-900,amount:1}]}),
 'retaliation not a list':damage(history,{soloHuntRetaliationV2:{} as never}),
 'pending tree of another account':damage(history,{pendingSoloHuntTreeV2:{...skills(history),accountId:'someone-else',buildRevision:2,compactSkills:undefined} as never}),
 'pending tree older than the hunt':damage(history,{pendingSoloHuntTreeV2:{...skills(history),buildRevision:0} as never}),
 'pending tree with unknown effects':damage(history,{pendingSoloHuntTreeV2:{...skills(history),buildRevision:2,effects:{RETIRED_NODE:1}} as never}),
 'pending tree without effects':damage(history,{pendingSoloHuntTreeV2:{...skills(history),effects:undefined} as never}),
 'talent checkpoint of another build':damage(history,{soloTalentCheckpointV2:{schema:'x'} as never}),
 'unknown keystone family':damage(defense,{soloHuntTreeV2:{...skills(defense),effectFamilies:['effect2_retired']} as never}),
 'unknown tree effect':damage(history,{soloHuntTreeV2:{...skills(history),effects:{RETIRED_NODE:1}} as never}),
 'frozen build of another character':damage(history,{soloHuntTreeV2:{...skills(history),characterId:'someone-else'} as never}),
 'frozen skills unreadable':damage(hots,{soloHuntTreeV2:{...skills(hots),compactSkills:{version:'old'}} as never}),
 'enemy at full health near the kill':damage(history,{progressFraction:.999999,combatEnemyHp:1e9}),
 'enemy health missing':damage(history,{combatEnemyHp:undefined}),
};

// ------------------------------------------------------- the changes
type Change=(state:GameState)=>GameState;
const character=(state:GameState,patch:object):GameState=>({...state,character:{...state.character!,...patch}});
const CHANGES:Record<string,Change>={
 'same stats':s=>s,
 'level up':s=>character(s,{level:s.character!.level+6}),
 'level down':s=>character(s,{level:Math.max(1,s.character!.level-1)}),
 'gear removed':s=>character(s,{equipment:{}}),
 'class skill up':s=>character(s,{classSkills:s.character!.classSkills!.map(row=>({...row,level:row.level+3}))}),
 'food and potion choices unreadable':s=>character(s,{foodQueueIds:['RETIRED_FOOD',null,7],equippedFoodId:'RETIRED_FOOD',equippedHealingPotionId:'RETIRED_POTION',preparation:{itemId:'RETIRED_TONIC',remainingEncounters:2}}),
 'no food left':s=>({...s,inventory:{...s.inventory,stacks:s.inventory.stacks.filter(row=>row.itemId===starterWeapon(s.character!.classId))}}),
};
const bare=(state:GameState):GameState=>{const activity={...state.activity!};for(const key of checkpointKeys)delete activity[key];delete activity.combatEnemyHp;return json({...state,activity});};
const attempt=<T>(run:()=>T):{value?:T;error?:string}=>{try{return {value:run()};}catch(error){return {error:(error as Error).message};}};
const commandsFor=(classId:string)=>[{type:'claim'},{type:'stop'},{type:'craft_claim',args:{id:'no-such-order'}},{type:'equip',args:{id:starterWeapon(classId)}},{type:'unequip',args:{slot:'weapon'}},{type:'food_queue',args:{ids:[]}},{type:'select_healing_potion',args:{id:'no-such-potion'}}];
let settlements=0;
function survives(label:string,state:GameState,at:number,everyCommand=true){
 const clean=bare(state),reference=claimActivity(json(clean),at).reward;
 const claim=claimActivity(json(state),at),preview=previewActivityReward(json(state),at);
 for(const [name,reward] of [['claim',claim.reward],['preview',preview]] as const){
  assert.ok(reward.kills<=reference.kills,`${label}: ${name} cannot grant extra kills`);
  assert.ok(reward.xp<=reference.xp,`${label}: ${name} cannot grant extra XP`);
  assert.ok(reward.gold<=reference.gold,`${label}: ${name} cannot grant extra Gold`);
 }
 const maxHp=soloHuntEffectiveStats(claim.state).hp;
 assert.ok(claim.state.character!.currentHp>=1&&claim.state.character!.currentHp<=maxHp,`${label}: HP stays inside the maximum`);
 const hud=activeCombatHitProjection(json(state),at);
 if(hud)assert.ok(Number.isFinite(hud.enemyHp)&&hud.enemyHp>=0,`${label}: the fight screen shows a real enemy`);
 // The settled hunt is itself a save the next command has to read.
 claimActivity(json(claim.state),at+15_000);
 for(const command of commandsFor(state.character!.classId).filter(row=>everyCommand||row.type==='stop')){
  const saved=attempt(()=>executeGameCommand(json(state),command,at,{accountId:OWNER})),expected=command.type==='claim'||command.type==='stop'?{}:attempt(()=>executeGameCommand(json(clean),command,at,{accountId:OWNER}));
  assert.equal(saved.error,expected.error,`${label}: ${command.type} answers as it does without a checkpoint`);
  if(command.type==='stop')assert.equal(saved.value!.state.activity,null,`${label}: the player can leave the hunt`);
 }
 settlements++;
}
const failures:string[]=[],resumed=new Set<string>();
const check=(label:string,run:()=>void)=>{try{run();}catch(error){failures.push(`${label} -> ${(error as Error).message.split('\n')[0]}`);}};
for(const [row,saved] of Object.entries({...natural,...damaged}))for(const [change,apply] of Object.entries(CHANGES)){
 // Damage already decides how a row is read; two changes are enough for those.
 if(damaged[row]&&change!=='same stats'&&change!=='gear removed')continue;
 const away=saved.atMs+offlineCapSeconds(saved.state)*1000+3*3600_000,changed=apply(saved.state);
 check(`${row}, ${change}, 20 s later`,()=>survives(`${row}, ${change}, 20 s later`,changed,saved.atMs+20_000));
 if(damaged[row]||!['same stats','level up','gear removed'].includes(change))continue;
 check(`${row}, ${change}, after the cap`,()=>survives(`${row}, ${change}, after the cap`,changed,away,false));
 // The capped claim moves the clock to now while the replay ended at the cap.
 check(`${row}, ${change}, resumed after the cap`,()=>{
  const back=claimActivity(json(saved.state),away).state;
  if(back.activity)resumed.add(row);
  if(back.activity)survives(`${row}, ${change}, resumed after the cap`,apply(json(back)),away+15_000);
 });
}
assert.deepEqual(failures.slice(0,40),[],`${failures.length} saved hunts lock the player out`);

assert.deepEqual(Object.keys(natural).filter(row=>!resumed.has(row)),[],'every checkpoint type is also resumed after a capped absence');

// ------------------------------------------ a monster that left the game
const retired=patched(history.state,{targetId:'RETIRED_MONSTER'});
assert.equal(activeCombatHitProjection(retired,history.atMs+5000),undefined);
const left=executeGameCommand(json(retired),{type:'claim'},history.atMs+60_000,{accountId:OWNER});
assert.equal(left.state.activity,null,'a hunt for a retired monster ends by itself');
assert.equal(left.reward?.kills,0);assert.equal(left.reward?.xp,0);assert.equal(left.reward?.gold,0);

// ------------------------------------ rows the strict readers accept
const at=hots.atMs,a=hots.state.activity!,g=renewals.state.activity!,d=defense.state.activity!;
assert.deepEqual(readCompactSupportCooldownsV2(dawn,a.compactSupportCooldownsV2,at),compactSupportCooldownsV2(dawn,a.compactSupportCooldownsV2,at));
assert.deepEqual(readCompactTimedSupportV2(dawn,timed,at),compactTimedSupportStateV2(dawn,timed,at));
assert.deepEqual(readCompactTimedSupportV2(dawn,timed,at).hots,timed.hots,'a live heal over time is kept to the last tick');
assert.deepEqual(readNativeSoloSupportCheckpointV2(g.nativeSoloSupportCheckpointV2,renewals.atMs),normalizeNativeSoloSupportCheckpointV2(g.nativeSoloSupportCheckpointV2,renewals.atMs));
assert.deepEqual(readNativeSoloSupportCheckpointV2(g.nativeSoloSupportCheckpointV2,renewals.atMs)!.renewals,native.renewals,'a live renewal is kept');
assert.deepEqual(readNativeSustenanceCheckpointV2(g.nativeSustenanceCheckpointV2,renewals.atMs),normalizeNativeSustenanceCheckpointV2(g.nativeSustenanceCheckpointV2,renewals.atMs));
assert.deepEqual(readNativeSoloDefenseCheckpointV2(d.nativeSoloDefenseCheckpointV2,defense.atMs),normalizeNativeSoloDefenseCheckpointV2(d.nativeSoloDefenseCheckpointV2,defense.atMs));
assert.deepEqual(readSoloHuntRetaliationV2(history.state.activity!.soloHuntRetaliationV2,T0,history.atMs,100),history.state.activity!.soloHuntRetaliationV2);

// ------------------------------- a repair is never better than the row
assert.deepEqual(compactTimedSupportStateV2(dawn,timed,at+60_000).hots,[],'a heal the clock has passed is dropped, not paid late');
const pendingCast={id:'CAST',startedAtMs:at-1000,completesAtMs:at+2000};
assert.deepEqual(compactTimedSupportStateV2(delayed,{shields:[],hots:[],pendingCast},at).pendingCast,pendingCast,'a running cast is kept');
assert.equal(compactTimedSupportStateV2(delayed,{shields:[],hots:[],pendingCast},at+60_000).pendingCast,undefined,'a cast the clock has passed is dropped, not completed late');
assert.throws(()=>compactTimedSupportStateV2(dawn,{...timed,hots:timed.hots.map(h=>({...h,nextAtMs:FUTURE,endAtMs:FUTURE}))},at),/invalid_compact_hot_state/,'the strict reader still refuses a future heal');
assert.deepEqual(normalizeNativeSoloSupportCheckpointV2(native,renewals.atMs+60_000)!.renewals,[]);
assert.throws(()=>normalizeNativeSoloSupportCheckpointV2({...native,renewals:[{nextAt:FUTURE,expiresAt:FUTURE,amount:1}]},renewals.atMs),/invalid_native_support_checkpoint/);
assert.deepEqual(readCompactSupportCooldownsV2(dawn,{HOT:FUTURE,GONE:1},at),{HOT:at+9300},'an unreadable cooldown restarts, it is never free');
assert.deepEqual(readCompactSupportCooldownsV2(dawn,'x' as never,at),{HOT:at+9300,WARD:at+8000});
const kept=readCompactTimedSupportV2(dawn,{shields:[{id:'WARD',name:'Dawn Ward',remaining:4},{id:'GONE',name:'Gone',remaining:999}],hots:timed.hots},at);
assert.deepEqual(kept.shields,[{id:'WARD',name:'Dawn Ward',remaining:4}],'one unreadable shield does not cost the player the good one');
assert.deepEqual(kept.hots,timed.hots);
const spent=readSoloHuntRetaliationV2([{atMs:FUTURE,amount:1}],T0,at,250);
assert.deepEqual(spent,[{atMs:at,amount:250}],'an unreadable retaliation budget counts as just spent');
assert.equal(readNativeSoloDefenseCheckpointV2('x',at)!.lastStandUsed,true,'an unreadable Last Stand counts as used');
assert.equal(readNativeSustenanceCheckpointV2('x',at)!.readyAt,at+3000);

// ------------------ what a capped absence saves, app 2.0.6 can read too
/** The rule of app 2.0.6: a tick, renewal or cast the clock has passed refuses the whole hunt. */
const readable206=(activity:ActiveActivity|null)=>{const clock=activity?.lastClaimAtMs??0,late=(value:number)=>value<clock-1;
 return !activity?.compactTimedSupportV2?.hots.some(row=>late(row.nextAtMs))&&!(activity?.compactTimedSupportV2?.pendingCast&&late(activity.compactTimedSupportV2.pendingCast.completesAtMs))&&!activity?.nativeSoloSupportCheckpointV2?.renewals.some(row=>late(row.nextAt));};
let resumedHunts=0;
for(const [row,saved] of Object.entries(natural)){
 const back=claimActivity(json(saved.state),saved.atMs+offlineCapSeconds(saved.state)*1000+3*3600_000).state;
 if(!back.activity)continue;
 resumedHunts++;assert.ok(readable206(back.activity),row+': nothing overdue is saved');
}
assert.ok(resumedHunts>5);
assert.equal(savedTimedSupportV2(timed,at),timed,'a live state is saved untouched');
assert.deepEqual(savedTimedSupportV2({shields:[],hots:timed.hots,pendingCast},at+60_000),{shields:[],hots:[]});
assert.equal(savedNativeSoloSupportV2(native,renewals.atMs),native);assert.equal(savedNativeSoloSupportV2(undefined,at),undefined);
assert.deepEqual(savedNativeSoloSupportV2(native,renewals.atMs+60_000)!.renewals,[]);

// ------------------------ the server hears of a repair, by its reason only
const heard:HuntRepairReasonV2[]=[];reportHuntRepairsV2(reason=>{heard.push(reason);});
claimActivity(json(hots.state),hots.atMs+20_000);assert.equal(heard.length,0,'a healthy hunt reports nothing');
claimActivity(json(damaged['cooldown from the future'].state),hots.atMs+20_000);assert.ok(heard.includes('support_cooldowns'));
heard.length=0;claimActivity(json(damaged['pending tree of another account'].state),history.atMs+120_000);assert.ok(heard.includes('pending_tree'));
reportHuntRepairsV2(()=>{throw Error('logger down');});claimActivity(json(damaged['cooldown from the future'].state),hots.atMs+20_000);
reportHuntRepairsV2(()=>{});
console.log(`PASS saved hunts never lock a player out: ${settlements} settlements over ${Object.keys(natural).length+Object.keys(damaged).length} checkpoint rows`);
