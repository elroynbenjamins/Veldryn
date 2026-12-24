import {assert} from './test-assert';
import {CLASSES} from '../src/content/classes';
import {effectiveStats,previewFallenKnightBattle} from '../src/core/game';
import {activeEquipmentBuildStats} from '../src/core/equipment-set-runtime';
import {equipmentBonusRange} from '../src/core/equipment-bonus-rolls';
import {weaponBonusRange} from '../src/core/weapon-bonus-rolls';

import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../src/core/regional-combat-fixtures';
import {characterTotalXpAtLevel} from '../src/core/progression';
import {itemDef} from '../src/content/items';
import type {GameState,GearSlot} from '../src/core/types';

// Specialization cap: a build that rolls maximum Ability Damage on every slot
// against the Fallen Knight. Ability Damage only scales the class-skill share of
// output and the total is capped at +50%, so the boss gets at most
// share x 50% easier, and the common Q50 T2 boss tuning stays meaningful.
const road=REGIONAL_COMBAT_FIXTURES.find(row=>row.regionId==='KINGS_ROAD')!;
const nowMs=Date.UTC(2026,10,3,12,0,0);
const seeds=Array.from({length:8},(_,i)=>nowMs+(i+1)*61003);

function build(classId:string,abilityStack:boolean,rarity:'common'|'mythic'):GameState{
 const base=regionalCombatFixture(road,'prepared',classId as never);
 const c={...base.character!,level:25,xp:characterTotalXpAtLevel(25)},ids:Record<string,string>={};
 const instances=Object.entries(c.equipment).filter(([,itemId])=>itemId).map(([slot,itemId])=>{
  const id=`cap:${slot}`;ids[slot]=id;
  const item=itemDef(itemId!),tier=Number(/^T([1-9])_/.exec(item.equipmentSetId??'')?.[1]??item.equipmentTier??2);
  const instance:Record<string,unknown>={id,itemId,ownerCharacterId:c.id,rarity,quality:50,statRoll:.5,acquireSource:'craft',sourceReceiptKey:id,createdAtMs:1,enhancement:{rank:0,failures:0,gemIds:[]}};
  if(abilityStack){
   if(slot==='weapon'){
    const range=weaponBonusRange(tier,'abilityDamage',8,rarity),second=weaponBonusRange(tier,'healingPower',8,rarity);
    if(range)instance.weaponBonuses=[{stat:'abilityDamage',basisPoints:range[1]},...(rarity==='mythic'&&second?[{stat:'healingPower',basisPoints:second[1]}]:[])],instance.weaponBonusRollVersion=8;
   }else{
    const range=equipmentBonusRange(tier,'abilityDamage',slot as GearSlot,rarity,7),second=equipmentBonusRange(tier,'healingPower',slot as GearSlot,rarity,7);
    if(range)instance.equipmentBonuses=[{stat:'abilityDamage',basisPoints:range[1]},...(rarity==='mythic'&&second?[{stat:'healingPower',basisPoints:second[1]}]:[])],instance.equipmentBonusRollVersion=7;
   }
  }
  return instance;
 });
 const state={...base,account:{...base.account,craftedGearInstances:instances},character:{...c,equipmentInstanceIds:ids}} as unknown as GameState;
 state.character!.currentHp=effectiveStats(state).hp;
 state.inventory.stacks=[];
 return state;
}

const report:Record<string,unknown>={};
for(const cls of CLASSES){
 const plain=build(cls.id,false,'mythic'),stacked=build(cls.id,true,'mythic');
 const ad=activeEquipmentBuildStats(stacked).abilityDamage;
 // An old set can author some Ability Power (as Potency, 11% at most here) before any roll; measure what rolls add on top.
 const plainAd=activeEquipmentBuildStats(plain).abilityDamage,gain=(1+ad)/(1+plainAd)-1;
 assert.ok(plainAd<=.12,`Set Ability Power alone stays small, got ${plainAd}: ${cls.id}`);
 assert.ok(ad>0&&ad<=.5,`Max Ability Damage stack must be positive and capped at 50%, got ${ad}: ${cls.id}`);
 // Fights end on boss death in phase-gated steps, so compare per landed hit over all
 // seeds: skill strikes gain at most the stack, plain strikes nothing. Total output
 // then rises by at most (skill share) x stack.
 // A skill strike rides on the plain strike just before it (same crit and variance),
 // so skill/plain per pair isolates Ability Damage from crit and seed noise.
 const t={plainMs:0,stackedMs:0,plainWins:0,stackedWins:0,skillA:0,hitA:0,ratioA:0,ratioB:0,nA:0,nB:0};
 for(const seed of seeds){
  const a=previewFallenKnightBattle(plain,seed,'story'),b=previewFallenKnightBattle(stacked,seed,'story');
  t.plainMs+=a.durationMs;t.stackedMs+=b.durationMs;t.plainWins+=a.won?1:0;t.stackedWins+=b.won?1:0;
  // Rematch mode has no story phase gates, which would clamp hits near each gate.
  const ra=previewFallenKnightBattle(plain,seed,'rematch'),rb=previewFallenKnightBattle(stacked,seed,'rematch');
  for(const [r,k] of [[ra,'A'],[rb,'B']] as const){
   const hits=r.events.filter(e=>e.type==='player_hit');
   hits.forEach((e,i)=>{
    if(k==='A'){if(e.skillKind==='damage')t.skillA+=e.amount??0;else t.hitA+=e.amount??0;}
    const prev=hits[i-1];
    if(e.skillKind!=='damage'||!prev||prev.skillKind||prev.atMs!==e.atMs-1||e===hits[hits.length-1])return;
    t[`ratio${k}`]+=(e.amount??0)/Math.max(1,prev.amount??0);t[`n${k}`]++;
   });
  }
 }
 const skillGain=(t.ratioB/t.nB)/(t.ratioA/t.nA)-1;
 const share=t.skillA/(t.skillA+t.hitA);
 assert.ok(skillGain>gain-.03&&skillGain<=gain+.02,`Skill strikes gain at most the capped stack: ${skillGain.toFixed(3)} vs ${gain.toFixed(3)}: ${cls.id}`);
 assert.ok(share*.5<=.22,`Even a 50% stack is worth at most 22% of boss output (skill share ${share.toFixed(3)}): ${cls.id}`);
 assert.ok(t.stackedWins>=t.plainWins&&t.stackedMs<=t.plainMs*1.03,'Ability Damage never makes the boss harder: '+cls.id);
 report[cls.id]={abilityDamage:+ad.toFixed(3),skillShare:+share.toFixed(3),worthOfStack:+(share*ad).toFixed(3),plainWins:t.plainWins,stackedWins:t.stackedWins,secPlain:Math.round(t.plainMs/seeds.length/1000),secStacked:Math.round(t.stackedMs/seeds.length/1000)};
}
console.log('FALLEN_KNIGHT_ABILITY_POWER_CAP '+JSON.stringify(report));
console.log('PASS max Ability Damage builds stay within skill share x 50% against the Fallen Knight');
