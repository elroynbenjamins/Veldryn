import {assert} from './test-assert';
import {CLASSES} from '../src/content/classes';
import {EQ2_GEAR_ITEMS} from '../src/content/equipment-v2-items';
import {LAUNCH_PIECES_V2} from '../src/content/equipment-v2-launch-preview.generated';
import {effectiveStats,previewSandTyrantBattle,sandTyrantGearReadiness,sandTyrantPlayerSnapshot} from '../src/core/game';
import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../src/core/regional-combat-fixtures';
import {characterTotalXpAtLevel} from '../src/core/progression';
import {SAND_TYRANT_ENCOUNTER} from '../src/core/story-boss';
import type {ClassId,GameState} from '../src/core/types';

// The Sand Tyrant closes Sunscar at level 45 in tier-4 Equipment 2.0 gear.
const LEVEL=45,SEEDS=48;
const sunscar=REGIONAL_COMBAT_FIXTURES.find(row=>row.regionId==='SUNSCAR')!;
const pieceRole=new Map(LAUNCH_PIECES_V2.map(piece=>[piece[0] as string,String(piece[4])]));
// A full Equipment 2.0 outfit of one tier: the class weapon (and offhand, when the
// class has one) plus role armour, preferring the role's largest set.
function eq2Outfit(classId:ClassId,role:string,tier:number){
 const usable=EQ2_GEAR_ITEMS.filter(item=>item.equipmentTier===tier&&item.requiredLevel<=LEVEL&&(item.classRestriction===classId||(!item.classRestriction&&pieceRole.get(item.id)===role.toLowerCase())));
 const bySet=new Map<string,typeof usable>();
 for(const item of usable){const key=item.equipmentSetId??'';bySet.set(key,[...(bySet.get(key)??[]),item]);}
 const sets=[...bySet.entries()].filter(([key])=>key).sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
 const outfit:Record<string,string>={};
 for(const [,items] of [...sets,['',bySet.get('')??[]] as [string,typeof usable]])for(const item of items)if(!outfit[item.slot])outfit[item.slot]=item.id;
 return outfit;
}
// Ordinary Forge copies: common rarity, average stat roll, the given quality.
function wear(base:GameState,equipment:Record<string,string>,quality:number):GameState{
 const c={...base.character!,level:LEVEL,xp:characterTotalXpAtLevel(LEVEL),equipment},ids:Record<string,string>={};
 const instances=Object.entries(equipment).map(([slot,itemId])=>{const id=`fixture:${c.id}:${slot}`;ids[slot]=id;
  return {id,itemId,ownerCharacterId:c.id,rarity:'common',quality,statRoll:.5,acquireSource:'craft',sourceReceiptKey:id,createdAtMs:1,enhancement:{rank:0,failures:0,gemIds:[]}};});
 const next={...base,account:{...base.account,craftedGearInstances:instances},character:{...c,equipmentInstanceIds:ids}} as unknown as GameState;
 next.character!.currentHp=effectiveStats(next).hp;
 return next;
}
const report:Record<string,Record<string,number>>={};
let q50Total=0;
for(const cls of CLASSES){
 const label=cls.id,base=regionalCombatFixture(sunscar,'prepared',cls.id);
 const t4=eq2Outfit(cls.id,cls.role,4),t3=eq2Outfit(cls.id,cls.role,3);
 assert.ok(Object.keys(t4).length>=9&&Object.keys(t3).length>=9,label+' has a full Equipment 2.0 outfit at T4 and T3');
 const q50=wear(base,t4,50),q25=wear(base,t4,25),t3q50=wear(base,t3,50),t3q60=wear(base,t3,60);
 // The tier check reads Equipment 2.0 tiers and accessories, and never counts the
 // empty offhand of a two-handed class as missing gear.
 assert.equal(sandTyrantGearReadiness(q50).tierGap,0,label+' full T4 Equipment 2.0 gear has no tier gap');
 // One tier short on every piece: 1.0 with an offhand, 0.9 for two-handed classes.
 const t3Gap=sandTyrantGearReadiness(t3q50).tierGap;
 assert.ok(t3Gap>=.9-1e-9&&t3Gap<=1+1e-9,label+' full T3 gear is one tier short, got '+t3Gap);
 assert.ok(sandTyrantGearReadiness({...q50,character:{...q50.character!,equipment:{weapon:t4.weapon}}} as GameState).tierGap>3,label+' one T4 item does not bypass readiness');
 const wins=(state:GameState)=>Array.from({length:SEEDS},(_,i)=>previewSandTyrantBattle(state,`sand-tyrant:${cls.id}:${i+1}`)).filter(b=>b.won).length*12/SEEDS;
 const q50Wins=wins(q50),q25Wins=wins(q25),t3Wins=Math.max(wins(t3q50),wins(t3q60));
 // Win-rate targets (no tonic): common Q50 T4 ~10/12 (9-11 per class),
 // common Q25 T4 6-8/12, common T3 0/12.
 assert.ok(q50Wins>=9&&q50Wins<=11,label+' common Q50 T4 wins 9-11 of 12, got '+q50Wins);
 assert.ok(q25Wins>=6&&q25Wins<=8,label+' common Q25 T4 wins 6-8 of 12, got '+q25Wins);
 assert.equal(t3Wins,0,label+' common T3 gear must lose every fight');
 q50Total+=q50Wins;
 const battle=previewSandTyrantBattle(q50,`sand-tyrant:${cls.id}:1`);
 assert.equal(battle.bossId,'BOSS_002');assert.equal(battle.bossName,'The Sand Tyrant');
 assert.equal(battle.bossMaxHp,SAND_TYRANT_ENCOUNTER.hp);
 assert.ok(battle.durationMs<=100_000,label+' fight is bounded');
 assert.equal(battle.foodConsumed,0);assert.equal(battle.potionConsumed,0);
 assert.ok(battle.events.every(e=>e.type!=='heal'),label+' no potion heals in the timeline');
 assert.equal(JSON.stringify(previewSandTyrantBattle(q50,`sand-tyrant:${cls.id}:1`)),JSON.stringify(battle),label+' same seed replays the same fight');
 // The fight starts at full health whatever the character's current HP.
 const hurt={...q50,character:{...q50.character!,currentHp:1}} as GameState;
 assert.equal(sandTyrantPlayerSnapshot(hurt).currentHp,sandTyrantPlayerSnapshot(hurt).maxHp,label+' starts at full health');
 report[label]={q50Wins,q25Wins,t3Wins,pressure:SAND_TYRANT_ENCOUNTER.pressure[cls.id]};
}
assert.ok(q50Total/CLASSES.length>=9.5&&q50Total/CLASSES.length<=10.75,'Average common Q50 T4 across classes is about 10/12, got '+(q50Total/CLASSES.length).toFixed(2));
console.log('PASS Sand Tyrant on the 2.0 boss engine: Equipment 2.0 common Q50 T4 ~10/12, Q25 6-8/12, T3 0/12');
console.log(JSON.stringify(report));
