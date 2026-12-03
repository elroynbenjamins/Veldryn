import './combat-launch-scope-test';
import {COMBAT_LEVEL_CAP_V2,combatTotalXpForLevelV2,combatXpForNextLevelV2,combatLevelFromXpV2,combatXpProgressV2,previewCombatXpMigrationV2} from '../combat-xp-curve';
import {projectXpDerivedCharacterProgressionV2,overallTotalXpForLevelV2,professionTotalXpForLevelV2} from '../character-progression';
const eq=(a:unknown,b:unknown,label:string)=>{if(a!==b)throw Error(label+': expected '+String(b)+' got '+String(a));};
const fails=(f:()=>unknown)=>{let threw=false;try{f()}catch{threw=true}if(!threw)throw Error('invalid input accepted');};
const old=(l:number)=>Math.floor(90*Math.pow(l,1.65)+l*35)*8;
const oldFloor=(l:number)=>Array.from({length:l-1},(_,i)=>old(i+1)).reduce((a,b)=>a+b,0);
eq(oldFloor(40),4842232,'legacy anchor');
eq(combatTotalXpForLevelV2(30),oldFloor(40),'exact anchor');
eq(COMBAT_LEVEL_CAP_V2,60,'launch cap');
for(let l=1;l<=COMBAT_LEVEL_CAP_V2;l++){
 const xp=combatTotalXpForLevelV2(l);
 eq(combatLevelFromXpV2(xp),l,'exact floor '+l);
 if(l>1)eq(combatLevelFromXpV2(xp-1),l-1,'below floor '+l);
 if(l<=10)eq(xp,oldFloor(l),'unchanged early floor');
 if(l<COMBAT_LEVEL_CAP_V2){
  eq(combatXpForNextLevelV2(l),combatTotalXpForLevelV2(l+1)-xp,'increment consistency');
  if(combatXpForNextLevelV2(l)<old(l))throw Error('reduced old XP cost');
  if(l>1&&combatXpForNextLevelV2(l)<combatXpForNextLevelV2(l-1))throw Error('nonmonotonic cost');
  const progress=combatXpProgressV2(xp+Math.floor(combatXpForNextLevelV2(l)/2));
  eq(progress.level,l,'within level');eq(progress.need,combatXpForNextLevelV2(l),'meter need');
 }
}
for(const [oldLevel,newLevel] of [[15,14],[20,17],[25,21],[30,24],[35,27],[40,30],[50,35],[55,37],[60,40],[75,47]]){
 const xp=oldFloor(oldLevel),p=previewCombatXpMigrationV2(oldLevel,xp);
 eq(p.level,newLevel,'legacy conversion '+oldLevel);eq(p.xp,xp,'unchanged XP');eq(p.requiresSavedLevelReconciliation,false,'consistent source');
}
const capXp=combatTotalXpForLevelV2(60);
for(const xp of [capXp,capXp+1,Number.MAX_SAFE_INTEGER]){
 const p=combatXpProgressV2(xp);eq(p.level,60,'cap level');eq(p.maxed,true,'maxed');eq(p.current,0,'no fictional level 61 meter');eq(p.need,0,'no next level');eq(p.xp,xp,'lifetime XP retained');
}
eq(combatXpForNextLevelV2(60),0,'cap next cost');
const legacyCap=previewCombatXpMigrationV2(100,oldFloor(100));
eq(legacyCap.legacyXpLevel,100,'legacy cap independently validated');eq(legacyCap.requiresSavedLevelReconciliation,false,'legacy level 100 valid');eq(legacyCap.xp,oldFloor(100),'old cap XP unchanged');
for(const x of [-1,NaN,Infinity,1.5,Number.MAX_SAFE_INTEGER+1])fails(()=>combatLevelFromXpV2(x));
for(const l of [0,61,75,100,101,NaN,1.5])fails(()=>combatTotalXpForLevelV2(l));
const independent=projectXpDerivedCharacterProgressionV2({combatLifetimeXp:4842232,overallCharacterXp:overallTotalXpForLevelV2(60),professionXp:{smithing:professionTotalXpForLevelV2(96)}});
eq(independent.combatLevel,30,'XP derived combat');eq(independent.overallCharacterLevel,60,'overall independent');eq(independent.professionLevels.smithing,96,'profession independent');
console.log('PASS: hidden Combat 2.0 XP anchors, all 60 launch boundaries, migration and independent careers');

