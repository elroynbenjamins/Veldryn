import assert from 'node:assert/strict';
import {claimActivity,createCharacter,newGame,previewActivityReward,startCombat,startGathering} from '../src/core/game';
import {activityQueueHandoffStatus} from '../src/core/activity-queue';
import {applyTrustedLongTermProgression,reconcileWeeklyOrderRollover} from '../src/core/long-term-progression-runtime';
import {activeUncompletedIdleRule,pruneCompletedWeeklyOrderStopRules} from '../src/core/weekly-order-stop-rules';
import {weeklyOrderIdleRule,weeklyOrderIdleCondition} from '../src/core/weekly-order-integrations-v41';
import {DEFAULT_WEEKLY_ORDER_POLICY,generateWeeklyOrders,type WeeklyOrderCandidate} from '../src/core/weekly-orders-v41';
import {regionalCombatFixture,REGIONAL_COMBAT_FIXTURES} from '../src/core/regional-combat-fixtures';
import type {GameState} from '../src/core/types';
import type {IdleRuleSet} from '../src/core/idle-rules-v40';

const T=Date.UTC(2026,11,26,12),OWNER='alice';
function board(progress=90){
 const candidates:WeeklyOrderCandidate[]=[
  {id:'gather:DEWLEAF_PATCH',kind:'profession',title:'Dewleaf Work Order',actionId:'DEWLEAF_PATCH',professionKind:'gathering',regionId:'GREENFIELDS',activityId:'DEWLEAF_PATCH',source:{kind:'skill',id:'herbalism',label:'Herbalism',available:true},estimatedPerHour:120,available:true},
  {id:'hunt:LANTERN_WRETCH',kind:'hunt',title:'Lantern Wretch Order',monsterId:'LANTERN_WRETCH',regionId:'KINGS_ROAD',activityId:'LANTERN_WRETCH',source:{kind:'monster',id:'LANTERN_WRETCH',label:'Lantern Wretch',available:true},estimatedPerHour:60,available:true},
 ];
 const b=generateWeeklyOrders(OWNER,T,candidates,{...DEFAULT_WEEKLY_ORDER_POLICY,huntSlots:1,professionSlots:1,regionalSlots:0});
 const dew=b.orders.find(o=>o.targetId==='DEWLEAF_PATCH')!,hunt=b.orders.find(o=>o.targetId==='LANTERN_WRETCH')!;
 Object.assign(dew,{target:90,progress,claimed:progress===90});Object.assign(hunt,{target:900,progress:5});
 if(progress===90)dew.completedAtMs=T-1000;
 return {b,dew,hunt};
}
function ready(progress=90){
 const state=regionalCombatFixture({...REGIONAL_COMBAT_FIXTURES.find(x=>x.regionId==='KINGS_ROAD')!,monsterId:'LANTERN_WRETCH'},'prepared','IRONWARDEN');
 state.inventory.stacks=[{itemId:'ROASTED_CROWN_CARP',quantity:400}];
 const {b,dew,hunt}=board(progress);
 state.account={...state.account,longTermAccountScopeId:OWNER,weeklyOrders:b,weeklyOrderPendingRewards:progress===90?[{claimKey:`${b.weekKey}:order:${dew.id}`,rewardRef:dew.reward.rewardRef,label:dew.reward.label,weekKey:b.weekKey,orderId:dew.id}]:[]};
 const stale=weeklyOrderIdleRule(dew,state.character!.id),remaining=weeklyOrderIdleRule(hunt,state.character!.id);
 assert.equal(stale.id,'contract:2026-W52:profession:gather:DEWLEAF_PATCH');
 state.character={...state.character!,idleRulesV40:[stale,remaining],activeIdleRuleIdV40:stale.id};
 const second=createCharacter(newGame(T),'WAYFINDER','Other Character');
 second.character!.id='other-character';const secondStale=weeklyOrderIdleRule(dew,second.character!.id);
 state.otherCharacters=[{character:{...second.character!,idleRulesV40:[secondStale],activeIdleRuleIdV40:secondStale.id},inventory:second.inventory,overflow:second.overflow,activity:second.activity,skills:second.skills,quests:second.quests,currentRegionId:second.currentRegionId!}];
 return {state,stale,remaining,dew,hunt};
}
{
 const {state,stale,remaining}=ready(),before=structuredClone(state);
 const cleanup=pruneCompletedWeeklyOrderStopRules(state);
 assert.equal(cleanup.removedRules,2);assert.equal(cleanup.removedConditions,2);
 assert.equal(cleanup.state.character!.activeIdleRuleIdV40,undefined);
 assert.deepEqual(cleanup.state.character!.idleRulesV40,[remaining]);
 assert.equal(cleanup.state.otherCharacters![0].character.activeIdleRuleIdV40,undefined);
 assert.deepEqual(cleanup.state.otherCharacters![0].character.idleRulesV40,[]);
 assert.deepEqual(cleanup.state.account,before.account);assert.deepEqual(state,before,'cleanup must be pure');
 assert.equal(pruneCompletedWeeklyOrderStopRules(cleanup.state).state,cleanup.state,'idempotent no-op preserves state identity');
 assert.equal(activeUncompletedIdleRule(state),undefined);
 assert.equal(pruneCompletedWeeklyOrderStopRules(state,'another-account').state,state,'mismatched authority must not infer completion');
 const localWithoutScope={...state,account:{...state.account,longTermAccountScopeId:undefined}};
 assert.equal(activeUncompletedIdleRule(localWithoutScope),undefined,'older local snapshot with known board still safe');
 const unknown={...state,account:{...state.account,weeklyOrders:undefined}};
 assert.equal(activeUncompletedIdleRule(unknown),stale,'unknown board cannot infer completion');
 const idle=claimActivity(state,T);assert.equal(idle.reward.kills,0);assert.equal(idle.state.character!.activeIdleRuleIdV40,undefined);
 assert.equal(idle.state.otherCharacters![0].character.activeIdleRuleIdV40,undefined);
 assert.deepEqual(idle.state.account.weeklyOrderPendingRewards,before.account.weeklyOrderPendingRewards);
}
{
 const {state,stale,remaining}=ready();
 const started=startCombat(state,'LANTERN_WRETCH',T),oldSnapshot={...started,character:{...started.character!,idleRulesV40:[stale,remaining],activeIdleRuleIdV40:stale.id}};
 const preview=previewActivityReward(oldSnapshot,T+120_000),expected=previewActivityReward(started,T+120_000);
 assert.ok(expected.kills>0,'real Lantern Wretch encounter must produce kills');assert.equal(preview.kills,expected.kills);
 assert.equal(preview.xp,expected.xp);assert.equal(preview.stoppedReason,expected.stoppedReason);
 assert.notEqual(preview.stoppedReason,'Weekly Order target completed.');
 const result=claimActivity(oldSnapshot,T+120_000),cleanResult=claimActivity(started,T+120_000);
 assert.equal(result.reward.kills,cleanResult.reward.kills);assert.equal(result.reward.xp,cleanResult.reward.xp);
 assert.equal(result.state.activity?.targetId,'LANTERN_WRETCH');assert.equal(result.state.character!.activeIdleRuleIdV40,undefined);
 assert.deepEqual(result.state.account.weeklyOrderPendingRewards,cleanResult.state.account.weeklyOrderPendingRewards);
 const queue:GameState={...oldSnapshot,character:{...oldSnapshot.character!,activityQueue:[{kind:'combat',targetId:'LANTERN_WRETCH'}]}};
 assert.equal(activityQueueHandoffStatus(queue,T).armed,false,'stale order cannot arm queue');
 const queued=claimActivity(queue,T+120_000);
 assert.equal(queued.state.character!.activityQueue?.length,1,'no false queue handoff');assert.ok(queued.reward.kills>0);
}
{
 const {state,stale,remaining,hunt}=ready();
 const other={id:'duration',kind:'duration_seconds' as const,value:600,enabled:true};
 const custom:IdleRuleSet={...stale,id:'custom',conditions:[...stale.conditions,weeklyOrderIdleCondition(hunt,'unfinished'),other]};
 const hybrid:IdleRuleSet={...stale,conditions:[...stale.conditions,other]};
 const unknown:IdleRuleSet={...stale,id:'unknown',conditions:[{...stale.conditions[0],targetId:'missing-order'}]};
 const input={...state,character:{...state.character!,idleRulesV40:[custom,hybrid,remaining,unknown],activeIdleRuleIdV40:custom.id}};
 const result=pruneCompletedWeeklyOrderStopRules(input).state;
 assert.deepEqual(result.character!.idleRulesV40,[{...custom,conditions:custom.conditions.slice(1)},{...hybrid,conditions:[other]},remaining,unknown]);
 assert.equal(result.character!.activeIdleRuleIdV40,custom.id);assert.equal(activeUncompletedIdleRule(input)?.stopIfOutOfFood,true);
 assert.deepEqual(activeUncompletedIdleRule(input)?.conditions,custom.conditions.slice(1));
 const weekChange=reconcileWeeklyOrderRollover(input,T+3*86400_000);
 assert.ok(weekChange.changed);assert.notEqual(weekChange.weekKey, input.account.weeklyOrders!.weekKey);
 assert.deepEqual(weekChange.state.account.weeklyOrderPendingRewards,input.account.weeklyOrderPendingRewards);
 assert.ok(weekChange.state.character!.idleRulesV40?.some(r=>r.id===hybrid.id&&r.conditions[0]?.id===other.id),'rollover preserves unrelated custom condition');
}
{
 const {state,dew}=ready(89);
 assert.equal(activeUncompletedIdleRule(state)?.conditions[0].targetId,dew.id,'incomplete order stays active');
 // Real gathering path: complete the exact Work Order during one settlement.
 const starter=createCharacter(newGame(T),'IRONWARDEN','Herbalist');
 starter.character!.equippedFoodId='TRAVEL_RATION';starter.inventory.stacks=[{itemId:'TRAVEL_RATION',quantity:100}];
 const gathering={...starter,account:structuredClone(state.account),otherCharacters:state.otherCharacters,character:{...starter.character!,idleRulesV40:[weeklyOrderIdleRule(dew,starter.character!.id)],activeIdleRuleIdV40:weeklyOrderIdleRule(dew,starter.character!.id).id}};
 const run=startGathering(gathering,'DEWLEAF_PATCH',T);
 const earned=claimActivity(run,T+600_000);
 assert.equal(earned.reward.kills,1,'the completing gathering action, not an earlier zero-event, stops the activity');
 assert.equal(earned.state.account.weeklyOrders!.orders.find(row=>row.id===dew.id)!.progress,90);
 assert.equal(earned.state.character!.activeIdleRuleIdV40,undefined);
 assert.equal(earned.state.otherCharacters![0].character.activeIdleRuleIdV40,undefined);
 assert.equal(earned.state.account.weeklyOrderPendingRewards!.filter(r=>r.orderId===dew.id).length,1);
 const repeated=applyTrustedLongTermProgression(earned.state,[],undefined,T+600_001,{accountId:OWNER,eventId:'zero-event'});
 assert.equal(repeated.state.account.weeklyOrderPendingRewards!.filter(r=>r.orderId===dew.id).length,1,'zero-event reconciliation cannot duplicate a reward');
}
console.log('PASS completed Weekly Order stop repair, old snapshot preview/claim parity, zero events, roster, queue, mixed rules, rollover and exactly-once completion');
