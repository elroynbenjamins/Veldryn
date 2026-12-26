import assert from 'node:assert/strict';
import {gameplayHandler,type GameplayServices} from '../gameplay';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {FROSTFALL_EVENT} from '../../../apps/mobile/src/content/annual-events-v2';
import {eventRewardOwned} from '../../../apps/mobile/src/core/live-events';
import type {GameState} from '../../../apps/mobile/src/core/types';
async function main(){
 const accountId='alice',characterId='11111111-1111-4111-8111-111111111111',DAY=86400000,discovery=FROSTFALL_EVENT.discoveries[0],legacy=FROSTFALL_EVENT.id,future='EVT_ANNUAL_012_2027';
 let clock=Date.UTC(2027,11,20),version=1,commits=0;
 function fixture(id:string):GameState{const state=createCharacter(newGame(clock-DAY),'IRONWARDEN','Retirement');state.character!.id=characterId;state.account={...state.account,liveEvent:{enabled:true,eventId:id,startsAtMs:clock-2*DAY,endsAtMs:clock+DAY,graceEndsAtMs:clock+4*DAY},eventProgressById:{[id]:FROSTFALL_EVENT.maxProgress+2500},eventCurrencyBalanceById:{[id]:100000},eventPrestigeBalanceById:{[id]:7},eventDiscoveryCounts:{[`${legacy}:${discovery.id}`]:discovery.required,[`${future}:${discovery.id}`]:discovery.required},eventRepeatCacheClaimsById:{[id]:1},eventRewardClaimIds:FROSTFALL_EVENT.milestones('IRONWARDEN').map(m=>`${id}:${m.reward.id}`)};return state;}
 let state=fixture(future);
 const receipts=new Map<string,{response:unknown;requestHash:string}>();
 const services:GameplayServices={authenticate:async token=>token==='token'?accountId:null,randomId:()=>characterId,randomRoll:()=>.25,rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
  if(['record_player_activity_server_v1','record_online_command_outcome_server_v1','guild_quest_record_contributions_v1'].includes(name))return null as T;
  assert.equal(args.p_account_id,accountId);
  if(name==='read_online_game_receipt_server_v1')return (receipts.get(String(args.p_request_id))??null) as T;
  if(name==='load_online_game_server_v1')return {state:structuredClone(state),liveEvent:state.account.liveEvent,version,serverNow:clock,characterId:state.character!.id,walletGold:state.character!.gold,guildMember:false,communityProgress:{}} as T;
  if(name==='commit_online_game_guild_pve_v1'){assert.equal(args.p_expected_version,version);const response=args.p_response as {state:GameState;version:number};state=structuredClone(response.state);version=response.version;commits++;receipts.set(String(args.p_request_id),{response:structuredClone(response),requestHash:String(args.p_request_hash)});return response as T;}
  throw Error('unexpected RPC '+name);
 }};
 const handler=gameplayHandler(services),headers={Authorization:'Bearer token'};
 const post=async(command:unknown,key:string,status=200,expectedVersion=version)=>{const r=await handler(new Request('https://example.invalid/gameplay',{method:'POST',headers,body:JSON.stringify({command,requestId:key,expectedVersion})}));const j=await r.json();assert.equal(r.status,status,JSON.stringify(j));return j;};
 const before=structuredClone(state);
 await post({type:'event_discovery',args:{id:discovery.id}},'future-discovery-01',400);await post({type:'event_cache'},'future-cache-01',400);assert.equal(commits,0);assert.deepEqual(state,before);
 await post({type:'event_milestones'},'future-milestones-01');assert.deepEqual(state.account.eventPrestigeBalanceById,before.account.eventPrestigeBalanceById);assert.deepEqual(state.account.eventRepeatCacheClaimsById,before.account.eventRepeatCacheClaimsById);assert.deepEqual(state.account.eventDiscoveryCounts,before.account.eventDiscoveryCounts);
 await post({type:'event_daily'},'future-daily-01');assert.ok(state.account.eventDailyGiftClaimIds!.some(x=>x.startsWith(future)));
 // Historical Frostfall claim grace still settles exact legitimate rewards.
 clock=Date.UTC(2026,11,20);state=fixture(legacy);clock+=DAY+1;
 const oldVersion=version,oldCommits=commits;
 const reward=await post({type:'event_discovery',args:{id:discovery.id}},'legacy-discovery-01');assert.ok(eventRewardOwned(state,discovery.reward));assert.ok(state.account.eventDiscoveryClaimIds!.includes(`${legacy}:${discovery.id}`));
 assert.deepEqual(await post({type:'event_discovery',args:{id:discovery.id}},'legacy-discovery-01',200,oldVersion),reward);assert.equal(commits,oldCommits+1);
 await post({type:'event_discovery',args:{id:discovery.id}},'legacy-discovery-02',400);assert.equal(commits,oldCommits+1);
 await post({type:'event_cache'},'legacy-cache-01');assert.equal(state.account.eventPrestigeBalanceById![legacy],8);assert.equal(state.account.eventRepeatCacheClaimsById![legacy],2);
 await post({type:'event_cache'},'legacy-cache-02',400);assert.equal(commits,oldCommits+2);
 console.log('PASS authenticated future direct event commands and legacy Frostfall grace/idempotent receipt; normal milestone and daily path maintained');
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
