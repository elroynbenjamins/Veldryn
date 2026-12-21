/**
 * Party Events finale calibration against Equipment 2.0.
 *
 * Same chain a real settlement uses: saved state -> current co-op loadout
 * record -> custody check -> frozen actor -> the Day 8 boss. Characters are
 * synthetic fixtures, one per class and gear tier, wearing the best live 2.0
 * piece they may equip in each slot. Report-only unless CHECK=1, when the
 * balance targets at the bottom become assertions.
 */
import {createCharacter,newGame} from '../apps/mobile/src/core/game';
import {simulateCombat} from '../backend/src/server/combat/engine';
import {characterTotalXpAtLevel,classCombatSkillTotalXpAtLevel,classCombatSkillLevelFromXp} from '../apps/mobile/src/core/progression';
import {EQ2_GEAR_ITEMS} from '../apps/mobile/src/content/equipment-v2-items';
import type {ClassId,GameState,GearSlot,CraftedGearInstance} from '../apps/mobile/src/core/types';
import {freezeTrustedPartyEventLoadoutV4,verifyPartyEventEquippedCopyOwnershipV4} from '../backend/online/party-event-loadout-v4';
import {deriveOnlineCoopLoadout,onlineCoopLoadoutHash} from '../backend/online/coop-loadout';
import {
 applyVerifiedPartyPreparation,deriveVerifiedPartyBossPreparation,partyEventRosterMedianLevel,partyEventTierBoss,
 resolvePartyEventDayEightBoss,PARTY_EVENT_BOSS_MAX_FIGHT_MS,PARTY_EVENT_BOSS_MAX_TIERS,
 PARTY_EVENT_BOSS_SETTLEMENT_GRACE_MS,PARTY_EVENT_BOSS_TUNING,
 type FrozenPartyBossLoadout,type PartyEventBossTuning,type VerifiedOrderProgress,
} from '../backend/src/server/party/weekly-party-boss-v2';
import {WEEKLY_PARTY_EVENT_FAMILIES,type WeeklyPartyDifficulty,type WeeklyPartyFamily} from '../backend/src/server/party/weekly-party-events-v2';
import {COMPANION_ROLE} from '../backend/src/server/companions/policy';
import {deriveRole} from '../backend/src/server/coop/role-readiness';

const classes:ClassId[]=['IRONWARDEN','BASTION','DREADGUARD','DAWNKEEPER','STONECALLER','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER'];
const SLOTS:readonly GearSlot[]=['weapon','offhand','helmet','chest','legs','boots','gloves','cape','amulet','ring'];
const difficulties=['standard','veteran','heroic'] as const;
const families=Object.keys(WEEKLY_PARTY_EVENT_FAMILIES) as WeeklyPartyFamily[];
type Profile='plain'|'prepared';
const now=Date.parse('2026-11-09T00:00:00.000Z')+1000,week=7*86_400_000;
const check=process.env.CHECK==='1';
function assert(value:unknown,reason:string):asserts value{if(!value)throw Error('party_eq2_calibration: '+reason);}

/** One cohort per gear tier, at the level its last piece becomes wearable
 * (read from the live catalogue; parties need account level 10, so nothing
 * sits below it), plus two cohorts past the last tier where only levels grow. */
const gearLevels=[1,2,3,4,5].map(tier=>{
 const levels=EQ2_GEAR_ITEMS.filter(i=>!isEventGear(i.id)&&i.equipmentTier===tier).map(i=>i.requiredLevel);
 assert(levels.length,'no live gear in tier '+tier);
 return Math.max(10,...levels);
});
const between=gearLevels.slice(1).map((level,i)=>Math.round((level+gearLevels[i]!)/2)).filter(level=>level>12);
const tierLevels=[...new Set([...gearLevels,...between,75,100])].sort((a,b)=>a-b).map((level,i)=>({tier:i+1,level}));
const score=(role:string,item:{attack:number;defense:number;hp:number})=>role==='tank'
 ?item.defense*11+item.hp*.7+item.attack*6:item.attack*18+item.defense*4+item.hp*.3;
/** Party Event gear is what the event pays out, so the boss is tuned against parties that do not
 * have it yet. The "event gear" pass at the end switches it on to measure what it is worth. */
let eventGear=false;
function isEventGear(id:string){return id.startsWith('EQ2_PARTY_');}
function bestGear(classId:ClassId,level:number){
 const role=deriveRole(classId),out:[GearSlot,typeof EQ2_GEAR_ITEMS[number]][]=[];
 for(const slot of SLOTS){
  const options=EQ2_GEAR_ITEMS.filter(i=>(eventGear||!isEventGear(i.id))&&i.slot===slot&&i.requiredLevel<=level
   &&(!i.classRestriction||i.classRestriction===classId)
   &&(!i.classRestrictions||i.classRestrictions.includes(classId)));
  if(!options.length)continue;
  options.sort((a,b)=>b.equipmentTier-a.equipmentTier||score(role,b)-score(role,a)||a.id.localeCompare(b.id));
  out.push([slot,options[0]!]);
 }
 return out;
}
function buildState(classId:ClassId,level:number,profile:Profile,index:number):GameState{
 const state=createCharacter(newGame(0),classId,'Party Calibration');
 const char=state.character!;
 char.id='eq2-cal-'+classId+'-'+level+'-'+profile+'-'+index+(eventGear?'-event':'');
 char.xp=characterTotalXpAtLevel(level);char.level=level;
 const chosen=bestGear(classId,level);
 char.equipment=Object.fromEntries(chosen.map(([slot,item])=>[slot,item.id])) as typeof char.equipment;
 if(profile==='prepared'){
  char.equipmentInstanceIds={};
  const instances:CraftedGearInstance[]=[];
  for(const [slot,item] of chosen){
   const id='eq2cal:'+char.id+':'+slot;
   char.equipmentInstanceIds[slot]=id;
   instances.push({id,itemId:item.id,ownerCharacterId:char.id,rarity:'rare',quality:85,
    acquireSource:'craft',sourceReceiptKey:'eq2-cal:'+char.id+':'+slot,createdAtMs:1,
    enhancement:{rank:4,failures:0,gemIds:[]}});
  }
  state.account.craftedGearInstances=instances;
  const xp=classCombatSkillTotalXpAtLevel(Math.min(30,Math.max(5,Math.round(level/2))));
  char.classSkills=(char.classSkills??[]).map(s=>({...s,xp,level:classCombatSkillLevelFromXp(xp)}));
  const role=deriveRole(classId),companionId=role==='damage'?'UNIT_002':'UNIT_001';
  if(COMPANION_ROLE[companionId]!==role){
   char.equippedCombatCompanionId=companionId;
   state.account.unlockedCombatCompanionIds=[companionId];
   state.account.combatCompanionProgress={...state.account.combatCompanionProgress,
    [companionId]:{level:10,xp:0,ascensionTier:0,bondLevel:1,bondXp:0,bondTraitUnlocked:false}};
  }
 }
 return state;
}
const memo=new Map<string,FrozenPartyBossLoadout>();
function frozen(classId:ClassId,level:number,profile:Profile,index:number):FrozenPartyBossLoadout{
 const key=[classId,level,profile,index,eventGear].join(':');
 let hit=memo.get(key);
 if(!hit){
  const state=buildState(classId,level,profile,index);
  hit=freezeTrustedPartyEventLoadoutV4({accountId:'eq2-cal-account-'+index,serverLoadedState:state,
   serverGameVersion:71,expectedGameVersion:71,characterId:state.character!.id,
   eventStartsAtMs:now-1000,eventEndsAtMs:now-1000+week,nowMs:now}).frozen;
  memo.set(key,hit);
 }
 return hit;
}
const rosters:Record<string,(focus:ClassId,size:number)=>ClassId[]>={
 balanced:(focus,size)=>[focus,...(['WAYFINDER','DAWNKEEPER','IRONWARDEN','RAVAGER'] as ClassId[]).filter(x=>x!==focus)].slice(0,size),
 all_damage:(focus,size)=>[focus,...(['WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER'] as ClassId[]).filter(x=>x!==focus)].slice(0,size),
 no_healer:(focus,size)=>[focus,...(['IRONWARDEN','RAVAGER','WAYFINDER','BASTION'] as ClassId[]).filter(x=>x!==focus)].slice(0,size),
};
/** Full supplies: every required stage plus all three optional preparations. */
const fullOrders:VerifiedOrderProgress[]=[1,2,3].flatMap(stage=>[
 {stage,kind:'required',itemId:'CAL',quantity:1,donatedQuantity:1},
] as unknown as VerifiedOrderProgress[]).concat((['reinforced','provisions','specialist'] as const).map(preparation=>(
 {stage:2,kind:'optional',preparation,itemId:'CAL',quantity:1,donatedQuantity:1}) as unknown as VerifiedOrderProgress));
function clears(party:readonly FrozenPartyBossLoadout[],family:WeeklyPartyFamily,difficulty:WeeklyPartyDifficulty,
 seed:string,tuning:PartyEventBossTuning,orders:readonly VerifiedOrderProgress[]=[]):{cleared:number;fraction:number;ms:number[];reason:string}{
 const prep=deriveVerifiedPartyBossPreparation(orders);
 const players=party.map(x=>applyVerifiedPartyPreparation(structuredClone(x.actor),prep));
 const median=partyEventRosterMedianLevel(players.map(p=>p.level));
 let cleared=0,fraction=0,reason='cap';const ms:number[]=[];
 for(let tier=1;tier<=PARTY_EVENT_BOSS_MAX_TIERS;tier++){
  const enemy=partyEventTierBoss(family,players.length,median,tier,difficulty,tuning);
  const result=simulateCombat({seed:seed+':tier:'+tier,players,enemies:[enemy],maxDurationMs:PARTY_EVENT_BOSS_MAX_FIGHT_MS});
  ms.push(result.durationMs);
  if(!result.victory){reason=result.reason;fraction=1-Math.max(0,result.enemies[0]!.hp)/enemy.stats.maxHp;break;}
  cleared++;
 }
 return {cleared,fraction,ms,reason};
}
const stat=(xs:number[])=>({mean:xs.reduce((a,b)=>a+b,0)/Math.max(1,xs.length),min:Math.min(...xs),max:Math.max(...xs)});
const band=(cleared:number,fraction:number)=>Math.min(6,Math.floor((cleared+fraction)/2)+1);

console.log('TIER_LEVELS '+JSON.stringify(tierLevels));
// Custody and tamper rules, on real 2.0 copies. These run in every mode.
{
 const level=gearLevels[2]!,freezeArgs=(state:GameState,expected=71)=>({accountId:'eq2-cal-account-0',serverLoadedState:state,
  serverGameVersion:71,expectedGameVersion:expected,characterId:state.character!.id,
  eventStartsAtMs:now-1000,eventEndsAtMs:now-1000+week,nowMs:now});
 const denied=(fn:()=>unknown,code:string)=>{try{fn();}catch(e){return String(e).includes(code);}return false;};
 const state=buildState('IRONWARDEN',level,'prepared',0),before=JSON.stringify(state);
 const record=deriveOnlineCoopLoadout('eq2-cal-account-0',state,71);
 assert(JSON.stringify(state)===before,'deriving a loadout never modifies the save');
 assert(record.legalEquipment&&record.characterLevel===level,'legal kit at the verified level');
 const good=freezeTrustedPartyEventLoadoutV4(freezeArgs(state));
 assert(good.onlineLoadoutHash===onlineCoopLoadoutHash(record),'frozen source matches the co-op record');
 const plain=frozen('IRONWARDEN',level,'plain',0);
 assert(good.frozen.actor.stats.attackPower>plain.actor.stats.attackPower
  &&good.frozen.snapshotHash!==plain.snapshotHash,'quality, rarity and upgrades reach the frozen actor');
 const ringId=state.character!.equipmentInstanceIds!.ring!;
 // A Bank transfer keeps the original crafter on the receipt; custody, not provenance, authorizes the copy.
 const transferred=structuredClone(state);
 transferred.account.craftedGearInstances!.find(x=>x.id===ringId)!.ownerCharacterId='another-character';
 verifyPartyEventEquippedCopyOwnershipV4(transferred);
 const duplicated=structuredClone(state);
 duplicated.bank.stacks.push({itemId:duplicated.character!.equipment.ring!,instanceId:ringId,quantity:1});
 const missing=structuredClone(state);
 missing.account.craftedGearInstances=missing.account.craftedGearInstances!.filter(x=>x.id!==ringId);
 const mismatched=structuredClone(state);
 mismatched.account.craftedGearInstances!.find(x=>x.id===ringId)!.itemId='invalid-copy-item';
 for(const [name,bad] of [['duplicated in Bank',duplicated],['missing receipt',missing],['mismatched receipt',mismatched]] as const)
  assert(denied(()=>freezeTrustedPartyEventLoadoutV4(freezeArgs(bad)),'party_event_equipment_copy_not_owned'),name+' must never freeze');
 const twice=structuredClone(state),slots=Object.keys(twice.character!.equipment) as GearSlot[];
 twice.character!.equipment[slots[1]!]=twice.character!.equipment[slots[0]!];
 twice.character!.equipmentInstanceIds![slots[1]!]=twice.character!.equipmentInstanceIds![slots[0]!];
 assert(denied(()=>verifyPartyEventEquippedCopyOwnershipV4(twice),'party_event_duplicate_equipped_copy'),'one copy cannot fill two slots');
 const overLevel=structuredClone(state);
 overLevel.character!.level=100;overLevel.character!.xp=characterTotalXpAtLevel(1);
 assert(denied(()=>verifyPartyEventEquippedCopyOwnershipV4(overLevel),'party_event_equipment_level_locked'),'gear gates use the XP-derived level');
 assert(denied(()=>freezeTrustedPartyEventLoadoutV4(freezeArgs(state,70)),'party_event_game_version_mismatch'),'a stale revision fails');
 const forged=structuredClone(good.frozen);forged.actor.stats.attackPower*=100;
 assert(denied(()=>resolvePartyEventDayEightBoss({eventId:'eq2-tamper',family:'broken_caravan',difficulty:'standard',seed:1,
  eventStartsAtMs:now-1000,eventEndsAtMs:now-1000+week,nowMs:now-1000+week+PARTY_EVENT_BOSS_SETTLEMENT_GRACE_MS,
  frozen:[forged,frozen('WAYFINDER',level,'plain',1)],orders:[]}),'party_boss_invalid_frozen_loadout'),'a tampered frozen actor fails the hash');
 console.log('CUSTODY PASS');
}
// Settlement parity: the harness loop must agree with the real resolver.
for(const [i,pc] of ([['IRONWARDEN',1,'plain',2],['STONECALLER',3,'prepared',4],['HEXWEAVER',5,'prepared',3]] as const).entries()){
 const level=tierLevels[pc[1]-1]!.level,family=families[i%families.length]!;
 const party=rosters.balanced!(pc[0],pc[3]).map((c,index)=>frozen(c,level,pc[2],index));
 const real=resolvePartyEventDayEightBoss({eventId:'eq2-parity:'+i,family,difficulty:'standard',seed:9000+i,
  eventStartsAtMs:now-1000,eventEndsAtMs:now-1000+week,nowMs:now-1000+week+PARTY_EVENT_BOSS_SETTLEMENT_GRACE_MS,frozen:party,orders:[]});
 const mine=clears(party,family,'standard','eq2-parity:'+i+':'+(9000+i),PARTY_EVENT_BOSS_TUNING);
 assert(real.tiersCleared===mine.cleared,'harness/resolver parity '+i+': '+real.tiersCleared+' vs '+mine.cleared);
 assert(real.rewardBand===band(mine.cleared,mine.fraction),'reward band parity '+i);
}
console.log('PARITY PASS');

const candidates:Record<string,PartyEventBossTuning>={current:PARTY_EVENT_BOSS_TUNING};
if(process.env.CANDIDATES){
 for(const [name,t] of Object.entries(JSON.parse(process.env.CANDIDATES) as Record<string,Partial<PartyEventBossTuning>>))
  candidates[name]={...PARTY_EVENT_BOSS_TUNING,...t,growth:{...PARTY_EVENT_BOSS_TUNING.growth,...t.growth},
   difficulty:{...PARTY_EVENT_BOSS_TUNING.difficulty,...t.difficulty}};
}
/**
 * FIT=1: solve the level curve. For each cohort, find the tier 1 boss a
 * baseline party (neutral gear, untrained, no companion, no supplies) carries
 * to TARGET tiers on Standard, then report what better gear and supplies buy
 * on that curve. Prints a curve to paste into PARTY_EVENT_BOSS_TUNING.
 */
if(process.env.FIT==='1'){
 const [gh,ga,gd]=(process.env.GROWTH??'1.2,1.1,1.07').split(',').map(Number) as [number,number,number];
 const target=Number(process.env.TARGET??'4.5'),attackShare=Number(process.env.ATTACK_SHARE??'0.5');
 const lastGearLevel=Math.max(...gearLevels);
 // Defense stops rising once gear does, so boss HP stays monotonic in level.
 const linear=(level:number)=>({hpPerMember:5400*level/25,attack:355*level/25,defense:520*Math.min(level,lastGearLevel)/25});
 const tuningAt=(level:number,m:number):PartyEventBossTuning=>{
  const b=linear(level),anchor={level,hpPerMember:b.hpPerMember*m,attack:b.attack*Math.pow(m,attackShare),defense:b.defense};
  return {...PARTY_EVENT_BOSS_TUNING,growth:{hp:gh,attack:ga,defense:gd},
   levelCurve:[{...anchor,level:level-1},anchor,{...anchor,level:level+1}]};
 };
 const measure=(level:number,profile:'plain'|'prepared'|'supplied',tuning:PartyEventBossTuning,difficulty:WeeklyPartyDifficulty='standard')=>{
  const xs:number[]=[];let wipes=0,n=0;const bySize:Record<number,number[]>={2:[],3:[],4:[]};let worst={v:99,who:''};
  for(const size of [2,3,4])for(let c=0;c<classes.length;c++){
   const party=rosters.balanced!(classes[c]!,size).map((id,index)=>frozen(id,level,profile==='plain'?'plain':'prepared',index));
   const r=clears(party,families[(c+size)%families.length]!,difficulty,['fit',level,size,c].join(':'),tuning,profile==='supplied'?fullOrders:[]);
   xs.push(r.cleared+r.fraction);n++;if(r.reason==='wipe')wipes++;
   bySize[size]!.push(r.cleared+r.fraction);
   if(r.cleared+r.fraction<worst.v)worst={v:r.cleared+r.fraction,who:rosters.balanced!(classes[c]!,size).join('+')+':'+r.reason};
  }
  return {...stat(xs),wipePct:Math.round(100*wipes/n),sizes:[2,3,4].map(k=>stat(bySize[k]!).mean.toFixed(2)).join('/'),worst:worst.who};
 };
 const curve:{level:number;hpPerMember:number;attack:number;defense:number}[]=[];
 console.log('FIT growth='+[gh,ga,gd]+' target='+target+' attackShare='+attackShare);
 console.log('level,multiplier,plain,plainMin,plainMax,plainWipe%,prepared,supplied,veteranPlain,heroicPlain,heroicSupplied,plainBySize,weakest');
 for(const {level} of tierLevels){
  let lo=.2,hi=60;
  for(let i=0;i<14;i++){const mid=Math.sqrt(lo*hi);if(measure(level,'plain',tuningAt(level,mid)).mean>target)lo=mid;else hi=mid;}
  const m=Math.sqrt(lo*hi),t=tuningAt(level,m),p=measure(level,'plain',t);
  const a=t.levelCurve[1]!;
  curve.push({level,hpPerMember:Math.round(a.hpPerMember),attack:Math.round(a.attack),defense:Math.round(a.defense)});
  console.log([level,m.toFixed(2),p.mean.toFixed(2),p.min.toFixed(1),p.max.toFixed(1),p.wipePct,
   measure(level,'prepared',t).mean.toFixed(2),measure(level,'supplied',t).mean.toFixed(2),
   measure(level,'plain',t,'veteran').mean.toFixed(2),measure(level,'plain',t,'heroic').mean.toFixed(2),
   measure(level,'supplied',t,'heroic').mean.toFixed(2),p.sizes,p.worst].join(','));
 }
 console.log('CURVE '+JSON.stringify(curve));
 process.exit(0);
}
const only=process.env.ONLY?.split(',');
type Row={name:string;profile:string;tier:number;size:number;difficulty:string;roster:string;family:string;focus:string;cleared:number;band:number;reason:string;firstMs:number};
for(const [name,tuning] of Object.entries(candidates)){
 if(only&&!only.includes(name))continue;
 const rows:Row[]=[];
 for(const profile of ['plain','prepared','supplied'] as const){
  for(const {tier,level} of tierLevels){
   for(const size of [2,3,4]){
    for(const difficulty of difficulties){
     for(const rosterName of profile==='plain'?Object.keys(rosters):['balanced']){
      for(let c=0;c<classes.length;c++){
       const family=families[(c+size+tier)%families.length]!;
       const gear:Profile=profile==='plain'?'plain':'prepared';
       const party=rosters[rosterName]!(classes[c]!,size).map((id,index)=>frozen(id,level,gear,index));
       const r=clears(party,family,difficulty,['eq2',name,profile,tier,size,difficulty,rosterName,c].join(':'),
        tuning,profile==='supplied'?fullOrders:[]);
       rows.push({name,profile,tier,size,difficulty,roster:rosterName,family,focus:classes[c]!,cleared:r.cleared,band:band(r.cleared,r.fraction),reason:r.reason,firstMs:r.ms[0]!});
      }
     }
    }
   }
  }
 }
 // What the event's own gear is worth: prepared, balanced Standard parties wearing every Party Event
 // piece their level allows, against the same parties without it.
 const geared:number[]=[],ungeared:number[]=[];
 for(const on of [false,true]){
  eventGear=on;
  for(const {tier,level} of tierLevels)for(const size of [2,3,4])for(let c=0;c<classes.length;c++){
   const party=rosters.balanced!(classes[c]!,size).map((id,index)=>frozen(id,level,'prepared',index));
   const r=clears(party,families[(c+size+tier)%families.length]!,'standard',['eq2',name,'event-gear',tier,size,c].join(':'),tuning,[]);
   (on?geared:ungeared).push(r.cleared+r.fraction);
  }
 }
 eventGear=false;
 const meanOf=(values:number[])=>values.reduce((a,b)=>a+b,0)/values.length;
 const eventGearGain=meanOf(geared)-meanOf(ungeared),eventGearCap=geared.filter(v=>v>=12).length/geared.length;
 const pick=(f:(r:Row)=>boolean)=>rows.filter(f);
 console.log('\n== '+name+' '+JSON.stringify(tuning));
 console.log('EVENT_GEAR(prepared balanced standard) without '+meanOf(ungeared).toFixed(2)+' with '+meanOf(geared).toFixed(2)+' gain +'+eventGearGain.toFixed(2)+' cap12 '+(100*eventGearCap).toFixed(1)+'%');
 console.log('profile,gearTier,size,difficulty,meanCleared,min,max,tier1Pct,meanBand,cap12');
 for(const profile of ['plain','prepared','supplied'])for(const {tier} of tierLevels)for(const size of [2,3,4])for(const difficulty of difficulties){
  const sel=pick(r=>r.profile===profile&&r.tier===tier&&r.size===size&&r.difficulty===difficulty&&r.roster==='balanced');
  const s=stat(sel.map(r=>r.cleared));
  console.log([profile,'T'+tier,size,difficulty,s.mean.toFixed(2),s.min,s.max,
   (100*sel.filter(r=>r.cleared>=1).length/sel.length).toFixed(0),stat(sel.map(r=>r.band)).mean.toFixed(2),
   sel.filter(r=>r.cleared===12).length].join(','));
 }
 const by=(key:keyof Row,f:(r:Row)=>boolean)=>Object.fromEntries([...new Set(rows.map(r=>String(r[key])))].map(v=>
  [v,Number(stat(pick(r=>String(r[key])===v&&f(r)).map(r=>r.cleared)).mean.toFixed(2))]));
 console.log('BY_FAMILY(plain balanced) '+JSON.stringify(by('family',r=>r.profile==='plain'&&r.roster==='balanced')));
 console.log('BY_FOCUS(plain balanced) '+JSON.stringify(by('focus',r=>r.profile==='plain'&&r.roster==='balanced')));
 console.log('BY_ROSTER(plain) '+JSON.stringify(by('roster',r=>r.profile==='plain')));
 console.log('BY_SIZE(plain balanced) '+JSON.stringify(by('size',r=>r.profile==='plain'&&r.roster==='balanced')));
 console.log('BY_DIFFICULTY(plain balanced) '+JSON.stringify(by('difficulty',r=>r.profile==='plain'&&r.roster==='balanced')));
 console.log('STOPPED_BY '+JSON.stringify(Object.fromEntries(['wipe','timeout','cap'].map(k=>[k,rows.filter(r=>r.reason===k).length]))));
 console.log('TIER1_SECONDS(plain standard) '+JSON.stringify(stat(pick(r=>r.profile==='plain'&&r.difficulty==='standard').map(r=>r.firstMs/1000))));
 console.log('BY_PROFILE(balanced) '+JSON.stringify(by('profile',r=>r.roster==='balanced')));

 const weakest=pick(r=>r.profile==='plain'&&r.difficulty==='standard').sort((a,b)=>a.cleared-b.cleared).slice(0,8);
 console.log('WEAKEST(plain standard) '+weakest.map(r=>'L'+tierLevels[r.tier-1]!.level+' '+r.size+'p '+r.roster+' '+r.focus+' '+r.family+' '+r.cleared+' '+r.reason).join(' | '));
 if(check&&name==='current'){
  const standardPlain=pick(r=>r.profile==='plain'&&r.difficulty==='standard');
  assert(standardPlain.every(r=>r.cleared>=1),'every plain Standard party clears tier 1');
  const capped=pick(r=>r.cleared===12).length/rows.length;
  assert(capped<=.02,'at most 2% of parties reach the tier 12 cap, got '+(100*capped).toFixed(1)+'%');
  const fam=Object.values(by('family',r=>r.profile==='plain'&&r.roster==='balanced'));
  assert(Math.max(...fam)-Math.min(...fam)<=1.5,'families within 1.5 tiers of each other');
  const sizes=Object.values(by('size',r=>r.profile==='plain'&&r.roster==='balanced'));
  assert(Math.max(...sizes)-Math.min(...sizes)<=1.5,'party sizes within 1.5 tiers of each other');
  const ros=Object.values(by('roster',r=>r.profile==='plain'));
  assert(Math.max(...ros)-Math.min(...ros)<=2,'roster shapes within two tiers of each other');
  const prof=by('profile',r=>r.roster==='balanced');
  assert(prof.prepared!>prof.plain!+.75,'better gear and training must buy most of a tier');
  assert(prof.supplied!>prof.prepared!+.4,'full supplies must visibly help');
  const diff=by('difficulty',r=>r.profile==='plain'&&r.roster==='balanced');
  assert(diff.standard!>diff.veteran!&&diff.veteran!>diff.heroic!,'difficulty must order results');
  assert(eventGearGain>=.15,'Party Event gear must be a real upgrade, got +'+eventGearGain.toFixed(2)+' tiers');
  assert(eventGearGain<=1.25,'Party Event gear must not trivialise the finale, got +'+eventGearGain.toFixed(2)+' tiers');
  assert(eventGearCap<=.02,'event-geared parties must not sit at the tier 12 cap');
  console.log('BALANCE TARGETS PASS');
 }
}
