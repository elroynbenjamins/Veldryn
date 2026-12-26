import assert from 'node:assert/strict';
import {gameplayHandler,type GameplayServices} from '../gameplay';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {unlockCollectible} from '../../../apps/mobile/src/core/collectibles';
import {earlyFeatureUnlocked} from '../../../apps/mobile/src/core/feature-unlocks';
import type {GameState} from '../../../apps/mobile/src/core/types';
async function main(){
 const now=Date.UTC(2026,11,26,12),accountId='alice',characterId='11111111-1111-4111-8111-111111111111';let state=unlockCollectible(createCharacter(newGame(now),'IRONWARDEN','Appearance test'),'PET_001');state.character!.id=characterId;let version=1,commits=0;
 const receipts=new Map<string,{response:unknown;requestHash:string}>();
 const services:GameplayServices={authenticate:async token=>token==='token'?accountId:null,randomId:()=>characterId,randomRoll:()=>.25,rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
  if(['record_player_activity_server_v1','record_online_command_outcome_server_v1','guild_quest_record_contributions_v1'].includes(name))return null as T;
  assert.equal(args.p_account_id,accountId);
  if(name==='read_online_game_receipt_server_v1')return (receipts.get(String(args.p_request_id))??null) as T;
  if(name==='load_online_game_server_v1')return {state:structuredClone(state),version,serverNow:now,characterId:state.character!.id,walletGold:state.character!.gold,guildMember:false,communityProgress:{}} as T;
  if(name==='commit_online_game_guild_pve_v1'){assert.equal(args.p_expected_version,version);const response=args.p_response as {state:GameState;version:number};state=structuredClone(response.state);version=response.version;commits++;receipts.set(String(args.p_request_id),{response:structuredClone(response),requestHash:String(args.p_request_hash)});return response as T;}
  throw Error('unexpected RPC '+name);
 }};
 const handler=gameplayHandler(services),headers={Authorization:'Bearer token'};
 const post=async(args:unknown,key:string,status=200,expectedVersion=version)=>{const r=await handler(new Request('https://example.invalid/gameplay',{method:'POST',headers,body:JSON.stringify({command:{type:'profile',args},requestId:key,expectedVersion})}));const j=await r.json();assert.equal(r.status,status,JSON.stringify(j));return j;};
 assert.equal(earlyFeatureUnlocked(state,'pets'),false);const original=structuredClone(state);
 // The crash fix must not broaden or tighten the existing authoritative cosmetic
 // command contract for earned/premium appearance, legacy selections or wardrobe.
 await post({selectedCosmeticPetId:'PET_042'},'pet-unowned-denial-01',400);assert.equal(commits,0);assert.deepEqual(state,original);
 const selected=await post({selectedCosmeticPetId:'PET_001'},'pet-owned-appearance-01');assert.equal(state.character!.selectedCosmeticPetId,'PET_001');assert.equal(commits,1);
 assert.deepEqual(await post({selectedCosmeticPetId:'PET_001'},'pet-owned-appearance-01',200,1),selected);assert.equal(commits,1);
 await post({profileTitle:'New Adventurer'},'unrelated-title-01');assert.equal(state.character!.selectedCosmeticPetId,'PET_001');
 await post({selectedCosmeticPetId:null},'pet-clear-01');assert.equal(state.character!.selectedCosmeticPetId,undefined);assert.deepEqual(state.account.unlockedCosmeticPetIds,['PET_001']);assert.equal(earlyFeatureUnlocked(state,'pets'),false);
 console.log('PASS authenticated existing pet appearance policy: unowned denial without mutation, owned appearance and replay, unrelated title, clear and ownership intact');
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
