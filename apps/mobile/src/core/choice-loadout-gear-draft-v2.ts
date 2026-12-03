/** Private UI helpers; never calculate combat stats or grant equipment. */
import type {LoadoutGearV2,LoadoutGearOptionV2,LoadoutGearSlotV2,GearDisplayRowV2} from './choice-loadout-repository-v2';
export function gearDraftIssueV2(draft:LoadoutGearV2,options:readonly LoadoutGearOptionV2[]):string|null{
 const ids=Object.values(draft);
 if(new Set(ids).size!==ids.length)return 'Review duplicate equipment.';
 if(Object.entries(draft).some(([slot,id])=>!options.some(o=>o.instanceId===id&&o.slot===slot&&o.eligible)))return 'Review unavailable equipment.';
 if(draft.offhand&&(!draft.weapon||options.find(o=>o.instanceId===draft.weapon)?.display?.hands!=='one'))return 'Offhand requires a one-handed weapon.';
 return null;
}
export function changeGearDraftV2(draft:LoadoutGearV2,options:readonly LoadoutGearOptionV2[],slot:LoadoutGearSlotV2,id:string|null):LoadoutGearV2|null{
 if(id!==null&&!options.some(o=>o.instanceId===id&&o.slot===slot&&o.eligible&&o.display!==null))return null;
 if(id!==null&&Object.entries(draft).some(([s,v])=>s!==slot&&v===id))return null;
 const next={...draft};if(id===null)delete next[slot];else next[slot]=id;
 // Do not silently remove an offhand when changing the weapon. Save validation
 // requires a deliberate correction.
 return next;
}
export function sameGearDraftV2(a:LoadoutGearV2,b:LoadoutGearV2){return Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>b[k as LoadoutGearSlotV2]===v);}
export function compareGearRowsV2(current:readonly GearDisplayRowV2[],candidate:readonly GearDisplayRowV2[]){
 // Compare exact keys AND units; never merge different bonus categories.
 const keys=[...new Set([...current,...candidate].map(r=>r.key+'|'+r.unit))];
 return keys.map(k=>{const a=current.find(r=>r.key+'|'+r.unit===k),b=candidate.find(r=>r.key+'|'+r.unit===k);return {id:k,label:b?.label??a?.label??'',unit:b?.unit??a?.unit??'flat',current:a?.value??null,candidate:b?.value??null};});
}
