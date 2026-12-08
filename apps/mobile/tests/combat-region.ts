import {rebasedCombatLevelFromLegacyLevel as rebaseLevel} from '../src/core/progression';
import {claimActivity,createCharacter,newGame,startCombat,startExploration,startGathering,travelToRegion} from '../src/core/game';
import {currentRegionId} from '../src/core/combat-region';
import {encounterLockRequirement,encounterUnlocked,nextRegionUnlock,orderedTravelRegions,regionActivitySummary,regionEncounters,regionTravelAvailability,regionTravelPreview} from '../src/core/world-navigation';
import {WORLD_ZONES} from '../src/content/world-map';
import {MONSTERS} from '../src/content/monsters';

const ok=(condition:unknown,message:string)=>{if(!condition)throw new Error(message)};
const beginner=createCharacter(newGame(0),'IRONWARDEN','Region Test');
ok(currentRegionId(beginner)==='GREENFIELDS','A new character must begin in Greenfields');
const ironwoodWolf=MONSTERS.find(monster=>monster.id==='IRONWOOD_WOLF')!,venomWeaver=MONSTERS.find(monster=>monster.id==='VENOM_WEAVER')!;
const levelSevenIronwood={...beginner,character:{...beginner.character!,level:rebaseLevel(7)},currentRegionId:'IRONWOOD'};
const wolfLock=encounterLockRequirement(levelSevenIronwood,ironwoodWolf);
ok(!wolfLock,'A character with Ironwood unlocked must retain all ordinary Ironwood monsters');
const weaverBelowRequirement={...levelSevenIronwood,character:{...levelSevenIronwood.character!,level:venomWeaver.unlockLevel-1}};
ok(encounterUnlocked(weaverBelowRequirement,venomWeaver),'Cumulative monster access must not depend on an individual encounter level');
const neverReachedIronwood=encounterLockRequirement(beginner,venomWeaver);
ok(neverReachedIronwood?.kind==='level','A new Greenfields character must not receive future-zone monsters');

let rejected=false;
try{startGathering(beginner,'COPPER_VEIN',1)}catch{rejected=true}
ok(rejected,'Gathering outside the current region must be rejected by core game logic');

const veteran={...beginner,character:{...beginner.character!,level:20},exploredRouteIds:['SCOUT_IRONWOOD']};
const travelled=travelToRegion(veteran,'OLD_MINES',2);
ok(currentRegionId(travelled.state)==='OLD_MINES','Travel must persist the new current region');
ok(startGathering(travelled.state,'COPPER_VEIN',3).activity?.targetId==='COPPER_VEIN','Gathering in the current region must be allowed');

rejected=false;
try{startCombat(travelled.state,'MOSS_RAT',4)}catch{rejected=true}
ok(rejected,'Combat outside the current region must be rejected by core game logic');

const active=startGathering(travelled.state,'COPPER_VEIN',5);
const returned=travelToRegion(active,'GREENFIELDS',60005);
ok(returned.state.currentRegionId==='GREENFIELDS'&&returned.state.activity===null,'Travel must settle and stop an active regional activity');
ok(returned.reward.elapsedSeconds>0,'Travel must preserve rewards earned before departure');

rejected=false;
try{travelToRegion(beginner,'KINGS_ROAD',6)}catch{rejected=true}
ok(rejected,'Locked regions must reject travel');
const levelReadyButUnscouted={...beginner,character:{...beginner.character!,level:20}};
rejected=false;try{travelToRegion(levelReadyButUnscouted,'OLD_MINES',6)}catch(error){rejected=String(error).toLowerCase().includes('scouting')}
ok(rejected,'Later regions must require the prior scouting route even after the character level gate is met');

const later={...beginner,defeatedBossIds:['FALLEN_KNIGHT'],character:{...beginner.character!,level:30},exploredRouteIds:['SCOUT_IRONWOOD','SCOUT_OLD_MINES','SCOUT_KINGS_ROAD'],skills:beginner.skills.map(skill=>skill.skillId==='exploration'?{...skill,level:18}:skill)};
const beforeBoss={...later,defeatedBossIds:[]};
rejected=false;try{travelToRegion(beforeBoss,'SAFFRON_GATE',7)}catch(error){rejected=String(error).includes('Fallen Knight')}
ok(rejected,'Sunscar must remain locked until the opening Fallen Knight boss has been defeated');
// Sunscar and Frostmarch became chapters when their sub-areas were promoted to regions, so
// travel targets and persisted locations are now the member regions. A save still holding
// the retired chapter ID must resolve into that chapter rather than back to Chapter I.
ok(currentRegionId({...beforeBoss,currentRegionId:'SUNSCAR'})==='SAFFRON_GATE','A genuinely persisted Sunscar visit must survive story rescaling and the sub-area promotion');
ok(currentRegionId({...beforeBoss,currentRegionId:'KINGS_ROAD'})==='KINGS_ROAD','A new unvisited character cannot bypass the opening story boss');
const sunscar=travelToRegion(later,'SAFFRON_GATE',7).state;
ok(currentRegionId(sunscar)==='SAFFRON_GATE','Later-region travel must persist Sunscar');
const interruptedScout=startExploration(startCombat({...sunscar,unlockedMonsterIds:[...sunscar.unlockedMonsterIds,'SUNSCAR_SCORPION']},'SUNSCAR_SCORPION',8),'SCOUT_SUNSCAR',9);
ok(interruptedScout.activity?.kind==='exploration'&&interruptedScout.activity.targetId==='SCOUT_SUNSCAR','Starting scouting should stop the current activity and begin exploration immediately');
const sunscarScout=startExploration(sunscar,'SCOUT_SUNSCAR',8);
const sunscarMapped=claimActivity(sunscarScout,218008).state;
ok(sunscarMapped.unlockedMonsterIds.includes('SUNSCAR_SCORPION'),'Sunscar scouting must unlock its first authored encounter');
const sunscarCombat=startCombat(sunscarMapped,'SUNSCAR_SCORPION',218009);
ok(sunscarCombat.activity?.targetId==='SUNSCAR_SCORPION','Sunscar encounters must use the normal combat activity lane');
ok(!claimActivity(sunscarCombat,338009).state.unlockedMonsterIds.includes('BLACKGLASS_MIRELING'),'Sunscar combat must not bypass Ashlands scouting');

const frost={...beginner,defeatedBossIds:['FALLEN_KNIGHT'],character:{...beginner.character!,level:51},exploredRouteIds:['SCOUT_IRONWOOD','SCOUT_OLD_MINES','SCOUT_KINGS_ROAD','SCOUT_SUNSCAR','SCOUT_SUNSCAR_SCORCHWIND','SCOUT_SUNSCAR_MIRAGE','SCOUT_SUNSCAR_CROWN'],skills:beginner.skills.map(skill=>skill.skillId==='exploration'?{...skill,level:28}:skill)};
const frostmarch=travelToRegion(frost,'THAWGATE',9).state;
const frostScout=startExploration(frostmarch,'SCOUT_FROSTMARCH',10);
const frostMapped=claimActivity(frostScout,310010).state;
ok(startCombat(frostMapped,'FROSTWOLF',310011).activity?.targetId==='FROSTWOLF','Frostmarch encounters must be startable after scouting and its level gate');
rejected=false;
try{travelToRegion(later,'THAWGATE',11)}catch{rejected=true}
ok(rejected,'Frostmarch must remain locked below its level gate');

const ash={...beginner,defeatedBossIds:['FALLEN_KNIGHT'],character:{...beginner.character!,level:75},exploredRouteIds:['SCOUT_IRONWOOD','SCOUT_OLD_MINES','SCOUT_KINGS_ROAD','SCOUT_SUNSCAR','SCOUT_SUNSCAR_SCORCHWIND','SCOUT_SUNSCAR_MIRAGE','SCOUT_SUNSCAR_CROWN','SCOUT_FROSTMARCH','SCOUT_FROSTMARCH_WHITEPINE','SCOUT_FROSTMARCH_SHIVERLAKE','SCOUT_FROSTMARCH_WYRMSPINE'],skills:beginner.skills.map(skill=>skill.skillId==='exploration'?{...skill,level:40}:skill)};
const ashZone=WORLD_ZONES.find(zone=>zone.id==='ASHLANDS')!;
ok(ashZone.availability==='inDevelopment','Ashlands must show as In Development');
ok(regionTravelAvailability(ash,ashZone)==='inDevelopment','Ashlands cannot become available through level, story or scouting');
rejected=false;
try{travelToRegion(ash,'ASHLANDS',12)}catch(error){rejected=String(error).toLowerCase().includes('development')}
ok(rejected,'Ashlands travel must be blocked, even for an eligible veteran');
const preservedAsh={...ash,currentRegionId:'ASHLANDS',unlockedMonsterIds:[...ash.unlockedMonsterIds,'BLACKGLASS_MIRELING']};
ok(currentRegionId(preservedAsh)==='WYRMSPINE','Legacy Ashlands saves should resolve to the previous available region without erasing unlocks');
const ashMonster=MONSTERS.find(monster=>monster.id==='BLACKGLASS_MIRELING')!;
ok(!encounterUnlocked(preservedAsh,ashMonster),'Pre-existing Ashlands encounter unlocks cannot bypass development lock');
ok(regionEncounters(preservedAsh,'Ashlands','',false).length===0,'Development encounters must be hidden from world browsing');
const ashPreview=regionTravelPreview(preservedAsh,'ASHLANDS');
ok(ashPreview.enemies.length===0&&ashPreview.drops.length===0&&ashPreview.activities.length>0,'Ashlands preview shows planned themes, not obtainable loot');
const ashSummary=regionActivitySummary(preservedAsh,'ASHLANDS');
ok(!ashSummary.unlocked&&ashSummary.combatReady===0&&ashSummary.gatheringReady===0,'Ashlands must have no playable activities');
const releasedZones=WORLD_ZONES.filter(zone=>zone.availability==='released'),lastReleasedZone=releasedZones[releasedZones.length-1],ashlandsZone=WORLD_ZONES.find(zone=>zone.id==='ASHLANDS')!;
// Read the thresholds off the table so the combat-level rebase cannot drift this.
ok(nextRegionUnlock(lastReleasedZone.minLevel-1)?.id===lastReleasedZone.id,'The last released region must still be offered as the next unlock');
// Ashlands shares Thawgate's Level 51 threshold, so reading one level off it proves
// nothing: sweep the whole band instead and require that no level ever offers an
// in-development region as its next unlock.
ok(Array.from({length:130},(_,level)=>level).every(level=>nextRegionUnlock(level)?.availability!=='inDevelopment'),'Development regions must be excluded from the next level unlock');
const greenfieldsSummary=regionActivitySummary(beginner,'GREENFIELDS');
ok(greenfieldsSummary.unlocked,'Current starter region must report as unlocked');
ok(greenfieldsSummary.combatTotal>0&&greenfieldsSummary.gatheringTotal>0,'Region summary must expose real authored combat and gathering counts');
ok(greenfieldsSummary.gatheringSkills.includes('woodcutting'),'Region summary must expose authored gathering skill families');
const frostSummaryAt30=regionActivitySummary(later,'THAWGATE');
ok(!frostSummaryAt30.unlocked&&frostSummaryAt30.combatReady===0&&frostSummaryAt30.gatheringReady===0,'Locked regions must not report playable readiness');
const ordered=orderedTravelRegions(later,'SAFFRON_GATE','THAWGATE');
ok(ordered[0]?.id==='THAWGATE','Pinned Working Toward destination must be promoted to the top of travel choices');
const orderedNoGoal=orderedTravelRegions(later,'SAFFRON_GATE');
ok(orderedNoGoal[0]?.id==='KINGS_ROAD'&&orderedNoGoal.findIndex(zone=>zone.id==='THAWGATE')>orderedNoGoal.findIndex(zone=>zone.id==='GREENFIELDS'),'Travel ordering must show unlocked regions first and future locked regions after them');

const future={...beginner,character:{...beginner.character!,level:120},currentRegionId:'VEILLANDS'};
const recoveredRegion=currentRegionId(future);
ok(recoveredRegion!=='VEILLANDS'&&WORLD_ZONES.find(zone=>zone.id===recoveredRegion)?.availability==='released','In-development regions must never become the active persisted location');
rejected=false;
try{travelToRegion(future,'VEILLANDS',15)}catch(error){rejected=String(error).toLowerCase().includes('development')}
ok(rejected,'Core travel must reject in-development regions even above their level band');

console.log('PASS: travel persists location and region gates combat and gathering');
