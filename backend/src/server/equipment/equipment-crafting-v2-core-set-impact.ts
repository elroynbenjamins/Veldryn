/** T5 source-authored set milestones, read-only and digest pinned. No
 * inferred thresholds, legacy-family aliasing or reactive effect execution.
 */
import {coreDigest} from './equipment-crafting-v2-core-catalogue';
import type {ApprovedSetStatEffectV2} from '../combat/v2/equipment-set-effects';
import type {SimplifiedSetBonusQA} from '../combat/v2/equipment-affixes';
type Rule=ApprovedSetStatEffectV2;
type Threshold={pieces:number;kind:string;statCandidate:readonly Rule[]|null;simplifiedStatCandidate?:readonly SimplifiedSetBonusQA[];original:unknown;reauthored:unknown;mayActivate:false};
type Member={id:string;slot:string;dungeonExclusive:boolean;mayEquip:false};
type SetRow={setId:string;role:string;thresholds:readonly Threshold[];members:readonly Member[];mayActivate:false};
type Report={releaseEnabled:false;rollPolicy?:string;recipeCatalogueDigest:string;templateCatalogueDigest:string;sets:number;thresholdCount:number;rows:readonly SetRow[]};
export type SetMemberEvidenceQA={itemId:string;slot:string;setId:string|null;recipeCatalogueDigest:string;templateCatalogueDigest:string};
const fail=(s:string):never=>{throw Error('eq2_set_impact_'+s);};
const digest=(s:unknown):s is string=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
// Exact source-authored T5 conditional thresholds, audited against the
// pinned expansion and inherited rare set catalogues. This list conveys
// NO execution authority. Frostclasp reauthoring and dungeon Bellwake
// intentionally stay blocked, as do unauthored or historical drafts.
const permanentPreviewConditionalIds=new Set([
 'eq2_t5_oathplate:4','eq2_t5_rimewatch:4','eq2_t5_rimewatch:6',
 'eq2_t5_rimebrand:4','eq2_t5_snowveil:3','eq2_t5_whitefang:3',
 'eq2_t5_farwind:4','eq2_t5_nightglass:4','eq2_t5_avalanche:4','eq2_t5_avalanche:6',
 'eq2_t5_dawnweave:4','eq2_t5_stormthread:3','eq2_t5_winterroot:4','eq2_t5_winterroot:6','eq2_t5_echohide:4',
 'eq2_combo_t5_stonewinter_frame:2','eq2_combo_t5_glacier_talons:2','eq2_combo_t5_astral_rime:2',
 'eq2_combo_t5_dawnmender_chain:2','eq2_combo_t5_runeforge_link:2',
 'eq2_rare_t5_shardrunner:4','eq2_rare_t5_dawnspire:4','eq2_rare_t5_dawnspire:6',
 'eq2_rare_t5_citadel:4','eq2_rare_t5_citadel:6','eq2_rare_t5_bloodsteel:4'
]);
function conditionalOnly(setId:string,t:Threshold,audit:SetImpactAuditQA|undefined):boolean{
 if(audit?.rollPolicy!=='eq2-core-roll-candidate-v2'||!permanentPreviewConditionalIds.has(setId+':'+t.pieces)||
 t.kind!=='REACTIVE_ENGINE_REQUIRED'||t.statCandidate!==null||t.simplifiedStatCandidate!==undefined||
 !t.original||typeof t.original!=='object')return false;
 const source=t.original as Record<string,unknown>,icd=source.icdSeconds??source.internalCooldownSeconds;
 // Exact pinned audit has a positive authored internal cooldown, not a
 // merely inferred trigger or a static effect with an ambiguous unit.
 return typeof source.effect==='string'&&source.effect.length>0&&typeof icd==='number'&&Number.isFinite(icd)&&icd>0;
}
export function loadSetImpactAuditQA(text:string,expectedDigest:string,recipeDigest:string,templateDigest:string){
 if(process.env.NODE_ENV==='production')return fail('disabled');
 const r=JSON.parse(text) as Report;
 if(!digest(expectedDigest)||!digest(recipeDigest)||!digest(templateDigest)||coreDigest(r)!==expectedDigest||r.releaseEnabled!==false||r.recipeCatalogueDigest!==recipeDigest||r.templateCatalogueDigest!==templateDigest||!Array.isArray(r.rows as unknown)||r.sets!==r.rows.length||r.thresholdCount!==r.rows.reduce((n,s)=>n+s.thresholds.length,0))return fail('audit_mismatch');
 const map=new Map<string,SetRow>(),members=new Set<string>();
 if(r.rollPolicy!==undefined&&r.rollPolicy!=='eq2-core-roll-candidate-v2')return fail('invalid_roll_policy');
 for(const s of r.rows){
  if(map.has(s.setId)||s.mayActivate!==false||s.members.length<2||new Set(s.members.map(m=>m.slot)).size!==s.members.length||new Set(s.thresholds.map(t=>t.pieces)).size!==s.thresholds.length)return fail('invalid_set');
  for(const m of s.members){if(members.has(m.id)||m.mayEquip!==false||typeof m.dungeonExclusive!=='boolean')return fail('invalid_member');members.add(m.id);}
  for(const t of s.thresholds){
   if(t.mayActivate!==false||!Number.isSafeInteger(t.pieces)||t.pieces<2||t.pieces>s.members.length)return fail('invalid_threshold');
   if(t.kind==='SIMPLIFIED_STATIC_STAT_CANDIDATE'){
    const rules=t.simplifiedStatCandidate;
    if(r.rollPolicy!=='eq2-core-roll-candidate-v2'||!Array.isArray(rules)||rules.length!==1||rules.some(x=>x.thresholdId!==s.setId+':'+t.pieces||!['speed','abilityPower'].includes(x.stat)||!Number.isFinite(x.value)||x.value<=0||x.value>.04)||!Array.isArray(t.statCandidate)||t.statCandidate.some(x=>!['maxHp','attackPower','defense'].includes(x.stat)||x.mode!=='relative'||!Number.isFinite(x.value)||x.value<=0||x.value>1))return fail('invalid_simplified_rule');
   }else if(t.simplifiedStatCandidate!==undefined)return fail('unexpected_simplified_rule');
   if(t.kind==='STATIC_STAT_CANDIDATE'&&(!Array.isArray(t.statCandidate as unknown)||!t.statCandidate||!t.statCandidate.length||t.statCandidate.some(x=>!['maxHp','attackPower','defense'].includes(x.stat)||x.mode!=='relative'||!Number.isFinite(x.value)||x.value<=0||x.value>1)))return fail('invalid_static_rule');
  }
  map.set(s.setId,s);
 }
 return Object.freeze({recipeDigest,templateDigest,rollPolicy:r.rollPolicy,lookup:(id:string)=>{const s=map.get(id);return s?structuredClone(s):undefined;}});
}
export type SetImpactAuditQA=ReturnType<typeof loadSetImpactAuditQA>;
export function projectSetImpactQA(before:readonly SetMemberEvidenceQA[],after:readonly SetMemberEvidenceQA[],audit?:SetImpactAuditQA){
 const count=(items:readonly SetMemberEvidenceQA[])=>{
  const counts=new Map<string,number>(),slots=new Set<string>();
  for(const i of items){
   if(slots.has(i.slot))return fail('duplicate_slot');slots.add(i.slot);
   if(audit&&(i.recipeCatalogueDigest!==audit.recipeDigest||i.templateCatalogueDigest!==audit.templateDigest))return fail('catalogue_mismatch');
   if(!i.setId)continue;
   const s=audit?.lookup(i.setId);
   if(s&&!s.members.some(m=>m.id===i.itemId&&m.slot===i.slot&&!m.dungeonExclusive))return fail('member_mismatch');
   counts.set(i.setId,(counts.get(i.setId)??0)+1);
  }
  return counts;
 };
 const a=count(before),b=count(after),beforeRules:Rule[]=[],afterRules:Rule[]=[],beforeSimplifiedRules:SimplifiedSetBonusQA[]=[],afterSimplifiedRules:SimplifiedSetBonusQA[]=[],pending:string[]=[],conditionalPending:string[]=[],blockingPending:string[]=[];
 const sets=[...new Set([...a.keys(),...b.keys()])].sort().map(setId=>{
  const old=a.get(setId)??0,next=b.get(setId)??0,s=audit?.lookup(setId);
  if(!s&&Math.max(old,next)>=2){const id=setId+':unverified_thresholds';pending.push(id);blockingPending.push(id);}
  const milestones=(s?.thresholds??[]).map(t=>{
   const was=old>=t.pieces,will=next>=t.pieces;
   const staticRule=['STATIC_STAT_CANDIDATE','SIMPLIFIED_STATIC_STAT_CANDIDATE'].includes(t.kind)&&t.statCandidate!==null;
   const conditional=conditionalOnly(setId,t,audit);
   if(was||will){
    if(!staticRule){const id=setId+':'+t.pieces;pending.push(id);(conditional?conditionalPending:blockingPending).push(id);}
    else {if(was){beforeRules.push(...t.statCandidate!);beforeSimplifiedRules.push(...(t.simplifiedStatCandidate??[]));}if(will){afterRules.push(...t.statCandidate!);afterSimplifiedRules.push(...(t.simplifiedStatCandidate??[]));}}
   }
   return {pieces:t.pieces,beforeReached:was,afterReached:will,change:was===will?'unchanged' as const:will?'gained' as const:'lost' as const,kind:t.kind,original:t.original,reauthored:t.reauthored,staticCandidate:staticRule?t.statCandidate:null,simplifiedStaticCandidate:staticRule?t.simplifiedStatCandidate??[]:[],conditionalOnly:conditional,appliedLive:false as const};
  });
  return {setId,before:old,after:next,memberCount:s?.members.length??null,thresholdsVerified:!!s,milestones};
 });
 return {sets,beforeRules,afterRules,beforeSimplifiedRules,afterSimplifiedRules,pending,conditionalPending,blockingPending,canPreviewStatic:pending.length===0,canPreviewPermanent:blockingPending.length===0,releaseEnabled:false as const};
}
