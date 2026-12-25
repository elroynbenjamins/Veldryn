import assert from 'node:assert/strict';
import {gameplayHandler,type GameplayServices} from '../gameplay';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
const accountId='conflict-test',state=createCharacter(newGame(0),'IRONWARDEN','Conflict Tester');
const requestHash=async()=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('{"args":{},"type":"claim"}')))).map(b=>b.toString(16).padStart(2,'0')).join('');
async function main(){
 const prior={accountId,state,version:8,serverNow:1000,message:'Original receipt'};const hash=await requestHash();
 let reads=0,projections=0,commits=0;let race:'none'|'same'|'different'='none';
 const services:GameplayServices={authenticate:async token=>token==='token'?accountId:null,randomId:()=>state.character!.id,randomRoll:()=>.5,rpc:async<T>(name:string,args:Record<string,unknown>)=>{
  if(name==='read_online_game_receipt_server_v1'){reads++;return (reads===2&&race!=='none'?{response:prior,requestHash:race==='same'?hash:'different'}:null) as T;}
  if(name==='load_online_game_server_v1')return {state:structuredClone(state),version:9,serverNow:2000,characterId:state.character!.id,walletGold:state.character!.gold,guildMember:true,communityProgress:{}} as T;
  if(name==='guild_skill_effects_server_v1'){projections++;return {} as T;}
  if(name.startsWith('commit_'))commits++;
  return null as T;
 }};
 const handler=gameplayHandler(services),post=async(lean:boolean)=>{reads=0;projections=0;const res=await handler(new Request('https://example.invalid/gameplay'+(lean?'?conflict=lean-v1':''),{method:'POST',headers:{Authorization:'Bearer token'},body:JSON.stringify({requestId:'conflict-test-1234',expectedVersion:7,command:{type:'claim'}})}));const raw=await res.text();return {status:res.status,payload:JSON.parse(raw),bytes:Buffer.byteLength(raw)};};
 const legacy=await post(false);assert.equal(legacy.status,409);assert.ok(legacy.payload.state);assert.equal(projections,1);assert.equal(reads,2);
 const lean=await post(true);assert.deepEqual(lean.payload,{error:'stale_state',version:9,serverNow:2000,accountId});assert.equal(lean.status,409);assert.equal(projections,0);assert.equal(reads,2);assert.ok(lean.bytes<legacy.bytes);
 race='same';const replay=await post(true);assert.equal(replay.status,200);assert.deepEqual(replay.payload,JSON.parse(JSON.stringify(prior)));assert.equal(reads,2);assert.equal(projections,0);
 race='different';const conflict=await post(true);assert.equal(conflict.status,409);assert.deepEqual(conflict.payload,{error:'idempotency_key_conflict'});assert.equal(reads,2);assert.equal(projections,0);assert.equal(commits,0);
 console.log('PASS lean conflicts preserve replay race and legacy shape; bytes',legacy.bytes,'→',lean.bytes);
}
void main().catch(e=>{console.error(e);process.exitCode=1;});
