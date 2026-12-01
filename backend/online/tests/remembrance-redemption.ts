import {normalizeSave} from '../../../apps/mobile/src/core/save-normalization';
import {gameplayHandler,type GameplayServices} from '../gameplay';
import type {GameState} from '../../../apps/mobile/src/core/types';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {REMEMBRANCE_2026 as season} from '../../../apps/mobile/src/content/remembrance-policy';
import {REMEMBRANCE_CATALOG_2026 as catalog,remembranceCatalog} from '../../../apps/mobile/src/content/remembrance-catalog';
import {redeemRemembranceReward,remembranceOwned,type TrustedRemembranceContext} from '../remembrance-redemption';

function ok(value:unknown,label:string){if(!value)throw new Error(label);}
function rejects(fn:()=>unknown,code:string){try{fn();}catch(e){if(e instanceof Error&&e.message===code)return;throw e;}throw new Error('Expected '+code);}
const now=season.startsAtMs;
const context:TrustedRemembranceContext={serverNowMs:now,accountCreatedAtMs:now-86400000,
 liveEvent:{eventId:'EVT_ANNUAL_001_2026',enabled:true,startsAtMs:now,endsAtMs:season.endsAtMs,graceEndsAtMs:season.claimsEndAtMs},
 releasedSourceEventIds:season.sourceEventIds};
const initial=createCharacter(newGame(now),'IRONWARDEN','Chronicle Test');
ok(catalog.length===20&&new Set(catalog.map(x=>x.rewardId)).size===20,'20 unique canonical offers');
ok(catalog.filter(x=>x.kind==='pet').length===4,'four pets');
ok(catalog.filter(x=>x.kind==='companion').length===6,'six companions');
ok(catalog.filter(x=>x.kind==='emote').length===10,'ten emotes');
ok(remembranceCatalog(2027).length===0,'no automatic future-year release');
rejects(()=>redeemRemembranceReward(initial,'EVT_PET_016',context),'remembrance_ineligible_reward');
rejects(()=>redeemRemembranceReward(initial,'EVT_PET_001',context),'remembrance_ineligible_reward');
rejects(()=>redeemRemembranceReward(initial,'EVT_PET_015',{...context,releasedSourceEventIds:['EVT_ANNUAL_010_2026']}),'remembrance_ineligible_reward');
rejects(()=>redeemRemembranceReward(initial,'EVT_PET_013',{...context,liveEvent:undefined}),'remembrance_closed');
rejects(()=>redeemRemembranceReward(initial,'EVT_PET_013',{...context,serverNowMs:now-1}),'remembrance_closed');
rejects(()=>redeemRemembranceReward(initial,'EVT_PET_013',{...context,accountCreatedAtMs:Date.UTC(2027,0,1)}),'remembrance_ineligible');
const owned={...initial,character:initial.character?{...initial.character,ownedPetIds:['EVT_PET_013']}:null};
rejects(()=>redeemRemembranceReward(owned,'EVT_PET_013',context),'remembrance_owned');
const pet=redeemRemembranceReward(initial,'EVT_PET_017',context);
ok(remembranceOwned(pet,'pet','EVT_PET_017'),'pet account ownership');
ok(!remembranceOwned(initial,'pet','EVT_PET_017'),'original state untouched');
rejects(()=>redeemRemembranceReward(pet,'EVT_PET_017',context),'remembrance_owned');
rejects(()=>redeemRemembranceReward(pet,'EVT_PET_013',context),'remembrance_spent');
const companion=redeemRemembranceReward(pet,'EVT_UNIT_012',context);
ok(remembranceOwned(companion,'companion','EVT_UNIT_012'),'companion ownership');
ok(!!companion.account.combatCompanionProgress?.EVT_UNIT_012,'canonical companion progress');
ok(companion.account.companionMaterials?.EVENT_BONDBLOOM===pet.account.companionMaterials?.EVENT_BONDBLOOM,'no ordinary event bonus');
rejects(()=>redeemRemembranceReward(companion,'EVT_UNIT_007',context),'remembrance_spent');
const first=redeemRemembranceReward(companion,'emote_lantern_watch',context);
const second=redeemRemembranceReward(first,'emote_frostfall_wave',{...context,serverNowMs:season.endsAtMs});
ok(second.account.remembranceRedemptionsByYear?.['2026'].length===4,'four persisted receipts');
ok(remembranceOwned(second,'emote','emote_lantern_watch')&&remembranceOwned(second,'emote','emote_frostfall_wave'),'two distinct emotes');
rejects(()=>redeemRemembranceReward(second,'emote_aurora_chime',context),'remembrance_spent');
rejects(()=>redeemRemembranceReward(initial,'emote_aurora_chime',{...context,serverNowMs:season.claimsEndAtMs}),'remembrance_closed');
const bad={...initial,account:{...initial.account,remembranceRedemptionsByYear:{'2026':[{rewardId:'unknown',redeemedAtMs:now}]}}};
rejects(()=>redeemRemembranceReward(bad,'EVT_PET_013',context),'remembrance_invalid_ledger');
console.log('PASS: Remembrance catalog and candidate account transition');

const normalized=normalizeSave(second);
ok(normalized.account.remembranceRedemptionsByYear?.['2026'].length===4,'receipt persistence after normalization');
rejects(()=>redeemRemembranceReward(normalized,'EVT_PET_013',context),'remembrance_spent');
const malformed=normalizeSave({...initial,account:{...initial.account,remembranceRedemptionsByYear:{'2026':null}}});
rejects(()=>redeemRemembranceReward(malformed,'EVT_PET_013',context),'remembrance_invalid_ledger');

async function transport(){
 let state=initial,version=1,commits=0,authorityReads=0,clock=now;
 let liveEvent=context.liveEvent;
 let raceBarrier:Promise<void>|undefined,raceRelease:(()=>void)|undefined,raceArrivals=0;
 const receipts=new Map<string,{requestHash:string;response:unknown}>();
 const services:GameplayServices={
  authenticate:async token=>token==='test-token'?'test-account':null,
  randomId:()=> '11111111-1111-4111-8111-111111111111',randomRoll:()=>.25,
  remembranceAuthority:async accountId=>{
   ok(accountId==='test-account','authenticated account only');authorityReads++;
   if(raceBarrier){raceArrivals++;if(raceArrivals===2)raceRelease?.();await raceBarrier;}
   return {accountCreatedAtMs:context.accountCreatedAtMs,releasedSourceEventIds:context.releasedSourceEventIds,festivalReleased:true};
  },
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(name==='record_player_activity_server_v1'||name==='record_online_command_outcome_server_v1')return null as T;
   ok(args.p_account_id==='test-account','service account scope');
   if(name==='read_online_game_receipt_server_v1')return (receipts.get(String(args.p_request_id))??null) as T;
   if(name==='load_online_game_server_v1')return {state:structuredClone(state),version,serverNow:clock,characterId:state.character?.id,walletGold:state.character?.gold??null,guildMember:false,communityProgress:{},liveEvent} as T;
   ok(name==='commit_online_game_guild_pve_v1','canonical commit path');
   const prior=receipts.get(String(args.p_request_id));
   if(prior){if(prior.requestHash!==args.p_request_hash)throw Error('idempotency_key_conflict');return prior.response as T;}
   if(args.p_expected_version!==version)throw Error('stale_state');
   const response=args.p_response as {state:GameState;version:number};
   ok(Array.isArray(args.p_contributions)&&args.p_contributions.length===0,'no artificial activity');
   state=normalizeSave(response.state);version=response.version;commits++;
   receipts.set(String(args.p_request_id),{requestHash:String(args.p_request_hash),response});
   return response as T;
  }
 };
 const request=(handler:ReturnType<typeof gameplayHandler>,id:string,expectedVersion:number,requestId:string,token='test-token',extra:Record<string,unknown>={})=>handler(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({requestId,expectedVersion,command:{type:'event_remembrance_redeem',args:{id,...extra}}})}));
 const handle=gameplayHandler(services);
 ok((await request(gameplayHandler({...services,remembranceAuthority:undefined}),'EVT_PET_013',1,'remembrance-off-001')).status===403,'default hard off');
 ok((await request(handle,'EVT_PET_013',1,'remembrance-auth-001','bad-token')).status===401,'auth required');
 ok((await request(handle,'EVT_PET_013',1,'remembrance-args-001','test-token',{kind:'pet'})).status===400,'no client authority fields');
 const one=await request(handle,'EVT_PET_013',1,'remembrance-pet-001');
 ok(one.status===200&&commits===1,'first redemption commits');
 ok(remembranceOwned(state,'pet','EVT_PET_013'),'persisted ownership');
 ok((await request(handle,'EVT_PET_014',1,'remembrance-stale-001')).status===409,'stale version conflict');
 ok((await request(handle,'EVT_PET_014',2,'remembrance-spent-001')).status===400,'no second pet');
 ok((await request(handle,'EVT_PET_014',2,'remembrance-pet-001')).status===409,'changed payload replay rejected');
 liveEvent=undefined;clock=season.claimsEndAtMs;
 ok((await request(handle,'EVT_PET_013',1,'remembrance-pet-001')).status===200,'prior receipt replay after expiry');
 ok((await request(handle,'EVT_UNIT_007',2,'remembrance-closed-001')).status===400,'new grant rejected after expiry');
 ok(commits===1&&authorityReads===3,'only fresh eligible-version commands invoke authority; replay never spends');
 // Both requests must reach the trusted loader with the same account version
 // before either can commit. This exercises the commit CAS path, rather than
 // only checking a stale version in sequential calls.
 liveEvent=context.liveEvent;clock=now;
 raceBarrier=new Promise<void>(resolve=>{raceRelease=resolve});
 const raceVersion=version;
 const candidates=[{id:'EVT_UNIT_007',key:'remembrance-race-001'},{id:'EVT_UNIT_008',key:'remembrance-race-002'}];
 const timer=setTimeout(()=>raceRelease?.(),5000);
 const results=await Promise.all(candidates.map(row=>request(handle,row.id,raceVersion,row.key))).finally(()=>clearTimeout(timer));
 raceBarrier=undefined;
 ok(raceArrivals===2,'both candidates observed the same precommit account state');
 ok(results.map(row=>row.status).sort().join(',')==='200,409','one simultaneous companion grant only');
 const winner=candidates[results.findIndex(row=>row.status===200)],loser=candidates[results.findIndex(row=>row.status===409)];
 ok(commits===2&&version===raceVersion+1,'only one revision committed');
 ok(remembranceOwned(state,'companion',winner.id)&&!remembranceOwned(state,'companion',loser.id),'losing grant not persisted');
 ok((await request(handle,winner.id,raceVersion,winner.key)).status===200,'winning concurrent request safely replays');
 ok((await request(handle,loser.id,version,'remembrance-race-fresh')).status===400,'fresh retry cannot spend a second voucher');
 ok(commits===2&&state.account.remembranceRedemptionsByYear?.['2026'].length===2,'one pet and one companion receipt persisted');
}
void transport().then(()=>console.log('PASS: authenticated Remembrance transaction adapter and mock CAS/replay contracts')).catch(error=>{console.error(error);throw error;});
