/** Isolated policy for a trusted completed gathering action. No live grants.
 * Keep the existing 2.0 effort curve and cumulative tool candidate budgets.
 * All snapshot inputs must be loaded from service-owned custody.
 */
import {proposeTrustedActivityXpV2} from '../progression/v2/character-progression';
export const TRAINING_PROGRESSION_POLICY='eq2-training-progression-v1' as const;
import {CORE_GATHER_TOOL_ENTRY_LEVELS as floors} from '../progression/v2/core-profession-entry-review';
const xpRanges=[[2,4],[3,5],[4,6],[5,8],[6,9]] as const;
const speedRanges=[[2,4],[3,5],[4,6],[5,7],[6,8]] as const;
export type TrainingToolCopy={copyId:string;definitionId:string;slot:string;roll:null|{kind:string;value:number}};
export type TrainingGatherBonus=Readonly<{speedBps:number;xpBps:number}>;
const fail=(s:string):never=>{throw Error('eq2_training_progression_'+s);};
export function resolveTrainingToolBonuses(skill:'mining'|'herbalism'|'woodcutting',level:number,tools:readonly TrainingToolCopy[]):TrainingGatherBonus{
 if(!Number.isSafeInteger(level)||level<1||level>100||tools.length>5)fail('invalid_profile');
 const tiers=new Set<number>(),copies=new Set<string>();let speedBps=0,xpBps=0;
 for(const t of tools){
  const prefix='EQ2_GATHER_TOOL_'+skill.toUpperCase()+'_T';
  const tier=Number(t.definitionId.slice(prefix.length));
  if(!t.definitionId.startsWith(prefix)||t.definitionId!==prefix+tier||!Number.isInteger(tier)||tier<1||tier>5||level<floors[tier-1]||
   tiers.has(tier)||copies.has(t.copyId)||!/^[A-Za-z0-9_:-]{1,128}$/.test(t.copyId)||t.slot!=='active')fail('tool_identity');
  tiers.add(tier);copies.add(t.copyId);
  if(t.roll===null)continue;
  const {kind,value}=t.roll;
  // Rare chance requires a registered rare reward catalogue; never silently
  // discard a player's accepted rare affix in a production route.
  if(kind!=='xp'&&kind!=='speed')return fail('unsupported_affix');
  const range=(kind==='xp'?xpRanges:speedRanges)[tier-1];
  if(!Number.isSafeInteger(value)||value<range[0]||value>range[1])fail('affix_range');
  if(kind==='xp')xpBps+=value*100;else speedBps+=value*100;
 }
 return Object.freeze({speedBps:Math.min(4500,speedBps),xpBps:Math.min(6000,xpBps)});
}
/** Round per completed action, not per claim; split claims are identical. */
export function gatheringActionXp(skill:'mining'|'herbalism'|'woodcutting',seconds:number,bonus:TrainingGatherBonus){
 const base=proposeTrustedActivityXpV2({settlementId:'eq2-gather-unit',kind:'profession',professionId:skill,baseEffortSeconds:seconds,difficultyBasisPoints:10000});
 return {professionXp:Math.floor(base.professionXp*(10000+bonus.xpBps)/10000),overallXp:base.overallCharacterXp};
}
export function trainingOverallXpPerBatch(seconds:number,profession:'tailoring'|'smithing'|'woodcutting'|'alchemy'='tailoring'){
 return proposeTrustedActivityXpV2({settlementId:'eq2-weave-unit',kind:'profession',professionId:profession,baseEffortSeconds:seconds,difficultyBasisPoints:10000}).overallCharacterXp;
}
