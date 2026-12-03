import {GATHERING_CAREER_RESOURCES_V2} from '../content/gathering-career-reference-v2';
import {CRAFTING_PLANS_V2} from '../content/crafting-plans-reference-v2';
export const readableIdV2=(id:string)=>id.replace(/^EQ2_GATHER_REVIEW_T\d+_/,'').replace(/^EQ2_(?:GATHER_)?/,'').replace(/_OUTPUT$/,'').split('_').map(s=>s.charAt(0).toUpperCase()+s.slice(1).toLowerCase()).join(' ');
export function itemSourcesReviewV2(id:string){
 const resource=GATHERING_CAREER_RESOURCES_V2.find(r=>r.id===id);
 const recipes=CRAFTING_PLANS_V2.filter(p=>p.outputId===id);
 const uses=CRAFTING_PLANS_V2.filter(p=>p.inputs.some(i=>i.itemId===id));
 return {id,name:resource?.name??readableIdV2(id),resource,recipes,uses};
}
/** Stack stores exact IDs; no recursion or implicit aggregation of alternative routes. */
export function pushMaterialReviewV2(path:readonly string[],id:string){
 if(!id||path.includes(id)||path.length>=12)return [...path];
 return [...path,id];
}
