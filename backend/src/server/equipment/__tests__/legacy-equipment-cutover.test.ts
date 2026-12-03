import {LEGACY_V33_REWARD_CUTOVER_AT_MS,allowNewLegacyCombatRoll} from '../../../../../apps/mobile/src/core/legacy-equipment-reward-boundary';
import {isLegacyV33EquipmentId,legacyV33CraftStartDenied,filterNewLegacyV33RewardCandidates} from '../legacy-equipment-cutover';
import {classifyLegacyEntitlementForReview,type EntitlementSource} from '../legacy-entitlement-cutover-review';
let passed=0;
function check(value:unknown,label:string){if(!value)throw Error(label);passed++;}
check(LEGACY_V33_REWARD_CUTOVER_AT_MS===null,'hard off');
const cut=1000;
for(const id of ['T1P_001','T5P_799','T5X_019','T9X_999']){
 check(isLegacyV33EquipmentId(id),id+' identity');
 check(!legacyV33CraftStartDenied(id,1001),id+' disabled');
 for(const time of [999,1000,1001]){
  check(legacyV33CraftStartDenied(id,time,cut)===!allowNewLegacyCombatRoll(id,time,cut),id+' shared boundary');
 }
}
for(const id of ['T5_001','EQ2_FIELDBORN_GUARD_HELMET','COPPER_INGOT','T5P_799_EXTRA','T0P_001','T10P_001','NOVICE_HELMET','STARTER_SWORD']){
 check(!isLegacyV33EquipmentId(id),id+' unaffected identity');
 check(!legacyV33CraftStartDenied(id,1001,cut),id+' unaffected craft');
}
check(!legacyV33CraftStartDenied(undefined,1001,cut),'unknown recipe follows old validation');
for(const time of [NaN,Infinity,-1,999.5]){
 let failed=false;try{legacyV33CraftStartDenied('T5P_799',time,cut)}catch{failed=true;}
 check(failed,'invalid server clock');
}
const rows=[{itemId:'T5P_799',quantity:1},{itemId:'COPPER_INGOT',quantity:2},{itemId:'EQ2_FIELDBORN_GUARD_HELMET',quantity:1}];
check(filterNewLegacyV33RewardCandidates(rows,999,cut).length===3,'before');
const future=filterNewLegacyV33RewardCandidates(rows,1000,cut);
check(future.length===2&&future[0]===rows[1]&&future[1]===rows[2]&&rows.length===3,'nonmutating new selection');
for(const source of ['dungeon','world_boss','party_event'] as const satisfies readonly EntitlementSource[]){
 const itemId='T5P_799';
 const evaluate=(stage:'new_selection'|'frozen_entitlement'|'committed_receipt',earnedAtMs:number|undefined,verifiedFrozenRecord?:boolean)=>classifyLegacyEntitlementForReview({source,stage,itemId,earnedAtMs,verifiedFrozenRecord},cut);
 for(const stage of ['frozen_entitlement','committed_receipt'] as const){
  check(evaluate(stage,999,true).disposition==='preserve_existing_record',source+' preserve');
  check(evaluate(stage,1000,true).disposition==='manual_reconciliation',source+' anomalous existing');
  check(evaluate(stage,999,false).disposition==='manual_reconciliation',source+' no evidence');
  check(evaluate(stage,undefined,true).disposition==='manual_reconciliation',source+' missing clock');
  check(evaluate(stage,999,true).authorization===false,source+' nonauthorizing');
 }
 check(evaluate('new_selection',999).disposition==='eligible_new_selection',source+' before');
 check(evaluate('new_selection',1000).disposition==='retire_new_selection',source+' at cutoff');
 check(evaluate('new_selection',undefined).disposition==='manual_reconciliation',source+' missing time');
 check(classifyLegacyEntitlementForReview({source,stage:'new_selection',itemId:'COPPER_INGOT'},cut).disposition==='unchanged',source+' materials');
 check(evaluate('new_selection',1000).authorization===false,source+' nonauthorizing new');
}
console.log('PASS '+passed+' shared cutoff and entitlement classification assertions');
