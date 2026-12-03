import {LEGACY_V33_NEW_ACQUISITION_RETIRED,isLegacyV33EquipmentId,legacyV33CraftStartDenied,filterNewLegacyV33RewardCandidates} from '../legacy-equipment-cutover';
function check(value:unknown,label:string){if(!value)throw new Error(label);}
check(LEGACY_V33_NEW_ACQUISITION_RETIRED===false,'hard-off release fence');
for(const id of ['T1P_001','T5P_799','T5X_019','T9X_999']){
 check(isLegacyV33EquipmentId(id),id+' identity');
 check(!legacyV33CraftStartDenied(id),id+' pre-cutover');
 check(legacyV33CraftStartDenied(id,true),id+' post-cutover');
}
for(const id of ['T5_001','EQ2_FIELDBORN_GUARD_HELMET','COPPER_INGOT','T5P_799_EXTRA','T0P_001','T10P_001','NOVICE_HELMET','STARTER_SWORD']){
 check(!isLegacyV33EquipmentId(id),id+' non-V33');
 check(!legacyV33CraftStartDenied(id,true),id+' unaffected');
}
check(!legacyV33CraftStartDenied(undefined,true),'unknown recipe is validated by existing command path');
const rows=[{itemId:'T5P_799',quantity:1},{itemId:'COPPER_INGOT',quantity:2},{itemId:'EQ2_FIELDBORN_GUARD_HELMET',quantity:1}];
check(filterNewLegacyV33RewardCandidates(rows).length===3,'pre-cutover rewards unchanged');
const future=filterNewLegacyV33RewardCandidates(rows,true);
check(future.length===2&&future[0]===rows[1]&&future[1]===rows[2]&&rows.length===3,'post-cutover nonmutating candidate filter');
console.log('PASS: V33 new acquisition cutover policy (hard off; not reward or market authority)');
