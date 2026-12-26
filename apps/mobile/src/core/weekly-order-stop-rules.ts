import type {GameState} from './types';
import type {IdleRuleSet} from './idle-rules-v40';
import {weeklyOrderIdleRuleId} from './weekly-order-integrations-v41';

type Character=NonNullable<GameState['character']>;
interface CompletedWeeklyOrderRules{
 orderIds:Set<string>;
 generatedRuleIds:Set<string>;
}
function completedWeeklyOrderRules(state:GameState,accountId=state.account.longTermAccountScopeId):CompletedWeeklyOrderRules{
 const orderIds=new Set<string>(),generatedRuleIds=new Set<string>(),board=state.account.weeklyOrders;
 // Older local snapshots may not retain an explicit account scope, but a
 // known mismatched scope must never retire another account's rule.
 if(!board||board.schemaVersion!==41||!Array.isArray(board.orders)||!board.accountId||(accountId&&board.accountId!==accountId))return {orderIds,generatedRuleIds};
 for(const order of board.orders){
  if(!order||typeof order.id!=='string'||!order.id||order.weekKey!==board.weekKey||
   !Number.isSafeInteger(order.target)||order.target<=0||!Number.isSafeInteger(order.progress)||order.progress<order.target)continue;
  orderIds.add(order.id);generatedRuleIds.add(weeklyOrderIdleRuleId(order));
 }
 // Contract IDs are length-capped. A colliding incomplete order protects
 // that generated ID; only exact completed target conditions are removed.
 for(const order of board.orders)if(order&&typeof order.id==='string'&&!orderIds.has(order.id))generatedRuleIds.delete(weeklyOrderIdleRuleId(order));
 return {orderIds,generatedRuleIds};
}

function cleanCharacter(character:Character,complete:CompletedWeeklyOrderRules){
 let removedRules=0,removedConditions=0;
 const rules=Array.isArray(character.idleRulesV40)?character.idleRulesV40:undefined;
 if(!complete.orderIds.size)return {character,removedRules,removedConditions,changed:false};
 // Only exact Weekly Order targets are retired. Custom rules and their
 // explicit safety settings, unrelated conditions, and incomplete orders survive.
 const next=(rules??[]).flatMap(rule=>{
  if(!rule||!Array.isArray(rule.conditions))return [rule];
  const conditions=rule.conditions.filter(condition=>!condition||condition.kind!=='weekly_order_progress'||!condition.targetId||!complete.orderIds.has(condition.targetId));
  removedConditions+=rule.conditions.length-conditions.length;
  if(complete.generatedRuleIds.has(rule.id)&&!conditions.length){removedRules++;return [];}
  return conditions.length===rule.conditions.length?[rule]:[{...rule,conditions}];
 });
 const active=character.activeIdleRuleIdV40;
 const activeIdleRuleIdV40=active&&complete.generatedRuleIds.has(active)&&!next.some(rule=>rule?.id===active)?undefined:active;
 const changed=removedRules>0||removedConditions>0||activeIdleRuleIdV40!==active;
 return {character:changed?{...character,idleRulesV40:rules?next:rules,activeIdleRuleIdV40}:character,removedRules,removedConditions,changed};
}

/** Read-only projection for old snapshots, including client preview and queue
 * handoff. Do not rely on a later reward-bearing settlement to repair a rule. */
export function activeUncompletedIdleRule(state:GameState):IdleRuleSet|undefined{
 const character=state.character;
 if(!character?.activeIdleRuleIdV40)return undefined;
 const clean=cleanCharacter(character,completedWeeklyOrderRules(state)).character;
 return clean.activeIdleRuleIdV40&&Array.isArray(clean.idleRulesV40)?clean.idleRulesV40.find(rule=>rule?.id===clean.activeIdleRuleIdV40):undefined;
}

/** Account-wide projection repair. No order, reward, goal, receipt, inventory
 * or activity is modified. Idempotent and copy-on-write, including idle roster. */
export function pruneCompletedWeeklyOrderStopRules(input:GameState,accountId=input.account.longTermAccountScopeId){
 const complete=completedWeeklyOrderRules(input,accountId);
 let removedRules=0,removedConditions=0,changed=false;
 const clean=(character:Character)=>{
  const result=cleanCharacter(character,complete);
  removedRules+=result.removedRules;removedConditions+=result.removedConditions;changed||=result.changed;
  return result.character;
 };
 const character=input.character?clean(input.character):input.character;
 const otherCharacters=input.otherCharacters?.map(entry=>{
  const character=clean(entry.character);return character===entry.character?entry:{...entry,character};
 });
 return {state:changed?{...input,character,otherCharacters}:input,changed,removedRules,removedConditions};
}
