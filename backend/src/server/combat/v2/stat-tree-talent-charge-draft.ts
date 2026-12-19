/** Per-node charge state. A refresh on action N must not erase a charge
 * from N-1 before N's direct hit/heal resolves. The new charge cannot be
 * consumed by N, even when N has multiple targets or effect resolutions.
 * Room boundaries deliberately discard both slots.
 */
type Charge={amount:number;expiresAt:number;primedAction:number};
export type TalentChargeStateDraft={active?:Charge;pending?:Charge};
export type TalentChargePolicyDraft=Readonly<{cap:number;additive:boolean}>;
const merge=(a:number,b:number,p:TalentChargePolicyDraft)=>Math.min(p.cap,p.additive?a+b:Math.max(a,b));
export function advanceTalentChargeDraft(state:TalentChargeStateDraft,now:number,action:number,policy:TalentChargePolicyDraft){
 if(state.active&&state.active.expiresAt<=now)delete state.active;
 if(state.pending&&state.pending.expiresAt<=now)delete state.pending;
 const pending=state.pending;
 if(pending&&action>pending.primedAction){
  state.active={...pending,amount:merge(state.active?.amount??0,pending.amount,policy)};
  delete state.pending;
 }
}
export function primeTalentChargeDraft(state:TalentChargeStateDraft,now:number,action:number,amount:number,durationMs:number,policy:TalentChargePolicyDraft){
 if(!Number.isFinite(amount)||amount<=0||!Number.isFinite(durationMs)||durationMs<=0)return false;
 advanceTalentChargeDraft(state,now,action,policy);
 if((state.active?.primedAction??-1)>action||(state.pending?.primedAction??-1)>action)return false;
 // Old charge remains available for the rest of this action. The refresh
 // becomes eligible only on a later action.
 if(state.active&&state.active.primedAction<action){
  state.pending={amount:merge(state.pending?.amount??0,amount,policy),expiresAt:now+durationMs,primedAction:action};
 }else{
  state.active={amount:merge(state.active?.amount??0,amount,policy),expiresAt:now+durationMs,primedAction:action};
 }
 return true;
}
export function takeTalentChargeDraft(state:TalentChargeStateDraft,now:number,action:number,policy:TalentChargePolicyDraft){
 advanceTalentChargeDraft(state,now,action,policy);
 if(!state.active||state.active.primedAction>=action)return 0;
 const amount=state.active.amount;delete state.active;return amount;
}
