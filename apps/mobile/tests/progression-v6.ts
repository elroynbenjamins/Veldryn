import {GATHERING,RECIPES} from '../src/content/skills';
import {MONSTERS} from '../src/content/monsters';
import {characterXpForNextLevel,skillXpForNextLevel,XP_SCALING} from '../src/core/progression';
import {migrateSave} from '../src/core/save-migrations';
import {newGame} from '../src/core/game';
if(characterXpForNextLevel(1)!==(90+35)*XP_SCALING.character||XP_SCALING.character!==8)throw new Error('Character XP scaling missing');
if(skillXpForNextLevel(1)!==(90+35)*XP_SCALING.skill||XP_SCALING.skill!==1.6)throw new Error('Skill XP scaling missing');
if(MONSTERS.find(m=>m.id==='MOSS_RAT')!.secondsPerKill!==14)throw new Error('Current combat action pacing missing');
if(GATHERING.find(g=>g.id==='COPPER_VEIN')!.seconds!==30)throw new Error('Gathering pacing missing');
// Copper novice gear is retired; Copper now goes through the refined-ingot recipe.
if(RECIPES.some(r=>r.id==='SMITH_COPPER_BLADE'))throw new Error('Retired novice gear must stay retired');
if(RECIPES.find(r=>r.id==='SMELT_COPPER_INGOT')!.inputs.find(i=>i.itemId==='COPPER_ORE')!.quantity!==10)throw new Error('Smelting material cost missing');
const old={...newGame(0),version:5,account:undefined,settings:{numberMode:'abbreviated',reduceMotion:false,textScale:1,autoEatThresholdPct:40,stopCombatWhenOutOfFood:true}};
const migrated=migrateSave(old);
if(migrated.version!==6||migrated.settings.language!=='en'||migrated.account.createdCharacterCount!==1)throw new Error('v5 migration failed');
console.log('PASS: v6 pacing, requirements, language and account migration');
