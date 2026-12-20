import {SCOUTING_2_UI_CUTOVER_RELEASED} from './exploration-scouting-cutover-ui-review';
import {accountExplorationProgress} from './account-exploration-progress';
import {QUESTS,QuestDef} from '../content/quests';
import {MONSTERS} from '../content/monsters';
import {WORLD_ZONES} from '../content/world-map';
import {GATHERING} from '../content/skills';
import {currentRegionId} from './combat-region';
import {gatheringNodeAvailability,regionalGatheringNodes} from './regional-gathering';
import {EXPLORATION_ROUTES} from '../content/exploration';
import {GameState,SkillId} from './types';
import {tutorialArmorChecklist,tutorialNextArmorRow} from './first-session-tutorial-visual';

export type JournalFilter='current'|'all'|'claimed'|'locked'|'boss';
export type QuestDestination={tab:'World'|'Skills'|'Inventory'|'Combat'|'Events'|'Home';zoneId?:string;actionId?:string;monsterId?:string;tutorial?:boolean;skillId?:SkillId;recipeId?:string;mode?:'gathering'|'crafting'|'faith';label:string;hint:string};
export function questLockHint(state:Pick<GameState,'character'|'quests'>,def:QuestDef):string{
  if(def.requiredCharacterLevel&&(state.character?.level??0)<def.requiredCharacterLevel)return `Reach character level ${def.requiredCharacterLevel} through Combat to unlock this objective.`;
  const index=QUESTS.findIndex(row=>row.id===def.id),previous=index>0?QUESTS[index-1]:undefined;
  return previous?`Claim “${previous.name}” to unlock this objective. Progress is not tracked while locked.`:'Continue the story to unlock this objective.';
}
export function questDestination(def:QuestDef,scoutingEnabled:boolean=SCOUTING_2_UI_CUTOVER_RELEASED,state?:GameState):QuestDestination{
  const monster=MONSTERS.find(item=>item.id===def.targetId);
  if((def.kind==='kills'||def.kind==='boss')&&monster)return {tab:'World',zoneId:WORLD_ZONES.find(zone=>zone.name===monster.zone)?.id,label:`Visit ${monster.zone}`,hint:`${monster.name} · character level ${monster.unlockLevel}. Collect hunt rewards on Home to update kill objectives.`};
  if(def.kind==='exploration'){
    const route=EXPLORATION_ROUTES.find(row=>row.id===def.targetId),zone=WORLD_ZONES.find(row=>row.id===route?.zoneId);
    if(scoutingEnabled)return {tab:'Skills',skillId:'exploration',mode:'gathering',label:'Open Exploration',hint:'Map the required route in Exploration with an idle companion. Collect the report; personal travel and combat access remain separate.'};
    return {tab:'World',zoneId:route?.zoneId,label:`Travel to ${zone?.name??'the scouting region'}`,hint:`Travel to ${zone?.name??'the scouting region'} first. Then open Skills → Exploration and scout ${route?.name??'the route'} to discover the encounter.`};
  }
  if(def.id==='QST_004'&&state?.character){
    const next=tutorialNextArmorRow(tutorialArmorChecklist(state)??[]);
    if(next){
      const label=next.id==='gold'?'Earn Gold':next.label,hint=next.detail??'Follow the equipment checklist.';
      if(next.openSkill==='combat')return {tab:'Combat',zoneId:'GREENFIELDS',monsterId:'MOSS_RAT',label,hint,tutorial:true};
      if(next.openSkill==='home')return {tab:'Home',label,hint,tutorial:true};
      if(next.openSkill==='inventory')return {tab:'Inventory',label,hint,tutorial:true};
      const gathering=GATHERING.find(row=>row.itemId===next.id&&row.skillId===next.openSkill);
      if(next.openSkill)return {tab:'Skills',skillId:next.openSkill as SkillId,recipeId:next.openRecipeId,actionId:gathering?.id,zoneId:gathering?.zoneId,mode:next.openRecipeId?'crafting':'gathering',label,hint,tutorial:true};
    }
  }
  if(def.kind==='equip')return {tab:'Inventory',label:'Open equipment',hint:'Equip gear from Inventory. Items in Bank must be withdrawn first.'};
  if(def.kind==='item'){
    const gathering=GATHERING.find(item=>item.itemId===def.targetId);
    return {tab:gathering?'Skills':'Inventory',skillId:gathering?.skillId,actionId:gathering?.id,zoneId:gathering?.zoneId,mode:gathering?'gathering':undefined,label:gathering?'Find gathering activities':'Check Inventory',hint:gathering?`${gathering.name} · ${gathering.skillId} level ${gathering.unlockLevel}. Item objectives count carried Inventory items, not Bank storage.`:'Item objectives count carried Inventory items, not Bank storage.'};
  }
  if(def.kind==='gather'){
    // Name a node the player can start here instead of dropping them on the skill index.
    const ready=state?regionalGatheringNodes(state).find(node=>gatheringNodeAvailability(state,node).readyHere):undefined;
    if(ready)return {tab:'Skills',skillId:ready.skillId,actionId:ready.id,zoneId:ready.zoneId,mode:'gathering',label:'Gather '+ready.name,
      hint:ready.name+' is ready here. Each gathering action counts once you collect its rewards.'};
    return {tab:'Skills',label:'Open skills & crafting',hint:'Start any available gathering activity, then collect its rewards. Each completed action counts.'};
  }
  if(def.kind==='skillLevel'||def.kind==='craft')return {tab:'Skills',label:'Open skills & crafting',hint:'Gather materials and collect their rewards, or craft eligible recipes, to increase skill XP.'};
  if(def.kind==='level'){
    // Levels come from collected combat rewards, so open the hunt rather than the map.
    const region=state?WORLD_ZONES.find(zone=>zone.id===currentRegionId(state)):undefined;
    return {tab:'Combat',zoneId:region?.id,label:'Open Combat',
      hint:'Character level '+def.required+' is reached by collecting combat rewards on Home'+(region?' — you are in '+region.name+' now.':'.')};
  }
  return {tab:'World',label:'Explore Asterfall',hint:'Character XP is awarded when combat rewards are collected on Home.'};
}
/** Presentation only: keep canonical quest identity, reward and unlock gates. */
export function scoutingJournalCopy(def:QuestDef,enabled:boolean=SCOUTING_2_UI_CUTOVER_RELEASED):QuestDef{
 if(!enabled||def.kind!=='exploration')return def;
 if(def.id==='QST_003')return {...def,targetId:'SCOUT_GREENFIELDS',requiredCharacterLevel:undefined,description:'Send a companion to Greenfields and collect their first exploration report.',story:'An idle companion can discover new routes and encounters while you hunt, gather or craft. Collect the first report to complete this quest. Silverbrook and Ironwood are later discoveries, with separate access requirements.'};
 const route=EXPLORATION_ROUTES.find(r=>r.id===def.targetId);
 return {...def,description:'Map '+(route?.name??'the required route')+' in Exploration and collect the report.',story:'Send an idle companion to explore. Practice mapped routes to meet the next Exploration level requirement. Collect the report; travel and combat access still have separate requirements.'};
}
export function journalEntries(state:GameState,filter:JournalFilter,query:string){
  const search=query.trim().toLowerCase();
  const hasCurrent=state.quests.some(quest=>quest.status==='active'||quest.status==='complete'),nextLocked=state.quests.find(quest=>quest.status==='locked')?.questId;
  return QUESTS.flatMap((original,index)=>{
    const def=scoutingJournalCopy(original,SCOUTING_2_UI_CUTOVER_RELEASED||!!accountExplorationProgress(state));
    const quest=state.quests.find(item=>item.questId===def.id);
    if(!quest)return [];
    const matches=filter==='boss'?def.kind==='boss':filter==='all'||(filter==='current'?quest.status==='active'||quest.status==='complete'||(!hasCurrent&&quest.questId===nextLocked):quest.status===filter);
    return matches&&`${def.name} ${def.description} ${def.location} ${def.story}`.toLowerCase().includes(search)?[{def,quest,chapter:index+1,remaining:Math.max(0,def.required-quest.progress),previous:QUESTS[index-1]?.name,lockedHint:quest.status==='locked'?questLockHint(state,def):undefined}]:[];
  });
}
