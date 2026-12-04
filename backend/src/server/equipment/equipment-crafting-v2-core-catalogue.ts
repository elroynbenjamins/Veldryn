/** Disabled catalogue loader. Expected digests MUST originate in trusted
 * deployment configuration, never the client or the payload itself. */
import {createHash} from 'node:crypto';
import {CORE_ROLL_VERSION,SIMPLIFIED_CORE_ROLL_VERSION,SIMPLIFIED_CORE_AFFIXES,type CoreTier,type CoreRollIdentity} from './equipment-crafting-v2-core-roll-policy';
export const CORE_CATALOGUE_RELEASED=false as const;
export const CORE_ASSEMBLY_VERSION='eq2-core-assembly-candidate-v1' as const;
export const coreDigest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export type CoreTerms={recipeId:string;pieceId:string;tier:CoreTier;route:'foundation';profession:'smithing'|'tailoring';professionLevel:number;craftCombatLevelRequired:0;wearLevelCandidate:number;gold:number;xp:number;seconds:number;inputs:readonly {itemId:string;quantity:number}[];blueprintRequired:boolean;blueprintId:string|null;rareSignatureIds:readonly string[]};
export type CoreTemplate={template:{id:string;name:string;tier:CoreTier;slot:string;role:string;material:string;profile:string;setId?:string;classRestriction?:string;hands?:string};baseStats:{attack:number;defense:number;hp:number};innate:readonly {stat:string;unit:string;value:number;scaleWithRarityOrQuality:false;blockers:readonly string[]}[];recipeTermsDigest:string;blueprintId:string|null;wearLevelCandidate:number;mayRegister:false;mayMint:false;mayEquip:false;combatReady:false;templateDigest:string};
export type CoreContract={version:typeof CORE_ASSEMBLY_VERSION;rollVersion:typeof CORE_ROLL_VERSION|typeof SIMPLIFIED_CORE_ROLL_VERSION;catalogueDigest:string;templateCatalogueDigest:string;terms:CoreTerms;template:CoreTemplate;identity:CoreRollIdentity};
type RecipeRow={version:string;terms:CoreTerms;termsDigest:string;mayRegister:false;mayStart:false;mayClaim:false;mayMint:false;state:string};
type Stage={schema:string;status:string;releaseEnabled:false;mayRegister:false;mayMint:false;recipes:RecipeRow[];dungeonExclusiveIds:string[];candidateDigest:string};
type Templates={version:string;status:string;rollPolicy:string;releaseEnabled:false;recipeCandidateDigest:string;templates:CoreTemplate[];dungeonExclusiveIds:string[];templateCatalogueDigest:string};
const fail=(s:string):never=>{throw Error('eq2_core_catalogue_'+s);};
const pos=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0;
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Z0-9_]{1,128}$/.test(s);
const digest=(s:unknown):s is string=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export interface CoreCatalogue {lookup(recipeId:string):CoreContract|undefined;count:number}
export function loadDisabledCoreCatalogue(stageText:string,templatesText:string,expected:{recipeDigest:string;templateDigest:string;rollVersion?:CoreContract['rollVersion']}):CoreCatalogue{
 const stage=JSON.parse(stageText) as Stage,templates=JSON.parse(templatesText) as Templates;
 const {candidateDigest,...stageBody}=stage,{templateCatalogueDigest,...templateBody}=templates;
 if(!digest(expected.recipeDigest)||!digest(expected.templateDigest)||candidateDigest!==expected.recipeDigest||templateCatalogueDigest!==expected.templateDigest||coreDigest(stageBody)!==candidateDigest||coreDigest(templateBody)!==templateCatalogueDigest)fail('digest_mismatch');
 const rollVersion=expected.rollVersion??CORE_ROLL_VERSION;
 if(![CORE_ROLL_VERSION,SIMPLIFIED_CORE_ROLL_VERSION].includes(rollVersion))fail('invalid_version');
 const version=rollVersion===SIMPLIFIED_CORE_ROLL_VERSION?'eq2-complete-template-candidates-v2':'eq2-complete-template-candidates-v1';
 if(stage.schema!==CORE_ASSEMBLY_VERSION||templates.version!==version||templates.rollPolicy!==rollVersion||templates.recipeCandidateDigest!==candidateDigest||stage.status!=='STAGED_DISABLED_NOT_AUTHORIZED'||templates.status!==stage.status||stage.releaseEnabled!==false||templates.releaseEnabled!==false||stage.mayRegister!==false||stage.mayMint!==false)fail('invalid_version');
 if(stage.recipes.length!==469||templates.templates.length!==469||stage.dungeonExclusiveIds.length!==29||new Set(stage.dungeonExclusiveIds).size!==29||JSON.stringify(stage.dungeonExclusiveIds)!==JSON.stringify(templates.dungeonExclusiveIds))fail('invalid_scope');
 const excluded=new Set(stage.dungeonExclusiveIds),byPiece=new Map(templates.templates.map(t=>[t.template.id,t])),byRecipe=new Map<string,CoreContract>(),pieces=new Set<string>();
 if(byPiece.size!==469)fail('duplicate_template');
 let rare=0;const bp=new Set<string>();
 for(const r of stage.recipes){
  const t=r.terms,p=byPiece.get(t.pieceId);
  if(!p||excluded.has(t.pieceId)||pieces.has(t.pieceId)||byRecipe.has(t.recipeId))return fail('invalid_identity');
  const {templateDigest,...body}=p;
  if(r.version!==CORE_ASSEMBLY_VERSION||r.state!=='STAGED_DISABLED'||r.mayRegister!==false||r.mayStart!==false||r.mayClaim!==false||r.mayMint!==false||p.mayRegister!==false||p.mayMint!==false||p.mayEquip!==false||p.combatReady!==false||coreDigest(t)!==r.termsDigest||coreDigest(body)!==templateDigest||p.recipeTermsDigest!==r.termsDigest)fail('invalid_contract');
  if(!id(t.pieceId)||!id(t.recipeId)||!t.recipeId.startsWith(t.pieceId+'_')||![1,2,3,4,5].includes(t.tier)||p.template.tier!==t.tier||t.route!=='foundation'||!['smithing','tailoring'].includes(t.profession)||![t.professionLevel,t.wearLevelCandidate,t.gold,t.xp,t.seconds].every(pos)||t.professionLevel>100||t.seconds>108000||t.craftCombatLevelRequired!==0||p.wearLevelCandidate!==t.wearLevelCandidate)fail('invalid_terms');
  if(!Array.isArray(t.inputs)||!t.inputs.length||new Set(t.inputs.map(i=>i.itemId)).size!==t.inputs.length||t.inputs.some(i=>!id(i.itemId)||!pos(i.quantity)||excluded.has(i.itemId)||byPiece.has(i.itemId)))fail('invalid_inputs');
  if(typeof t.blueprintRequired!=='boolean'||t.blueprintRequired!==Boolean(t.blueprintId)||p.blueprintId!==t.blueprintId)fail('invalid_blueprint');
  if(t.blueprintId){if(!/^EQ2_BP_RARE_T5_[A-Z0-9_]+$/.test(t.blueprintId)||t.tier!==5)fail('invalid_blueprint');rare++;bp.add(t.blueprintId);}
  if(!Array.isArray(t.rareSignatureIds)||t.rareSignatureIds.some(i=>!id(i)))fail('invalid_signature');
  const stats=[p.baseStats.attack,p.baseStats.defense,p.baseStats.hp];
  if(stats.some(n=>!Number.isFinite(n)||n<0)||stats.filter(n=>n>0).length<1||stats.filter(n=>n>0).length>2||!Array.isArray(p.innate)||p.innate.some(i=>i.scaleWithRarityOrQuality!==false||!Number.isFinite(i.value)||i.value<=0))fail('invalid_template');
  if(rollVersion===SIMPLIFIED_CORE_ROLL_VERSION){
   const allowed=new Map<string,string>([...SIMPLIFIED_CORE_AFFIXES.map(a=>[a.id,a.unit] as [string,string]),['attack_pct','relative_percent']]);
   if(new Set(p.innate.map(i=>i.stat)).size!==p.innate.length||p.innate.some(i=>allowed.get(i.stat)!==i.unit||!Array.isArray(i.blockers)))fail('invalid_simplified_innate');
  }
  pieces.add(t.pieceId);
  byRecipe.set(t.recipeId,{version:CORE_ASSEMBLY_VERSION,rollVersion,catalogueDigest:candidateDigest,templateCatalogueDigest,terms:t,template:p,identity:{recipeId:t.recipeId,pieceId:t.pieceId,tier:t.tier,templateDigest,recipeTermsDigest:r.termsDigest}});
 }
 if(rare!==20||bp.size!==4)fail('invalid_blueprint_coverage');
 return Object.freeze({count:byRecipe.size,lookup(recipeId:string){const c=byRecipe.get(recipeId);return c?structuredClone(c):undefined;}});
}
