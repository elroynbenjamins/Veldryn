import {LAUNCH_PIECES_V2} from './equipment-v2-launch-preview.generated';
import type {LaunchRecipeTupleV2} from './equipment-v2-launch-preview-types';
import {eq2TierScaledRecipe} from './equipment-v2-ids';
import {EQ2_SHARED_OFFHAND_CANDIDATES,sharedOffhandBaseStats} from './equipment-v2-shared-offhand-contract';

/** Shared recipe rows on the integration branch. Use actual released tier economics.
 * Material templates are provisional pending economy validation. Production cutover
 * requires validation and matching client/server deployment.
 */
const rows=new Map(LAUNCH_PIECES_V2.map(row=>[row[0],row] as const));
export const EQ2_SHARED_OFFHAND_RECIPE_CANDIDATES=EQ2_SHARED_OFFHAND_CANDIDATES.map(p=>{
 const templateId='EQ2_OFFHAND_T'+p.tier+'_'+(p.profession==='smithing'?'IRONWARDEN':'HEXWEAVER');
 const source=rows.get(templateId),template=source?.[10];
 if(!source||!template||source[9]==null||template[1]!==p.profession||template[6]!==null)throw new Error('shared_offhand_recipe_template_missing:'+p.id);
 // Quivers use the same tier materials as bows, reduced to the ordinary offhand
 // recipe scale. Other archetypes initially use existing offhand material templates.
 const isQuiver=p.key==='QUIVER'||p.key==='REINFORCED_QUIVER';
 const bow=isQuiver?rows.get('EQ2_WEAPON_T'+p.tier+'_WAYFINDER')?.[10]:null;
 if(isQuiver&&!bow)throw new Error('shared_offhand_quiver_template_missing:'+p.id);
 const inputs=bow?bow[7].map(([id,q])=>[id,Math.max(1,Math.ceil(q*.8))] as const):template[7];
 const recipe:LaunchRecipeTupleV2=['CRAFT_'+p.id,p.profession,template[2],template[3],template[4],template[5],null,inputs];
 const scaled=eq2TierScaledRecipe(p.tier,{inputs:inputs.map(([itemId,quantity])=>({itemId,quantity}))});
 const base=sharedOffhandBaseStats(p.tier,p.profile);
 return {...p,classRestrictions:p.classes,wearLevel:source[9],baseStats:{attack:Math.round(base.attack),defense:Math.round(base.defense),hp:Math.round(base.hp)},recipe,
  effectiveInputs:scaled.inputs,sourceTemplateId:templateId,materialTemplateId:bow?'EQ2_WEAPON_T'+p.tier+'_WAYFINDER':templateId};
});
