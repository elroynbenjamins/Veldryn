/** Quote-only, no inventory writes or reward grants. */
import {scoutingFoodTerms} from './companion-provisions';
import {scoutingMissionQuote} from './exploration-scouting-missions-review';
import type {CompanionStaminaFoodSelection} from './companion-stamina-selection';
import {rolloverCompanionAssignmentStatuses} from '../../../../backend/src/server/companions/assignments';
import {scoutingCampCapacitySources} from '../../../../backend/src/server/exploration/scouting-camp-capacity';
import {COMPANION_EXPEDITION_PEN_DURATION_REDUCTION} from '../../../../backend/src/server/companions/content';
import type {ScoutAuthority,ScoutReceipt,ScoutState} from './exploration-scouting-review';
type Quote=Extract<ReturnType<typeof scoutingMissionQuote>,{ok:true}>;
export function scoutingCampOverview(state:ScoutState,authority:ScoutAuthority,receipts:readonly ScoutReceipt[],pensLevel:number,now:number){
 const legacy=rolloverCompanionAssignmentStatuses(authority.legacyAssignments,now);
 const camps=(authority.campAssignments??[]).filter(a=>a.accountId===state.accountId&&a.status==='active');
 const training=receipts.filter(a=>a.accountId===state.accountId&&a.status==='active');
 const active=legacy.filter(a=>a.status==='active').length+camps.filter(a=>a.endsAt>now).length;
 const sources=scoutingCampCapacitySources(pensLevel,state.explorationLevel),capacity=sources.total;
 return {capacity,active,free:Math.max(0,capacity-active),facilitySlots:sources.facility,milestoneSlots:sources.milestones,nextMilestoneLevel:sources.nextMilestoneLevel,durationReduction:COMPANION_EXPEDITION_PEN_DURATION_REDUCTION[pensLevel]??0,
  xpSlotBusy:training.length>0||camps.some(a=>a.explorationXp>0),
  legacyClaims:legacy.filter(a=>a.status==='completed').map(a=>({id:a.assignmentId,missionId:a.missionId,claimKind:'legacy' as const})),
  campClaims:camps.filter(a=>a.endsAt<=now).map(a=>({id:a.assignmentId,missionId:a.missionId,characterId:a.characterId,claimKind:'scouting' as const}))};
}
export function scoutingProvisionQuote(quote:Pick<Quote,'costs'|'healingHpRequired'>,balances:{gold:number;materials:Readonly<Record<string,number>>},food:readonly CompanionStaminaFoodSelection[]){
 const fail=(reason:string)=>({ok:false as const,reason});
 if(!Number.isSafeInteger(balances.gold)||balances.gold<quote.costs.gold)return fail('missing_gold');
 const required:Record<string,number>={...quote.costs.materials};let hp=0;
 try{const terms=scoutingFoodTerms(food);hp=terms.healingHp;for(const [id,n] of Object.entries(terms.quantities)){required[id]=(required[id]??0)+n;if(!Number.isSafeInteger(required[id]))return fail('invalid_food');}}catch{return fail('invalid_food');}
 if(hp<quote.healingHpRequired)return fail('missing_stamina');
 for(const [id,qty] of Object.entries(required))if(!Number.isSafeInteger(balances.materials[id]??0)||(balances.materials[id]??0)<qty)return fail('missing_material:'+id);
 return {ok:true as const,goldCost:quote.costs.gold,materialCosts:required,healingHp:hp,extraStaminaBonus:0 as const,issued:false as const};
}
