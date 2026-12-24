import {GATHERING,RECIPES} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';
import {MONSTERS} from '../content/monsters';
import {WORLD_ZONES} from '../content/world-map';
import {ENEMY_FAMILIES,enemyFamilyForMonster} from '../content/enemy-families';
import type {GameState,SkillId} from './types';
import type {WorkingTowardDestination} from './working-toward';
import {PROFESSION_MASTERY_MAX_RANK,masteryPointsForRank} from './profession-mastery-v40';
import {professionMasteryActionsForSkill} from './profession-mastery-presentation';
import {MONSTER_MASTERY_MAX_KILLS,MONSTER_MASTERY_MAX_RANK,monsterMastery,monsterMasteryKillsForRank} from './monster-mastery';
import {MONSTER_MASTERY_MILESTONES} from './monster-mastery-presentation';
import {ENEMY_FAMILY_MASTERY_MILESTONES,FAMILY_MASTERY_MAX_POINTS,FAMILY_MASTERY_MAX_RANK,enemyFamilyMastery,familyMasteryPointsForRank} from './enemy-family-mastery';

/** One presentation model behind the three mastery browsers (professions,
 * species, enemy families). Ranks, thresholds and bonuses still come from the
 * authoritative progression modules; nothing here grants or stores progress.
 */
export type MasteryTrack='profession'|'monster'|'family';
export type MasteryUnit='actions'|'kills'|'points';
export interface MasteryMilestoneView{rank:number;label:string;detail?:string;earned:boolean;pointsLeft:number}
export interface MasteryBonusView{label:string;percent:number}
export interface MasteryBrowserRow{
 track:MasteryTrack;id:string;name:string;
 groupId:string;group:string;regionId?:string;region?:string;accent?:string;
 points:number;rank:number;maxRank:number;maxPoints:number;
 /** 0–1 across the whole track, for the row's bar. */ trackProgress:number;
 /** 0–1 inside the current rank. */ rankProgress:number;
 pointsToNextRank:number;mastered:boolean;trained:boolean;unit:MasteryUnit;
 /** Rank steps on this record still unearned, derived from the existing
  * R10/R20/R30/R40/R50 roadmap -- never a new bonus of its own. */
 remainingBonusCount:number;
 milestones:MasteryMilestoneView[];nextMilestone?:MasteryMilestoneView;bonuses:MasteryBonusView[];
 skillId?:SkillId;destination?:WorkingTowardDestination;
}

/** Sentence-case profession names, not the shouty catalog identity labels. */
export const MASTERY_SKILL_NAMES:Partial<Record<SkillId,string>>={mining:'Mining',woodcutting:'Woodcutting',fishing:'Fishing',herbalism:'Herbalism',smithing:'Smithing',cooking:'Cooking',alchemy:'Alchemy',tailoring:'Tailoring',enchanting:'Enchanting',exploration:'Exploration',faith:'Faith'};
export const masterySkillName=(skillId:SkillId)=>MASTERY_SKILL_NAMES[skillId]??'Profession';
/** One tint per profession, so a skill reads the same in chips, rows and sheets. */
const SKILL_ACCENTS:Partial<Record<SkillId,string>>={mining:'#c2b9e8',woodcutting:'#a2c78e',fishing:'#85b7d6',herbalism:'#8fc5a7',smithing:'#dfae82',cooking:'#e8b17f',alchemy:'#c0a3ed',tailoring:'#cb9f80',enchanting:'#9cbed4'};
const PROFESSION_SKILLS:readonly SkillId[]=['mining','woodcutting','fishing','herbalism','smithing','cooking','alchemy','tailoring','enchanting'];
/** Asset-free family tints, so a family keeps one colour across the screen. */
const FAMILY_ACCENTS:Readonly<Record<string,string>>={BEAST:'#b3cfa3',UNDEAD:'#bca5e2',HUMAN:'#e2b582',NATURE:'#8fc5a7',VERMIN:'#d3c080',CONSTRUCT:'#9cbed4',ELEMENTAL:'#e0a894',SPIRIT:'#a9c6e8',GIANT:'#cbb292',ORC:'#c6a08a'};
const zoneName=(id:string)=>WORLD_ZONES.find(row=>row.id===id)?.name??id;
const zoneAccent=(id:string)=>WORLD_ZONES.find(row=>row.id===id||row.name===id)?.accent;
function professionRegions(){
 const regions=new Map<string,string>();
 for(const node of [...GATHERING,...HERB_NODES])regions.set(node.id,node.zoneId);
 for(const recipe of RECIPES){const region=recipe.v33Region?.trim();if(region)regions.set(recipe.id,region)}
 return regions;
}
function milestoneViews(rows:readonly {rank:number;label:string;detail?:string}[],rank:number,points:number,pointsForRank:(rank:number)=>number):MasteryMilestoneView[]{
 return rows.map(row=>({rank:row.rank,label:row.label,detail:row.detail,earned:rank>=row.rank,pointsLeft:Math.max(0,pointsForRank(row.rank)-points)}));
}

function professionRows(state:GameState):MasteryBrowserRow[]{
 const regions=professionRegions(),maxPoints=masteryPointsForRank(PROFESSION_MASTERY_MAX_RANK),rows:MasteryBrowserRow[]=[];
 for(const skillId of PROFESSION_SKILLS){
  const skillName=masterySkillName(skillId);
  for(const action of professionMasteryActionsForSkill(state,skillId)){
   const steps=[{rank:10,label:'+2% skill XP'},...(action.yieldRelevant?[{rank:20,label:'+2% yield'}]:[]),...(action.speedRelevant?[{rank:30,label:'+3% action speed'}]:[]),...(action.yieldRelevant?[{rank:40,label:'+3% yield'}]:[]),...(action.speedRelevant?[{rank:50,label:'+2% action speed'}]:[])];
   const milestones=milestoneViews(steps,action.rank,action.points,masteryPointsForRank);
   const bonuses:MasteryBonusView[]=[{label:'Skill XP',percent:action.xpBonusBps/100}];
   if(action.yieldRelevant)bonuses.push({label:'Yield',percent:action.yieldBonusBps/100});
   if(action.speedRelevant)bonuses.push({label:'Action speed',percent:action.speedBonusBps/100});
   const regionId=regions.get(action.id);
   rows.push({track:'profession',id:action.id,name:action.name,groupId:skillId,group:skillName,regionId,region:regionId?zoneName(regionId):undefined,accent:SKILL_ACCENTS[skillId],
    points:action.points,rank:action.rank,maxRank:PROFESSION_MASTERY_MAX_RANK,maxPoints,
    trackProgress:Math.max(0,Math.min(1,action.points/maxPoints)),rankProgress:action.progress,
    pointsToNextRank:action.mastered?0:Math.max(0,action.pointsForNextRank-action.pointsIntoRank),mastered:action.mastered,trained:action.points>0,unit:'actions',
    remainingBonusCount:milestones.filter(row=>!row.earned).length,milestones,nextMilestone:milestones.find(row=>!row.earned),bonuses,skillId,destination:action.destination});
  }
 }
 return rows;
}

function monsterRows(state:GameState):MasteryBrowserRow[]{
 const rows:MasteryBrowserRow[]=[];
 for(const monster of MONSTERS){
  if(monster.boss)continue;
  const recorded=state.account.monsterMasteryPoints?.[monster.id]??0;
  if(!recorded&&!state.unlockedMonsterIds.includes(monster.id))continue;
  const mastery=monsterMastery(state,monster.id),family=enemyFamilyForMonster(monster.id);
  const milestones=milestoneViews(MONSTER_MASTERY_MILESTONES,mastery.rank,mastery.points,monsterMasteryKillsForRank);
  rows.push({track:'monster',id:monster.id,name:monster.name,groupId:family?.id??'UNSORTED',group:family?.name??'Unsorted',regionId:monster.zone,region:monster.zone,accent:family?FAMILY_ACCENTS[family.id]:zoneAccent(monster.zone),
   points:mastery.points,rank:mastery.rank,maxRank:MONSTER_MASTERY_MAX_RANK,maxPoints:MONSTER_MASTERY_MAX_KILLS,
   trackProgress:Math.max(0,Math.min(1,mastery.points/MONSTER_MASTERY_MAX_KILLS)),
   rankProgress:mastery.rank>=MONSTER_MASTERY_MAX_RANK?1:rankProgress(mastery.points,monsterMasteryKillsForRank(mastery.rank),mastery.nextRankPoints),
   pointsToNextRank:mastery.rank>=MONSTER_MASTERY_MAX_RANK?0:Math.max(0,mastery.nextRankPoints-mastery.points),
   mastered:mastery.rank>=MONSTER_MASTERY_MAX_RANK,trained:mastery.points>0,unit:'kills',
   remainingBonusCount:milestones.filter(row=>!row.earned).length,milestones,nextMilestone:milestones.find(row=>!row.earned),
   bonuses:[{label:'Damage',percent:mastery.damageBonus*100},{label:'Normal materials',percent:mastery.materialBonus*100}],
   destination:{kind:'combat',monsterId:monster.id,zoneName:monster.zone,button:'Open '+monster.name,detail:'Hunt '+monster.name+' to build species mastery.'}});
 }
 return rows;
}

function familyRows(state:GameState):MasteryBrowserRow[]{
 const rows:MasteryBrowserRow[]=[];
 for(const family of ENEMY_FAMILIES){
  if(!family.monsterIds.length)continue;
  const mastery=enemyFamilyMastery(state,family.id);
  const milestones=milestoneViews(ENEMY_FAMILY_MASTERY_MILESTONES,mastery.rank,mastery.points,familyMasteryPointsForRank);
  rows.push({track:'family',id:family.id,name:family.name,groupId:family.id,group:'Enemy family',accent:FAMILY_ACCENTS[family.id],
   points:mastery.points,rank:mastery.rank,maxRank:FAMILY_MASTERY_MAX_RANK,maxPoints:FAMILY_MASTERY_MAX_POINTS,
   trackProgress:Math.max(0,Math.min(1,mastery.points/FAMILY_MASTERY_MAX_POINTS)),
   rankProgress:mastery.rank>=FAMILY_MASTERY_MAX_RANK?1:rankProgress(mastery.points,familyMasteryPointsForRank(mastery.rank),mastery.nextRankPoints),
   pointsToNextRank:mastery.rank>=FAMILY_MASTERY_MAX_RANK?0:Math.max(0,mastery.nextRankPoints-mastery.points),
   mastered:mastery.rank>=FAMILY_MASTERY_MAX_RANK,trained:mastery.points>0,unit:'points',
   remainingBonusCount:milestones.filter(row=>!row.earned).length,milestones,nextMilestone:milestones.find(row=>!row.earned),
   bonuses:[{label:'Damage',percent:mastery.damageBonus*100},{label:'Normal materials',percent:mastery.materialBonus*100}]});
 }
 return rows;
}
function rankProgress(points:number,floor:number,target:number){const need=Math.max(1,target-floor);return Math.max(0,Math.min(1,(points-floor)/need))}

export function masteryBrowserRows(state:GameState,track:MasteryTrack):MasteryBrowserRow[]{
 const rows=track==='profession'?professionRows(state):track==='monster'?monsterRows(state):familyRows(state);
 return rows.sort((a,b)=>b.rank-a.rank||b.points-a.points||a.name.localeCompare(b.name));
}
export interface MasteryBrowserSummary{total:number;trained:number;mastered:number;points:number;bestRank:number}
export function masteryBrowserSummary(rows:readonly MasteryBrowserRow[]):MasteryBrowserSummary{
 return {total:rows.length,trained:rows.filter(row=>row.trained).length,mastered:rows.filter(row=>row.mastered).length,
  points:rows.reduce((sum,row)=>sum+row.points,0),bestRank:rows.reduce((max,row)=>Math.max(max,row.rank),0)};
}
/** The nearest unearned milestone across already-started records. */
export function masteryBrowserRecommendation(rows:readonly MasteryBrowserRow[]):MasteryBrowserRow|undefined{
 const candidates=rows.filter(row=>row.trained&&!row.mastered&&row.nextMilestone);
 if(!candidates.length)return undefined;
 return [...candidates].sort((a,b)=>(a.nextMilestone?.pointsLeft??0)-(b.nextMilestone?.pointsLeft??0)||b.rank-a.rank||a.name.localeCompare(b.name))[0];
}
export function masteryBrowserGroups(rows:readonly MasteryBrowserRow[]){
 const groups=new Map<string,string>();
 for(const row of rows)groups.set(row.groupId,row.group);
 return [...groups.entries()].map(([id,label])=>({id,label})).sort((a,b)=>a.label.localeCompare(b.label));
}
export function masteryBrowserRegions(rows:readonly MasteryBrowserRow[]){
 const regions=new Map<string,string>();
 for(const row of rows)if(row.regionId)regions.set(row.regionId,row.region??row.regionId);
 return [...regions.entries()].map(([id,label])=>({id,label})).sort((a,b)=>a.label.localeCompare(b.label));
}
export type MasteryBrowserStatus='all'|'progress'|'mastered'|'untrained';
export type MasteryBrowserSort='rank'|'next'|'name';
export interface MasteryBrowserQuery{query?:string;groupId?:string;regionId?:string;status?:MasteryBrowserStatus;sort?:MasteryBrowserSort;
 /** The text as the player reads it. Search matches it and still the English one; sorting by name follows it. */
 shown?:(text:string)=>string}
export function masteryBrowserFiltered(rows:readonly MasteryBrowserRow[],options:MasteryBrowserQuery={}):MasteryBrowserRow[]{
 const {query='',groupId,regionId,status='all',sort='rank',shown=text=>text}=options,needle=query.trim().toLowerCase();
 const filtered=rows.filter(row=>
  (!groupId||row.groupId===groupId)&&(!regionId||row.regionId===regionId)
  &&(status==='all'||(status==='mastered'?row.mastered:status==='progress'?row.trained&&!row.mastered:!row.trained))
  &&(!needle||[row.name,row.group,row.region??''].some(text=>text.toLowerCase().includes(needle)||shown(text).toLowerCase().includes(needle))));
 const remaining=(row:MasteryBrowserRow)=>row.mastered?Number.MAX_SAFE_INTEGER:row.pointsToNextRank;
 return filtered.sort((a,b)=>sort==='name'?shown(a.name).localeCompare(shown(b.name)):sort==='next'?remaining(a)-remaining(b)||b.rank-a.rank:b.rank-a.rank||b.points-a.points||a.name.localeCompare(b.name));
}
