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
export interface CoreCatalogue {readonly rareOverlayDigest?:string;readonly baseRecipeDigest?:string;lookup(recipeId:string):CoreContract|undefined;lookupBlueprint?(blueprintId:string):CoreContract|undefined;lookupPiece?(pieceId:string):CoreContract|undefined;count:number}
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
 const byBlueprint=new Map<string,CoreContract>();
 for(const c of [...byRecipe.values()].sort((a,b)=>a.terms.recipeId.localeCompare(b.terms.recipeId)))if(c.terms.blueprintId&&!byBlueprint.has(c.terms.blueprintId))byBlueprint.set(c.terms.blueprintId,c);
 const byPieceContract=new Map([...byRecipe.values()].map(c=>[c.terms.pieceId,c]));
 return Object.freeze({count:byRecipe.size,lookupPiece(pieceId:string){const c=byPieceContract.get(pieceId);return c?structuredClone(c):undefined;},lookup(recipeId:string){const c=byRecipe.get(recipeId);return c?structuredClone(c):undefined;},lookupBlueprint(blueprintId:string){const c=byBlueprint.get(blueprintId);return c?structuredClone(c):undefined;}});
}

/** Optional disabled rare overlay extension. The original 469 contracts keep
 * their exact digests; only the 12 T5 individual contracts use overlay digests.
 * Three retained historical traits remain unimplemented and are NOT registered here.
 * No live manifest, blueprint roll policy or equip route is changed. */
export const CORE_RARE_OVERLAY_RELEASED=false as const;
const rareIndividuals=[{"pieceId":"EQ2_RARE_T5_WEAPON_IRONWARDEN","blueprintId":"EQ2_BP_RARE_T5_WEAPON_IRONWARDEN","referencePieceId":"EQ2_WEAPON_T5_IRONWARDEN","innate":{"stat":"attack_pct","value":2.5,"unit":"relative_percent"},"signature":"EQ2_FROSTBOUND_INSIGNIA","name":"Rimeguard Oathblade","wearLevel":56},{"pieceId":"EQ2_RARE_T5_WEAPON_BASTION","blueprintId":"EQ2_BP_RARE_T5_WEAPON_BASTION","referencePieceId":"EQ2_WEAPON_T5_BASTION","innate":{"stat":"attack_pct","value":2.5,"unit":"relative_percent"},"signature":"EQ2_FROSTBOUND_INSIGNIA","name":"Glacier Bastion Shieldblade","wearLevel":56},{"pieceId":"EQ2_RARE_T5_WEAPON_DREADGUARD","blueprintId":"EQ2_BP_RARE_T5_WEAPON_DREADGUARD","referencePieceId":"EQ2_WEAPON_T5_DREADGUARD","innate":{"stat":"penetration_pp","value":1.5,"unit":"percentage_points"},"signature":"EQ2_SNOWHORN_HORN","name":"Winterchain Scourge","wearLevel":56},{"pieceId":"EQ2_RARE_T5_WEAPON_WAYFINDER","blueprintId":"EQ2_BP_RARE_T5_WEAPON_WAYFINDER","referencePieceId":"EQ2_WEAPON_T5_WAYFINDER","innate":{"stat":"accuracy_pp","value":2,"unit":"percentage_points"},"signature":"EQ2_RIME_FANG","name":"Whiteshadow Bow","wearLevel":56},{"pieceId":"EQ2_RARE_T5_WEAPON_RAVAGER","blueprintId":"EQ2_BP_RARE_T5_WEAPON_RAVAGER","referencePieceId":"EQ2_WEAPON_T5_RAVAGER","innate":{"stat":"crit_damage_pct","value":3,"unit":"relative_percent"},"signature":"EQ2_SNOWHORN_HORN","name":"Avalanche Edge","wearLevel":56},{"pieceId":"EQ2_RARE_T5_WEAPON_HEXWEAVER","blueprintId":"EQ2_BP_RARE_T5_WEAPON_HEXWEAVER","referencePieceId":"EQ2_WEAPON_T5_HEXWEAVER","innate":{"stat":"ability_damage_pct","value":3,"unit":"relative_percent"},"signature":"EQ2_RIMECAP_HEART","name":"Aurora Hexwand","wearLevel":56},{"pieceId":"EQ2_RARE_T5_WEAPON_KNIFE_DANCER","blueprintId":"EQ2_BP_RARE_T5_WEAPON_KNIFE_DANCER","referencePieceId":"EQ2_WEAPON_T5_KNIFE_DANCER","innate":{"stat":"crit_rate_pp","value":1.5,"unit":"percentage_points"},"signature":"EQ2_RIME_FANG","name":"Rimefang Twins","wearLevel":56},{"pieceId":"EQ2_RARE_T5_WEAPON_DAWNKEEPER","blueprintId":"EQ2_BP_RARE_T5_WEAPON_DAWNKEEPER","referencePieceId":"EQ2_WEAPON_T5_DAWNKEEPER","innate":{"stat":"forge_healing_power_pct","value":3,"unit":"relative_percent"},"signature":"EQ2_FROSTBOUND_INSIGNIA","name":"Dawnfrost Mace","wearLevel":56},{"pieceId":"EQ2_RARE_T5_WEAPON_STONECALLER","blueprintId":"EQ2_BP_RARE_T5_WEAPON_STONECALLER","referencePieceId":"EQ2_WEAPON_T5_STONECALLER","innate":{"stat":"forge_healing_power_pct","value":3,"unit":"relative_percent"},"signature":"EQ2_RIMECAP_HEART","name":"Whitepine Resonance Staff","wearLevel":56},{"pieceId":"EQ2_RARE_T5_WINTERBASTION_RING","blueprintId":"EQ2_BP_RARE_T5_WINTERBASTION_RING","referencePieceId":"EQ2_LAUNCH_T5_RIMEWATCH_RING","innate":{"stat":"max_hp_pct","value":3,"unit":"relative_percent"},"signature":"EQ2_FROSTBOUND_INSIGNIA","name":"Winterbastion Ring","wearLevel":56},{"pieceId":"EQ2_RARE_T5_RIMEHUNTER_PENDANT","blueprintId":"EQ2_BP_RARE_T5_RIMEHUNTER_PENDANT","referencePieceId":"EQ2_LAUNCH_T5_FARWIND_AMULET","innate":{"stat":"crit_rate_pp","value":1.5,"unit":"percentage_points"},"signature":"EQ2_RIME_FANG","name":"Rimehunter Pendant","wearLevel":56},{"pieceId":"EQ2_RARE_T5_AURORA_HEART","blueprintId":"EQ2_BP_RARE_T5_AURORA_HEART","referencePieceId":"EQ2_LAUNCH_T5_DAWNWEAVE_AMULET","innate":{"stat":"forge_healing_power_pct","value":3,"unit":"relative_percent"},"signature":"EQ2_RIMECAP_HEART","name":"Aurora Heart Amulet","wearLevel":56}] as const;
type RareOverlayRow={terms:CoreTerms;termsDigest:string;template:CoreTemplate['template'];baseBudgetMultiplier:number;innate:{stat:string;value:number;unit:string}|null;trait:unknown;referencePieceId:string;referenceTermsDigest:string;referenceTemplateDigest:string;signature:string;mayRegister:false;mayStart:false;mayMint:false;mayDrop:false;mayLearn:false;mayTrade:false;combatReady:false};
type RareOverlay={schema:string;status:string;releaseEnabled:false;baseRecipeDigest:string;baseTemplateDigest:string;digest:string;rows:RareOverlayRow[]};
export function extendDisabledCoreRareCatalogueQA(base:CoreCatalogue,overlayText:string,expected:{overlayDigest:string;recipeDigest:string;templateDigest:string}):CoreCatalogue{
 const overlay=JSON.parse(overlayText) as RareOverlay,{digest:overlayDigest,...body}=overlay;
 if(!digest(expected.overlayDigest)||!digest(expected.recipeDigest)||!digest(expected.templateDigest)||overlayDigest!==expected.overlayDigest||coreDigest(body)!==overlayDigest||overlay.baseRecipeDigest!==expected.recipeDigest||overlay.baseTemplateDigest!==expected.templateDigest)return fail('rare_overlay_digest');
 if(base.count!==469||!base.lookupPiece||!base.lookupBlueprint||overlay.schema!=='eq2-rare-standalone-candidate-v1'||overlay.status!=='STAGED_DISABLED_NOT_AUTHORIZED'||overlay.releaseEnabled!==false||!Array.isArray(overlay.rows)||overlay.rows.length!==15||overlay.rows.filter(r=>r.trait!==null).length!==3)return fail('rare_overlay_scope');
 const rows=new Map(overlay.rows.map(r=>[r.terms.pieceId,r]));if(rows.size!==15)return fail('rare_overlay_identity');
 const blocked=overlay.rows.filter(r=>r.trait!==null);
 const expectedBlocked=["EQ2_RARE_T2_IRONROOT_GUARD","EQ2_RARE_T4_SPELLTHREAD_ECHO","EQ2_RARE_T4_STEADFAST_ANCHOR"];
 if(blocked.map(r=>r.terms.pieceId).sort().join('|')!==expectedBlocked.join('|')||
 blocked.some(r=>r.mayRegister!==false||r.mayStart!==false||r.mayMint!==false||r.mayDrop!==false||r.mayLearn!==false||r.mayTrade!==false||r.combatReady!==false))return fail('rare_overlay_scope');
 const extra=new Map<string,CoreContract>(),pieces=new Map<string,CoreContract>(),blueprints=new Map<string,CoreContract>();
 const candidates:Omit<CoreContract,'templateCatalogueDigest'>[]=[];
 for(const a of rareIndividuals){
  const r=rows.get(a.pieceId),ref=base.lookupPiece(a.referencePieceId);
  if(!r||!ref||ref.catalogueDigest!==expected.recipeDigest||ref.templateCatalogueDigest!==expected.templateDigest||ref.terms.tier!==5||ref.terms.blueprintRequired||base.lookupPiece(a.pieceId)||base.lookupBlueprint(a.blueprintId))return fail('rare_overlay_reference');
  const t=r.terms,p=r.template,innate=r.innate;
  if(r.trait!==null||r.baseBudgetMultiplier!==.96||r.referencePieceId!==a.referencePieceId||r.referenceTermsDigest!==ref.identity.recipeTermsDigest||r.referenceTemplateDigest!==ref.identity.templateDigest||r.signature!==a.signature||coreDigest(t)!==r.termsDigest||r.mayRegister!==false||r.mayStart!==false||r.mayMint!==false||r.mayDrop!==false||r.mayLearn!==false||r.mayTrade!==false||r.combatReady!==false)return fail('rare_overlay_contract');
  const {setId,...referenceTemplate}=ref.template.template;
  if(coreDigest(p)!==coreDigest({...referenceTemplate,id:a.pieceId,name:a.name})||p.setId!==undefined)return fail('rare_overlay_template');
  if(t.recipeId!==a.pieceId+'_FOUNDATION_REVIEW'||t.pieceId!==a.pieceId||t.tier!==5||t.route!=='foundation'||t.profession!==ref.terms.profession||t.professionLevel!==ref.terms.professionLevel||t.craftCombatLevelRequired!==0||t.wearLevelCandidate!==a.wearLevel||t.wearLevelCandidate<ref.terms.wearLevelCandidate||t.blueprintRequired!==true||t.blueprintId!==a.blueprintId||t.gold!==Math.max(ref.terms.gold,Math.round(ref.terms.gold*1.15/100)*100)||t.seconds!==Math.ceil(ref.terms.seconds*1.15)||t.seconds>108000||t.xp!==ref.terms.xp)return fail('rare_overlay_terms');
  if(!Array.isArray(t.inputs)||!t.inputs.length||new Set(t.inputs.map(i=>i.itemId)).size!==t.inputs.length||t.inputs.some(i=>!id(i.itemId)||!pos(i.quantity)||base.lookupPiece!(i.itemId)||rows.has(i.itemId))||t.inputs.find(i=>i.itemId===a.signature)?.quantity!==1||!Array.isArray(t.rareSignatureIds)||t.rareSignatureIds.length>1||t.rareSignatureIds.some(i=>!id(i)))return fail('rare_overlay_inputs');
  if(!innate||innate.stat!==a.innate.stat||innate.unit!==a.innate.unit||innate.value!==a.innate.value)return fail('rare_overlay_innate');
  const round=(n:number)=>Math.round(n*100)/100;
  const stats=ref.template.baseStats;
  const templateBody={template:structuredClone(p),baseStats:{attack:round(stats.attack*.96),defense:round(stats.defense*.96),hp:round(stats.hp*.96)},innate:[{...innate,scaleWithRarityOrQuality:false as const,blockers:[]}],recipeTermsDigest:r.termsDigest,blueprintId:t.blueprintId,wearLevelCandidate:t.wearLevelCandidate,mayRegister:false as const,mayMint:false as const,mayEquip:false as const,combatReady:false as const};
  const template:CoreTemplate={...templateBody,templateDigest:coreDigest(templateBody)};
  candidates.push({version:CORE_ASSEMBLY_VERSION,rollVersion:CORE_ROLL_VERSION,catalogueDigest:overlayDigest,terms:structuredClone(t),template,identity:{recipeId:t.recipeId,pieceId:t.pieceId,tier:t.tier,templateDigest:template.templateDigest,recipeTermsDigest:r.termsDigest}});
 }
 const templateCatalogueDigest=coreDigest(['eq2-rare-overlay-template-v1',expected.templateDigest,overlayDigest,candidates.map(c=>c.identity)]);
 for(const c of candidates){const contract:CoreContract={...c,templateCatalogueDigest};extra.set(c.terms.recipeId,contract);pieces.set(c.terms.pieceId,contract);blueprints.set(c.terms.blueprintId!,contract);}
 const copy=(c:CoreContract|undefined)=>c?structuredClone(c):undefined;
 return Object.freeze({count:base.count+extra.size,rareOverlayDigest:overlayDigest,baseRecipeDigest:expected.recipeDigest,lookup(recipeId:string){return copy(extra.get(recipeId))??base.lookup(recipeId);},lookupPiece(pieceId:string){return copy(pieces.get(pieceId))??base.lookupPiece!(pieceId);},lookupBlueprint(blueprintId:string){return copy(blueprints.get(blueprintId))??base.lookupBlueprint!(blueprintId);}});
}
