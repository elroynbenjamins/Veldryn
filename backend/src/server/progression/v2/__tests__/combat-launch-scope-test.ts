import {SUNSCAR_STORY_BOSS_V2,mayEnterFrostmarchLaunchV2,COMBAT_REGION_RANGES_V2,ASHLANDS_EXPANSION_V2,isCombatTierLaunchEligibleV2,FINAL_STORY_BOSS_V2,FROSTMARCH_LAUNCH_STORY_V2,mayEnterOrdinaryCombatContentV2,projectFrostmarchLaunchStoryV2} from '../combat-launch-scope';
const eq=(a:unknown,b:unknown,l:string)=>{if(a!==b)throw Error(l+': expected '+String(b)+' got '+String(a))};
eq(JSON.stringify(COMBAT_REGION_RANGES_V2),JSON.stringify([{id:'ASTERFALL',min:1,max:25},{id:'SUNSCAR',min:26,max:45},{id:'FROSTMARCH',min:45,max:60}]),'launch ranges');
eq(FINAL_STORY_BOSS_V2.requiredCombatLevel,60,'final boss reachable at cap');
eq(ASHLANDS_EXPANSION_V2.min,60,'expansion entry');eq(ASHLANDS_EXPANSION_V2.max,75,'expansion end');eq(ASHLANDS_EXPANSION_V2.tier,6,'future tier');eq(ASHLANDS_EXPANSION_V2.releaseEnabled,false,'future only');
for(const tier of [1,2,3,4,5,6,7,8,9])eq(isCombatTierLaunchEligibleV2('FROSTMARCH',tier),tier===5,'Frostmarch only T5');
eq(isCombatTierLaunchEligibleV2('ASHLANDS',6),false,'T6 deferred');eq(isCombatTierLaunchEligibleV2('constructor',5),false,'unknown region rejected');
eq(mayEnterOrdinaryCombatContentV2('FROSTMARCH',57,60),true,'reachable ordinary content');
eq(mayEnterOrdinaryCombatContentV2('FROSTMARCH',1,44),false,'region minimum cannot be bypassed');
eq(SUNSCAR_STORY_BOSS_V2.targetCombatLevel,45,'Sand Tyrant level');eq(SUNSCAR_STORY_BOSS_V2.preparationTier,4,'T4 boss');
eq(mayEnterFrostmarchLaunchV2(45,true),true,'shared level 45 transition');eq(mayEnterFrostmarchLaunchV2(45,false),false,'level alone cannot unlock');eq(mayEnterFrostmarchLaunchV2(44,true),false,'early clear cannot bypass level gate');
eq(mayEnterOrdinaryCombatContentV2('FROSTMARCH',63,60),false,'higher ordinary content deferred');
eq(mayEnterOrdinaryCombatContentV2('ASHLANDS',1,60),false,'later region blocked regardless of requirement');
eq(mayEnterOrdinaryCombatContentV2('FROSTMARCH',60,61),false,'out of launch bounds');
const completed:string[]=[];
for(const q of FROSTMARCH_LAUNCH_STORY_V2){
 eq(projectFrostmarchLaunchStoryV2(q.requiredLevel,true,completed).nextQuest,q.id,'quest reachable');
 eq(projectFrostmarchLaunchStoryV2(q.requiredLevel-1,true,completed).nextQuest,null,'level gate');
 eq(projectFrostmarchLaunchStoryV2(q.requiredLevel,false,completed).nextQuest,null,'prior boss gate');
 completed.push(q.id);
}
const beforeBoss=completed.slice(0,-1);
eq(projectFrostmarchLaunchStoryV2(60,true,beforeBoss).bossReady,true,'all approach quests complete');
eq(projectFrostmarchLaunchStoryV2(60,true,beforeBoss.slice(0,-1)).bossReady,false,'missing approach blocks boss');
const cleared=projectFrostmarchLaunchStoryV2(60,true,completed);
eq(cleared.storyComplete,true,'story completion');eq(cleared.capRaised,false,'no cap raise');eq(cleared.region4Unlocked,false,'no next region');eq(cleared.bossReady,false,'no repeat story grant');
let rejected=false;try{projectFrostmarchLaunchStoryV2(60,true,['FRQ_009'])}catch{rejected=true}eq(rejected,true,'reject sequence bypass');
console.log('PASS: launch scope, revised world ranges, ordered level-60 Frost Wyrm story path, future gate');
