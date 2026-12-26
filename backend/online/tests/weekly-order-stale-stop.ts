import assert from 'node:assert/strict';
import {gameplayHandler,type GameplayServices} from '../gameplay';
import {previewActivityReward,createCharacter,newGame,startCombat} from '../../../apps/mobile/src/core/game';
import {regionalCombatFixture,REGIONAL_COMBAT_FIXTURES} from '../../../apps/mobile/src/core/regional-combat-fixtures';
import {generateWeeklyOrders,DEFAULT_WEEKLY_ORDER_POLICY,type WeeklyOrderCandidate} from '../../../apps/mobile/src/core/weekly-orders-v41';
import {weeklyOrderIdleRule} from '../../../apps/mobile/src/core/weekly-order-integrations-v41';
import type {GameState} from '../../../apps/mobile/src/core/types';

async function main(){
 const T=Date.UTC(2026,11,26,12),accountId='alice',characterId='11111111-1111-4111-8111-111111111111';
 const ready=regionalCombatFixture({...REGIONAL_COMBAT_FIXTURES.find(x=>x.regionId==='KINGS_ROAD')!,monsterId:'LANTERN_WRETCH'},'prepared','IRONWARDEN');
 ready.quests=ready.quests.map(q=>['QST_001','QST_002','QST_003','QST_004','QST_005'].includes(q.questId)?{...q,status:'claimed' as const}:q);
 ready.character!.id=characterId;ready.inventory.stacks=[{itemId:'ROASTED_CROWN_CARP',quantity:400}];
 const candidate:WeeklyOrderCandidate={id:'gather:DEWLEAF_PATCH',kind:'profession',title:'Dewleaf Work Order',actionId:'DEWLEAF_PATCH',professionKind:'gathering',regionId:'GREENFIELDS',activityId:'DEWLEAF_PATCH',source:{kind:'skill',id:'herbalism',label:'Herbalism',available:true},estimatedPerHour:120,available:true};
 const board=generateWeeklyOrders(accountId,T,[candidate],{...DEFAULT_WEEKLY_ORDER_POLICY,huntSlots:0,professionSlots:1,regionalSlots:0});
 const order=board.orders[0];Object.assign(order,{target:90,progress:90,claimed:true,completedAtMs:T-1000});
 const stop=weeklyOrderIdleRule(order,characterId),pending=[{claimKey:`${board.weekKey}:order:${order.id}`,rewardRef:order.reward.rewardRef,label:order.reward.label,weekKey:board.weekKey,orderId:order.id}];
 assert.equal(stop.id,'contract:2026-W52:profession:gather:DEWLEAF_PATCH');
 ready.account={...ready.account,longTermAccountScopeId:accountId,weeklyOrders:board,weeklyOrderPendingRewards:pending};
 ready.character={...ready.character!,idleRulesV40:[stop],activeIdleRuleIdV40:stop.id};
 const other=createCharacter(newGame(0),'WAYFINDER','Other Character');other.character!.id='22222222-2222-4222-8222-222222222222';
 const otherStop=weeklyOrderIdleRule(order,other.character!.id);
 ready.otherCharacters=[{character:{...other.character!,idleRulesV40:[otherStop],activeIdleRuleIdV40:otherStop.id},inventory:other.inventory,overflow:other.overflow,activity:null,skills:other.skills,quests:other.quests,currentRegionId:other.currentRegionId!}];
 let state=structuredClone(ready),clock=T,version=7,commits=0;
 const receipts=new Map<string,{response:unknown;requestHash:string}>();
 const services:GameplayServices={authenticate:async token=>token==='token'?accountId:null,randomId:()=>characterId,randomRoll:()=>.25,
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(['record_player_activity_server_v1','record_online_command_outcome_server_v1','guild_quest_record_contributions_v1'].includes(name))return null as T;
   assert.equal(args.p_account_id,accountId);
   if(name==='read_online_game_receipt_server_v1')return (receipts.get(String(args.p_request_id))??null) as T;
   if(name==='load_online_game_server_v1')return {state:structuredClone(state),version,serverNow:clock,characterId:state.character!.id,walletGold:state.character!.gold,guildMember:false,communityProgress:{}} as T;
   if(name==='commit_online_game_guild_pve_v1'){
    assert.equal(args.p_expected_version,version);
    const response=args.p_response as {state:GameState;version:number};state=structuredClone(response.state);version=response.version;commits++;
    receipts.set(String(args.p_request_id),{response:structuredClone(response),requestHash:String(args.p_request_hash)});return response as T;
   }
   throw Error('unexpected RPC '+name);
  }};
 const handler=gameplayHandler(services),headers={Authorization:'Bearer token'};
 const post=async(command:unknown,key:string,expectedVersion=version)=>{const r=await handler(new Request('https://example.invalid/gameplay',{method:'POST',headers,body:JSON.stringify({command,requestId:key,expectedVersion})}));const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j;};
 // GET fixes only the projection; the next ordinary authenticated command
 // atomically persists the repair through the existing CAS+receipt boundary.
 const read=await handler(new Request('https://example.invalid/gameplay',{headers}));assert.equal(read.status,200);const view=await read.json();
 assert.equal(view.state.character.activeIdleRuleIdV40,undefined);assert.equal(view.state.otherCharacters[0].character.activeIdleRuleIdV40,undefined);
 assert.equal(state.character!.activeIdleRuleIdV40,stop.id);assert.equal(commits,0);
 const start=await post({type:'start',args:{kind:'combat',id:'LANTERN_WRETCH'}},'weekly-stop-start-01');
 assert.equal(start.state.activity.targetId,'LANTERN_WRETCH');assert.equal(state.character!.activeIdleRuleIdV40,undefined);
 assert.equal(state.otherCharacters![0].character.activeIdleRuleIdV40,undefined);assert.equal(commits,1);
 // Exercise an already-hunting legacy snapshot: inject the old stale
 // rule into the in-memory fixture, not a production player save.
 state.character={...state.character!,idleRulesV40:[stop],activeIdleRuleIdV40:stop.id};clock+=120_000;
 const preview=previewActivityReward(state,clock);assert.ok(preview.kills>0);
 const receipt=await post({type:'claim'},'weekly-stop-claim-01');
 assert.equal(receipt.reward.kills,preview.kills);assert.equal(receipt.reward.xp,preview.xp);assert.equal(state.activity?.targetId,'LANTERN_WRETCH');
 assert.equal(state.character!.activeIdleRuleIdV40,undefined);assert.equal(state.account.weeklyOrderPendingRewards!.filter(r=>r.orderId===order.id).length,1);
 const retry=await post({type:'claim'},'weekly-stop-claim-01',8);assert.deepEqual(retry,receipt);assert.equal(commits,2);
 // A settlement-free command must still repair both roster projections.
 state=structuredClone(ready);clock+=1000;
 await post({type:'chat_dock_lines',args:{lines:1}},'weekly-stop-no-event-01');
 assert.equal(state.character!.activeIdleRuleIdV40,undefined);assert.equal(state.otherCharacters![0].character.activeIdleRuleIdV40,undefined);
 // An old UI cannot resurrect a completed contract via idle_rules_set.
 await post({type:'idle_rules_set',args:{rules:[stop],activeId:stop.id}},'weekly-stop-rearm-01');
 assert.equal(state.character!.activeIdleRuleIdV40,undefined);assert.equal(state.character!.idleRulesV40?.length,0);
 assert.equal(state.account.weeklyOrderPendingRewards!.filter(r=>r.orderId===order.id).length,1);
 const snapshot=structuredClone(state);state=structuredClone(ready);
 const historical={accountId,state:structuredClone(ready),version:3,serverNow:T};
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('{"args":{},"type":"claim"}')))).map(b=>b.toString(16).padStart(2,'0')).join('');
 receipts.set('weekly-stop-historic-01',{response:historical,requestHash:hash});
 const replay=await post({type:'claim'},'weekly-stop-historic-01',2);
 assert.deepEqual(replay,JSON.parse(JSON.stringify(historical)),'stored historical receipt remains exact, not re-projected or re-earned');
 assert.equal(commits,4);state=snapshot;
 console.log('PASS authenticated stale Weekly Order GET, start, legacy active claim, receipt replay, zero-event roster and stale re-arm rejection');
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
