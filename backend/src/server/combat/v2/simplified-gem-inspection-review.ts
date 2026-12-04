import {simplifiedGemPresentationReviewV2} from '../../equipment/gems/gem-catalog-v2-review';
import type {compileVerifiedSimplifiedCoreAffixesQA} from './equipment-affixes';
type Evidence=NonNullable<ReturnType<typeof compileVerifiedSimplifiedCoreAffixesQA>['simplifiedGemEvidence']>;
/** Private, source-verified worn copy preview. An absent socket is empty
 * only when this complete explicit effect-review snapshot is supplied. */
export function projectSimplifiedGemInspectionQA(e:Evidence,instanceId:string){
 if(process.env.NODE_ENV==='production'||!e.accountId.startsWith('QA_')||!e.characterId.startsWith('QA_')||
 e.releaseEnabled!==false||e.policy!=='gem-balance-simplified-stats-v2'||!e.effects||
 !Number.isSafeInteger(e.revision)||e.revision<1||!e.equippedInstanceIds.includes(instanceId)||
 !/^[a-f0-9]{64}$/.test(e.actorDigest)||!/^[a-f0-9]{64}$/.test(e.digest))throw Error('simplified_gem_inspection_scope');
 const catalogue=simplifiedGemPresentationReviewV2();
 const stat=e.sources.filter(s=>s.instanceId===instanceId);
 const effect=e.effects.effectSources.filter(s=>s.instanceId===instanceId);
 if(stat.length>1||effect.length>1)throw Error('simplified_gem_inspection_duplicate');
 const st=stat[0],ef=effect[0];
 const statDef=st&&catalogue.statGems.find(g=>st.gemId.startsWith('gem:'+g.familyId+':'));
 const effectDef=ef&&catalogue.effectGems.find(g=>g.familyId===ef.familyId);
 const group=ef&&e.effects.effectResonanceReview.families.find(g=>g.familyId===ef.familyId);
 if(st&&(!statDef||statDef.stat!==st.stat||statDef.unit!==st.unit)||ef&&(!effectDef||!group))throw Error('simplified_gem_inspection_identity');
 return {version:'eq2-simplified-gem-inspection-v2' as const,revision:e.revision,instanceId,releaseEnabled:false as const,
 stat:st&&statDef?{gemId:st.gemId,name:statDef.name,label:statDef.label,stat:st.stat,unit:st.unit,value:st.value,description:statDef.description}:null,
 effect:ef&&effectDef&&group?{gemId:ef.gemId,name:effectDef.name,description:effectDef.description,value:ef.candidateFraction!,
  copies:group.copies,resonance:effectDef.resonance,limitations:effectDef.limitations}:null};
}
