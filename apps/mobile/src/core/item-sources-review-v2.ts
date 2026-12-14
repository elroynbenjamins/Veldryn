import {GATHERING_CAREER_RESOURCES_V2} from '../content/gathering-career-reference-v2';
import {CRAFTING_PLANS_V2} from '../content/crafting-plans-reference-v2';
import {ITEMS} from '../content/items';
import {GATHERING,RECIPES} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';
import {MONSTERS} from '../content/monsters';
import {WORLD_ZONES} from '../content/world-map';
import {dungeonMaterialSourcesForItem} from '../content/dungeon-material-sources';
import {dungeonEquipmentSourcesForItem} from '../content/dungeon-equipment-sources';
export const readableIdV2=(id:string)=>id.replace(/^EQ2_GATHER_REVIEW_T\d+_/,'').replace(/^EQ2_(?:GATHER_)?/,'').replace(/_OUTPUT$/,'').split('_').map(s=>s.charAt(0).toUpperCase()+s.slice(1).toLowerCase()).join(' ');
export function itemSourcesReviewV2(id:string){
 const resource=GATHERING_CAREER_RESOURCES_V2.find(r=>r.id===id);
 const recipes=CRAFTING_PLANS_V2.filter(p=>p.outputId===id);
 const uses=CRAFTING_PLANS_V2.filter(p=>p.inputs.some(i=>i.itemId===id));
 // Current-game catalogue is separate from the proposed 2.0 source and
 // requires no invented player state. Never imply travel/crafting entitlement.
 const legacyRecipes=RECIPES.filter(r=>r.output.itemId===id);
 const legacyGathering=[...GATHERING,...HERB_NODES].filter(r=>r.itemId===id);
 const legacyMonsters=MONSTERS.filter(m=>m.drops.some(d=>d.itemId===id));
 const legacyDungeons=dungeonMaterialSourcesForItem(id);
 // Equipment 2.0 dungeon drops are a separate lane from material rewards, so they
 // stay in their own field rather than being folded into the material sources.
 const dungeonEquipment=dungeonEquipmentSourcesForItem(id);
 return {id,name:resource?.name??ITEMS.find(i=>i.id===id)?.name??readableIdV2(id),resource,recipes,uses,legacyRecipes,legacyGathering,legacyMonsters,legacyDungeons,dungeonEquipment,legacyRegion:(zoneId:string)=>WORLD_ZONES.find(z=>z.id===zoneId)?.name??zoneId};
}
/** Stack stores exact IDs; no recursion or implicit aggregation of alternative routes. */
export function pushMaterialReviewV2(path:readonly string[],id:string){
 if(!id||path.includes(id)||path.length>=12)return [...path];
 return [...path,id];
}
