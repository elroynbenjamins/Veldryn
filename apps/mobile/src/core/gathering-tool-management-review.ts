/** Detached tool management preview. Structural custody only, not a live
 * save reader or equip command. Candidate identities never become legacy IDs. */
import type {GameState} from './types';
import {gatheringToolDef} from '../content/gathering-tools';
import {reviewGatheringToolCustody} from './gathering-tool-custody-review';
import {CURRENT_CUMULATIVE_TOOL_CATALOG,reviewCumulativeTools,type FrozenCumulativeToolsReview} from './gathering-tool-cumulative-review';
import type {CraftedGatheringTool} from './gathering-tool-rolls';
export const TOOL_PREVIEW_SKILLS=['mining','woodcutting','fishing','herbalism'] as const;
export type ToolPreviewSkill=typeof TOOL_PREVIEW_SKILLS[number];
export type ToolPreviewTier=1|2|3|4|5;
export type ToolPreviewCopy={itemId:string;name:string;instanceId?:string;roll?:CraftedGatheringTool};
export type ToolPreviewRow={tier:ToolPreviewTier;candidateId:string;candidateOnly:boolean;name:string;active:ToolPreviewCopy|null;reserve:ToolPreviewCopy|null;professionLevel?:number;characterLevel?:number;swapPreviewAvailable:boolean};
type Stats={actionTimePercent:number;actionRatePercent:number;skillXpPercent:number;rareRelativePercent:number};
const tiers=[1,2,3,4,5] as const;
const labels={mining:'Pickaxe',woodcutting:'Hatchet',fishing:'Rod',herbalism:'Sickle'};
function stats(state:GameState,skill:Exclude<ToolPreviewSkill,'herbalism'>,activeSlots:FrozenCumulativeToolsReview['activeSlots']):Stats{
 const r=reviewCumulativeTools(state,skill,{policy:'current-cumulative-tools-v1',receiptDigest:'0'.repeat(64),activeSlots});
 return {actionTimePercent:(1-r.timeMultiplier)*100,actionRatePercent:(1/r.timeMultiplier-1)*100,skillXpPercent:(r.skillXpMultiplier-1)*100,rareRelativePercent:(r.rarityChanceMultiplier-1)*100};
}
const slot=(c:ToolPreviewCopy)=>({itemId:c.itemId,...(c.instanceId?{instanceId:c.instanceId,roll:c.roll}: {})});
export function buildToolManagementPreview(state:GameState,ownedCharacterIds:readonly string[],skill:ToolPreviewSkill,qaEnabled=false){
 if(!qaEnabled||!TOOL_PREVIEW_SKILLS.includes(skill)||!state.character)throw Error('tool_ui_review_disabled_or_invalid');
 const audit=reviewGatheringToolCustody(state,ownedCharacterIds,true);
 const c=state.character,level=state.skills.find(s=>s.skillId===skill)?.level??0;
 const copies=[...audit.exactCopies,...audit.legacyCopies.map(x=>({...x,roll:undefined}))];
 const lookup=(tier:ToolPreviewTier,place:'active'|'reserve'):ToolPreviewCopy|null=>{
  const x=copies.find(x=>x.characterId===c.id&&x.skill===skill&&x.tier===tier&&x.place===place);
  if(!x)return null;
  const def=gatheringToolDef(x.itemId);if(!def)throw Error('tool_ui_unknown_definition');
  return {itemId:x.itemId,name:def.name,instanceId:x.instanceId,roll:x.roll?structuredClone(x.roll):undefined};
 };
 const rows:ToolPreviewRow[]=tiers.map(tier=>{
  const authored=CURRENT_CUMULATIVE_TOOL_CATALOG.find(x=>x.skill===skill&&x.tier===tier);
  const def=authored?gatheringToolDef(authored.itemId):undefined;
  const active=lookup(tier,'active'),reserve=lookup(tier,'reserve');
  const candidateOnly=!def;
  const idle=state.activity==null&&c.classTraining==null&&!c.activityQueue?.length;
  return {tier,candidateId:'EQ2_GATHER_TOOL_'+skill.toUpperCase()+'_T'+tier,candidateOnly,
   name:def?.name??('T'+tier+' '+labels[skill]),active,reserve,professionLevel:def?.unlockLevel,characterLevel:def?.requiredCharacterLevel,
   swapPreviewAvailable:!candidateOnly&&idle&&!!active?.instanceId&&!!reserve?.instanceId&&active.itemId===reserve.itemId&&
    active.roll?.ownerCharacterId===c.id&&reserve.roll?.ownerCharacterId===c.id&&level>=(def?.unlockLevel??Infinity)&&c.level>=(def?.requiredCharacterLevel??Infinity)};
 });
 const slots=rows.flatMap(row=>row.active?[slot(row.active)]:[]);
 let current:Stats|null=null,warning:string|null=null;
 if(skill==='herbalism')current={actionTimePercent:0,actionRatePercent:0,skillXpPercent:0,rareRelativePercent:0};
 else try{current=stats(state,skill,slots)}catch{warning='Current tool bonuses cannot be verified under the existing review policy.';}
 const compare=(tier:ToolPreviewTier)=>{
  const row=rows.find(x=>x.tier===tier);
  if(skill==='herbalism'||!current||!row?.swapPreviewAvailable||!row.reserve)return null;
  try{
   const proposed=stats(state,skill,rows.flatMap(x=>x.tier===tier?[slot(row.reserve!)]:x.active?[slot(x.active)]:[]));
   return {before:{...current},after:proposed,canCommit:false as const};
  }catch{return null;}
 };
 return {rows,level,current,warning,activeCount:rows.filter(r=>r.active).length,reserveCount:rows.filter(r=>r.reserve).length,compare,canCommit:false as const,releaseReady:false as const};
}
