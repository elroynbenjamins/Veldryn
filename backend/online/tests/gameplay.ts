import assert from 'node:assert/strict';
import * as mobileResourcePolicy from '../../../apps/mobile/src/core/class-resource-policy-v2';
import * as canonicalResourcePolicy from '../../src/server/combat/v2/class-resource-policy-v2';
import {ULTRA_LUXE_FULL_SET_DEFINITIONS} from '../../../apps/mobile/src/core/ultra-luxe-full-set-command';
import {gameplayHandler,GameplayError,type GameplayServices} from '../gameplay';
import {awardClassSkillXp,combinedClassCombatSkillProgress} from '../../../apps/mobile/src/core/class-skills';
import {statTreeV2,statTreeRouteV2,CONSTELLATION_POLICY_VERSION_V2} from '../../../apps/mobile/src/core/stat-tree-concept-v2';
import {readGameplayTreeV2,compileGameplayTreeV2,compileGameplayTreeFamiliesV2,compileGameplaySkillSelectionV2,compileGameplayCompactSkillsV2} from '../gameplay-tree-authority-v2';
import {confirmedTreeDisplayEffectsV2,confirmedTreeKeystoneEffectsV2} from '../../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import {createGuardEncounterV2,advanceGuardEncounterV2,advanceGuardWallClockV2,guardReviewClockV2,type GuardEncounterInputV2} from '../../../apps/mobile/src/core/compact-guard-encounter-v2';
import {assertCompactRuntimeSupportV2,projectCompactRuntimeSupportV2} from '../../../apps/mobile/src/core/compact-skill-runtime-v2';
import {combatPowerRating} from '../../../apps/mobile/src/core/combat-power';
import {decodeWireSnapshotV1,COMPACT_WIRE_HEADER_V1,COMPACT_WIRE_MODE_V1,COMPACT_WIRE_TOKEN_HEADER_V1} from '../../../apps/mobile/src/core/compact-gameplay-wire-v1';
import {totalXpAtLevel,characterTotalXpAtLevel,gatheringTotalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import type {GameState,ClassId} from '../../../apps/mobile/src/core/types';
import {CLASS_NAMES_V2,SKILL_CONCEPT_IDENTITY_V2,SKILL_IDENTITIES_V2,capstoneIdV2,passiveIdV2,serverBuildCatalogV2,specializationIdV2} from '../../src/server/combat/v2/skill-catalog';
import {completeUnlockedSkillSlotsV2} from '../../src/server/combat/v2/build-contract';
import {equipmentPouchSalvageCandidates} from '../../../apps/mobile/src/core/equipment-pouch-selling';
import {createCraftedGearInstance} from '../../../apps/mobile/src/core/crafted-gear-instances';
import {itemDef} from '../../../apps/mobile/src/content/items';
import {COMBAT_COMPANIONS} from '../../../apps/mobile/src/content/combat-companions';
import {EQUIPMENT_ITEMS_V33} from '../../../apps/mobile/src/content/equipment-items-v33';
import {V33_EQUIPMENT_RECIPES} from '../../../apps/mobile/src/content/equipment-recipes-v33';
import {alchemyRecipeDef} from '../../../apps/mobile/src/content/alchemy';
import {createCharacter,effectiveStats,newGame,startGathering,startCombat,previewActivityReward,activeCombatRuntimeProjection,activeCombatHitProjection,combatSustainProjection,claimActivity,guardHuntReviewInputV2,previewGuardHuntSessionReviewV2,settleGuardHuntReviewV2,settleGuardHuntCheckpointReviewV2} from '../../../apps/mobile/src/core/game';
import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../../../apps/mobile/src/core/regional-combat-fixtures';
import {unlockCombatCompanion} from '../../../apps/mobile/src/core/combat-companions';
import {setLocalEventEnabled} from '../../../apps/mobile/src/core/live-events';
import {gemRefineRecipeIdV1,gemRefineRecipeV1} from '../../../apps/mobile/src/core/gem-progression-v1';
import {activityCycleSeconds} from '../../../apps/mobile/src/core/dashboard';
import {herbalismNodeForActivity} from '../../../apps/mobile/src/content/herbalism';
// Exercise the actual handler with intentionally delayed analytics. Avoid a
// hardware-dependent time threshold: require both independent reads to be in
// flight before either completes, and let the best-effort analytics fail.
async function latencyReadOverlap(){
 const nextTurn=()=>new Promise<void>(resolve=>setImmediate(resolve));
 const state=createCharacter(newGame(0),'IRONWARDEN','Latency Fixture');
 const saved={accountId:'alice',state,version:7,serverNow:1000};
 const promo={startsAt:new Date(1000).toISOString(),endsAt:new Date(1000+72*3600000).toISOString()};
 // A stored stale window must never override the account-scoped authority.
 const stale={startsAt:new Date(0).toISOString(),endsAt:new Date(72*3600000).toISOString()};
 state.frostfallRedeemWindow=stale;
 let promoProjection:unknown=promo;
 // Same rule for the temporary Combat Power rating: only the live row counts.
 const powerRow={characterId:state.character!.id,reduction:50,startsAtMs:0,endsAtMs:9e12};
 state.combatPowerAdjustment={...powerRow,reduction:9999};
 let powerProjection:unknown=powerRow;
 const requestHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('{"args":{},"type":"claim"}')))).map(b=>b.toString(16).padStart(2,'0')).join('');
 let analyticsActive=false,readActive=false,overlaps=0,analyticsCalls=0,authoritativeCalls=0;
 const services:GameplayServices={
  authenticate:async token=>token==='alice-token'?'alice':null,
  randomId:()=>{throw new Error('unexpected_random');},randomRoll:()=>{throw new Error('unexpected_random');},
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(name==='record_player_activity_server_v1'){
    assert.equal(args.p_account_id,'alice');
    analyticsCalls++;analyticsActive=true;
    if(readActive)overlaps++;
    await nextTurn();analyticsActive=false;
    throw new Error('analytics unavailable');
   }
   if(name==='load_online_game_server_v1'||name==='read_online_game_receipt_server_v1'){
    assert.equal(args.p_account_id,'alice');
    authoritativeCalls++;readActive=true;
    if(analyticsActive)overlaps++;
    await nextTurn();readActive=false;
    return (name==='read_online_game_receipt_server_v1'?{requestHash,response:saved}:{state:structuredClone(state),version:7,serverNow:1000,characterId:state.character!.id,walletGold:state.character!.gold,guildMember:false,communityProgress:{},frostfallRedeemWindow:promoProjection,combatPowerAdjustment:powerProjection}) as T;
   }
   if(name==='record_online_command_outcome_server_v1')return null as T;
   throw new Error('unexpected mutation: '+name);
  },
 };
 const handle=gameplayHandler(services),headers={Authorization:'Bearer alice-token'};
 assert.equal((await handle(new Request('https://example.invalid/gameplay'))).status,401);
 assert.equal(analyticsCalls,0);assert.equal(authoritativeCalls,0,'Unauthenticated requests launch neither projection');
 const get=await handle(new Request('https://example.invalid/gameplay',{headers}));
 assert.equal(get.status,200,'Analytics failure cannot prevent a valid gameplay snapshot');
 const snapshot=await get.json();
 assert.equal(snapshot.version,7);
 assert.deepEqual(snapshot.state.frostfallRedeemWindow,promo,'Authenticated account-wide promotion is projected even outside a guild');
 assert.equal(overlaps,1,'GET analytics and authoritative snapshot read must overlap');
 const replay=await handle(new Request('https://example.invalid/gameplay',{method:'POST',headers,body:JSON.stringify({requestId:'replay-overlap-01',expectedVersion:6,command:{type:'claim'}})}));
 assert.equal(replay.status,200,'Receipt replay remains available when analytics fails');
 assert.deepEqual(await replay.json(),JSON.parse(JSON.stringify(saved)),'Replay returns the committed wire response without another settlement');
 assert.equal(overlaps,2,'POST analytics and receipt read must overlap');
 assert.equal(authoritativeCalls,2,'Replay avoids a second full game read');
 assert.equal(analyticsCalls,2);
 assert.deepEqual(snapshot.state.combatPowerAdjustment,powerRow,'The server row replaces a stale saved adjustment');
 promoProjection=null;powerProjection=null;
 const noClaim=await handle(new Request('https://example.invalid/gameplay',{headers}));
 assert.equal(noClaim.status,200);
 const cleared=(await noClaim.json()).state;
 assert.equal(cleared.frostfallRedeemWindow,undefined,'Unclaimed account cannot inherit a stored promotional interval');
 assert.equal('combatPowerAdjustment' in cleared,false,'Removing the row ends the adjustment on the next load');
 powerProjection={characterId:7};
 const malformed=await handle(new Request('https://example.invalid/gameplay',{headers}));
 assert.equal(malformed.status,200,'A malformed adjustment never blocks a save');
 assert.equal('combatPowerAdjustment' in (await malformed.json()).state,false);
 promoProjection={...promo,endsAt:new Date(1000+73*3600000).toISOString()};
 const invalidClaim=await handle(new Request('https://example.invalid/gameplay',{headers}));
 assert.equal(invalidClaim.status,503,'Malformed authoritative interval requires retry instead of losing earned rewards');
 console.log('PASS gameplay read overlap, analytics failure isolation and authoritative receipt replay');
}

async function fullSetHttpRouting(){
 const uid='alice',cid='11111111-1111-4111-8111-111111111111';
 const state=createCharacter(newGame(0),'IRONWARDEN','Full Set Fixture');
 state.character!.id=cid;
 const collection='ascendant-sakura-enchantment',preset='ascendant-sakura-name',badge='ascendant_sakura_blossom_crest';
 // Equipping a full Luxe set applies that set's own title, taken from the shared definition
 // rather than written out here, so the fixture follows the collection it equips.
 const setTitle=ULTRA_LUXE_FULL_SET_DEFINITIONS.find(row=>row[0]===collection)![4];
 state.character!.selectedCosmeticPetId='PET_001';
 const command={type:'ultra_luxe_full_set',args:{collectionId:collection,characterId:cid,expectedNameId:null}};
 const body={requestId:'luxe_full_set_http_fixture_123456789',expectedVersion:7,command};
 let reads=0,commits=0,undos=0,mode:'normal'|'stale'='normal';
 const services:GameplayServices={
  authenticate:async token=>token==='alice-token'?uid:null,randomId:()=>{throw Error('unexpected_random');},randomRoll:()=>{throw Error('unexpected_random');},
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(name==='record_online_command_outcome_server_v1')return null as T;
   assert.equal(args.p_account_id,uid);
   if(name==='load_online_game_ultra_luxe_v1'){reads++;return {state,version:7,walletGold:state.character!.gold,serverNow:1,ultraLuxeCollectionIds:[collection]} as T;}
   if(name==='undo_ultra_luxe_full_set_server_v1'){
    undos++;assert.equal(args.p_character_id,cid);assert.equal(args.p_equip_request_id,body.requestId);assert.equal(args.p_expected_version,8);
    return {gameplay:{state,version:9,serverNow:1},replayed:false,nameSelection:{accountId:uid,ownedIds:[preset],selectedId:null},badgeSelection:{accountId:uid,selectedId:'none'}} as T;
   }
   assert.equal(name,'commit_ultra_luxe_full_set_server_v1');commits++;
   if(mode==='stale')throw new GameplayError('STALE_ULTRA_LUXE_NAME_SELECTION');
   const response=args.p_response as {state:GameState;version:number};
   assert.equal(response.state.character?.profileTitle,setTitle);
   assert.equal(response.state.character?.selectedCosmeticPetId,'PET_001');
   assert.equal(response.state.character?.profileBackgroundId,'ascendant-sakura-petal-sanctuary');
   return {gameplay:response,replayed:false,nameSelection:{accountId:uid,ownedIds:[preset],selectedId:preset},badgeSelection:{accountId:uid,selectedId:badge},undoEquipRequestId:body.requestId} as T;
  }
 };
 const request=(flags:Partial<GameplayServices>,payload:unknown=body,token='alice-token')=>gameplayHandler({...services,...flags})(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify(payload)}));
 const enabled={ultraLuxeGrantAuthority:true,ultraLuxeFullSetAuthority:true};
 assert.equal((await request({})).status,403);
 assert.equal((await request({ultraLuxeFullSetAuthority:true})).status,403);
 assert.equal((await request({ultraLuxeGrantAuthority:true})).status,403);
 assert.equal((await request(enabled,body,'invalid-token')).status,401);
 assert.equal((await request(enabled,{...body,command:{type:'claim'}})).status,400);
 assert.equal((await request(enabled,{...body,command:{...command,args:{...command.args,accountId:'other'}}})).status,400);
 assert.equal(reads,0);assert.equal(commits,0);
 const accepted=await request(enabled);assert.equal(accepted.status,200);
 const receipt=await accepted.json();assert.equal(receipt.nameSelection.selectedId,preset);assert.equal(receipt.badgeSelection.selectedId,badge);assert.equal(receipt.undoEquipRequestId,body.requestId);
 const undo={requestId:'luxe_undo_set_http_fixture_123456789',expectedVersion:8,command:{type:'ultra_luxe_full_set_undo',args:{characterId:cid,equipRequestId:body.requestId}}};
 assert.equal((await request({},undo)).status,403);
 assert.equal((await request(enabled,{...undo,command:{...undo.command,args:{...undo.command.args,oldSlots:{}}}})).status,400);
 assert.equal(undos,0);
 const undone=await request(enabled,undo);assert.equal(undone.status,200);assert.equal((await undone.json()).badgeSelection.selectedId,'none');assert.equal(undos,1);
 assert.equal(reads,1);assert.equal(commits,1);
 mode='stale';assert.equal((await request(enabled)).status,409);
 assert.equal(reads,2);assert.equal(commits,2);
 console.log('PASS combined Ultra Luxe HTTP dispatch, independent authority flags, receipt prefix, account scope and stale conflict');
}


async function grantAuthoritySurvivesFullSetPause(){
 const state=createCharacter(newGame(0),'IRONWARDEN','Grant Pause Fixture');
 const cid='11111111-1111-4111-8111-111111111111';
 state.character!.id=cid;
 const sakura='ascendant-sakura-enchantment',storm='ascendant-stormforged-sovereign';
 const scene='ascendant-sakura-petal-sanctuary',frame='ascendant-sakura-blossom-crown',pet='ascendant-sakura-spirit-fox';
 Object.assign(state.character!,{profileBackgroundId:scene,profileBorderId:frame,selectedCosmeticPetId:pet,profileTitle:'Sakura Dreamkeeper'});
 const originalGold=state.character!.gold;
 let grants:unknown=[storm,sakura],commits=0;
 const services:GameplayServices={
  authenticate:async token=>token==='alice-token'?'alice':null,
  randomId:()=>{throw Error('unexpected_random');},randomRoll:()=>.25,
  ultraLuxeGrantAuthority:true,ultraLuxeFullSetAuthority:false,
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(name==='record_player_activity_server_v1'||name==='record_online_command_outcome_server_v1')return null as T;
   assert.equal(args.p_account_id,'alice');
   if(name==='read_online_game_receipt_ultra_luxe_v1')return null as T;
   if(name==='load_online_game_ultra_luxe_v1')return {state:structuredClone(state),version:7,serverNow:1,characterId:cid,walletGold:originalGold,guildMember:false,communityProgress:{},ultraLuxeCollectionIds:grants} as T;
   assert.equal(name,'commit_online_game_ultra_luxe_v1');
   assert.deepEqual(args.p_expected_grants,[sakura,storm]);
   const response=args.p_response as {state:GameState;version:number};
   assert.equal(response.state.character?.profileBackgroundId,scene);
   assert.equal(response.state.character?.profileBorderId,frame);
   assert.equal(response.state.character?.selectedCosmeticPetId,undefined);
   assert.equal(response.state.character?.profileTitle,'Sakura Dreamkeeper');
   assert.equal(response.state.character?.gold,originalGold);
   assert(response.state.account.unlockedTitleIds?.includes('ascendant-stormforged-title'));
   commits++;return response as T;
  },
 };
 const handle=gameplayHandler(services),headers={Authorization:'Bearer alice-token'};
 const get=()=>handle(new Request('https://example.invalid/gameplay',{headers}));
 const post=(command:unknown,requestId:string)=>handle(new Request('https://example.invalid/gameplay',{method:'POST',headers,body:JSON.stringify({command,requestId,expectedVersion:7})}));
 const read=await get();assert.equal(read.status,200);
 const snapshot=await read.json();assert.equal(snapshot.state.character.profileBackgroundId,scene);
 assert(snapshot.state.account.unlockedTitleIds.includes('ascendant-stormforged-title'));
 assert.equal(snapshot.state.character.selectedCosmeticPetId,undefined);assert(!snapshot.state.account.unlockedCosmeticPetIds.includes(pet));
 const saved=await post({type:'claim'},'grant-pause-claim-01');assert.equal(saved.status,200,await saved.clone().text());assert.equal(commits,1);
 assert.equal((await post({type:'ultra_luxe_full_set',args:{collectionId:storm,characterId:cid,expectedNameId:null}},'luxe_full_set_pause_fixture_123456789')).status,403);
 // Leftover grant rows of deleted collections are tolerated, but confer nothing.
 grants=[storm,sakura,'ascendant-draconic-dominion','ascendant-paradox-eternal','ascendant-celestial-sovereign','ascendant-abyssal-majesty'];
 const leftover=await get();assert.equal(leftover.status,200);
 const leftoverAccount=(await leftover.json()).state.account;
 assert(leftoverAccount.unlockedProfileBorderIds.includes(frame)&&!leftoverAccount.unlockedProfileBorderIds.some((id:string)=>/draconic|paradox|celestial|abyssal/.test(id)));
 assert(!leftoverAccount.unlockedTitleIds.some((id:string)=>/draconic|paradox|celestial|abyssal/.test(id)));
 for(const malformed of [undefined,{},[sakura,'unknown-grant'],[sakura,sakura],['sakura-enchantment']]){
  grants=malformed;assert.equal((await get()).status,503);
  assert.equal((await post({type:'claim'},'grant-pause-invalid-01')).status,503);
 }
 assert.equal(commits,1,'malformed authority never settles gameplay');
 console.log('PASS ordinary gameplay and owned six-set cosmetics survive combined-equip pause; malformed grants fail closed');
}

async function frostfallGoldExchangeAuthority(){
 const cid='11111111-1111-4111-8111-111111111111',id='FROSTFALL_CHRISTMAS_LIGHTS_2026';
 const initial=createCharacter(newGame(0),'IRONWARDEN','Light Exchange');
 initial.character!.id=cid;initial.character!.gold=100;initial.inventory={...initial.inventory,stacks:[{itemId:id,quantity:30}]};
 let state=initial,mode='closed',version=7,commits=0,modeReads=0;
 const receipts=new Map<string,{requestHash:string;response:unknown}>();
 const services:GameplayServices={
  authenticate:async token=>token==='alice-token'?'alice':null,randomId:()=>cid,randomRoll:()=>.25,
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(name==='record_player_activity_server_v1'||name==='record_online_command_outcome_server_v1'||name==='guild_quest_record_contributions_v1')return null as T;
   assert.equal(args.p_account_id,'alice');
   if(name==='read_online_game_receipt_server_v1')return (receipts.get(String(args.p_request_id))??null) as T;
   if(name==='load_online_game_server_v1')return {state:structuredClone(state),version,serverNow:Date.UTC(2026,11,29),characterId:cid,walletGold:state.character!.gold,guildMember:false,communityProgress:{}} as T;
   if(name==='frostfall_light_exchange_mode_2026'){modeReads++;return mode as T;}
   assert.equal(name,'commit_online_game_guild_pve_v1');
   assert.equal(args.p_expected_version,version);assert.equal(args.p_expected_gold,100);
   const response=args.p_response as {state:GameState;version:number};
   assert.equal(response.state.character!.gold,115);
   assert.equal(response.state.inventory.stacks.filter(x=>x.itemId===id).reduce((n,x)=>n+x.quantity,0),15);
   assert.deepEqual(args.p_contributions,[]);
   commits++;state=response.state;version=response.version;
   receipts.set(String(args.p_request_id),{requestHash:String(args.p_request_hash),response});
   return response as T;
  }
 };
 const handle=gameplayHandler(services),body={requestId:'light-gold-authority-001',expectedVersion:7,command:{type:'event_light_gold',args:{characterId:cid,quantity:15}}};
 const request=(payload=body,token='alice-token')=>handle(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify(payload)}));
 assert.equal((await request(body,'invalid')).status,401);
 assert.equal((await request()).status,400);assert.equal(commits,0);
 mode='tokens';assert.equal((await request()).status,400);assert.equal(commits,0);
 mode='gold';const accepted=await request();assert.equal(accepted.status,200);
 assert.equal((await accepted.json()).state.character.gold,115);assert.equal(commits,1);
 mode='closed';const replay=await request();assert.equal(replay.status,200);assert.equal((await replay.json()).state.character.gold,115);
 assert.equal(commits,1);assert.equal(modeReads,3,'Only fresh requests check current server eligibility; confirmed receipt remains replayable');
 console.log('PASS authoritative Frostfall gold exchange schedule, wallet CAS and receipt replay');
}

/** A host background hook lets the reply leave before best-effort telemetry settles. */
async function telemetryDoesNotDelayResponse(){
 let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
 let state:GameState|null=null,version=0,settled=0;const handed:Promise<unknown>[]=[],activity:string[]=[];
 const services:GameplayServices={authenticate:async token=>token==='t'?'alice':null,randomId:()=>'11111111-1111-4111-8111-111111111111',randomRoll:()=>.25,
  background:work=>{handed.push(work);},
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(name==='record_online_command_outcome_server_v1'||name==='record_player_activity_server_v1'){if(name==='record_player_activity_server_v1')activity.push(String(args.p_kind));await gate;settled++;return null as T;}
   if(name==='read_online_game_receipt_server_v1')return null as T;
   if(name==='load_online_game_server_v1')return {state:structuredClone(state),version,serverNow:1700000000000,characterId:null,walletGold:null,guildMember:false,communityProgress:{}} as T;
   if(name==='commit_online_game_guild_pve_v1'){const response=args.p_response as {state:GameState;version:number};state=response.state;version=response.version;return response as T;}
   throw new Error('unexpected RPC '+name);
  }};
 const response=await gameplayHandler(services)(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer t'},body:JSON.stringify({command:{type:'create',args:{classId:'IRONWARDEN',name:'Alice Hero'}},requestId:'create-bg-001',expectedVersion:0})}));
 assert.equal(response.status,200,'committed command replies while its outcome metric is still pending');
 assert.equal(settled,0,'the reply did not wait for telemetry');
 assert.equal(handed.length,3,'the activity record, quest record and outcome were handed to the host to finish');
 const read=await gameplayHandler(services)(new Request('https://example.invalid/gameplay',{headers:{Authorization:'Bearer t'}}));
 assert.equal(read.status,200,'a game load replies while its activity record is still pending');
 assert.equal(settled,0);assert.deepEqual(activity,['gameplay_action','foreground']);
 assert.equal((await gameplayHandler(services)(new Request('https://example.invalid/gameplay',{headers:{Authorization:'Bearer other'}}))).status,401);
 assert.equal(activity.length,2,'activity is recorded only after authentication');
 release();await Promise.all(handed);assert.equal(settled,3,'the handed telemetry still completes');
 console.log('PASS committed reply is not delayed by best-effort telemetry when the host provides a background hook');
}
async function confirmedTreeReadback(){
 const accountId='tree-owner';
 let state=createCharacter(newGame(0),'WAYFINDER','Tree Readback');
 state={...state,character:awardClassSkillXp(state.character!,100000).character};
 const characterId=state.character!.id,level=combinedClassCombatSkillProgress(state.character!).level;
 const root=statTreeV2('WAYFINDER').nodes.find(n=>n.root&&n.stat==='accuracyBps')!;
 assert.ok(root&&level>1&&level<=60);
 const effects=compileGameplayTreeV2('WAYFINDER',level,[root.id]);
 let version=7,buildRevision=1,reads=0,mode:'normal'|'foreign'|'stale'|'empty'|'refunded'|'keystone'='normal';
 const keystone=statTreeV2('WAYFINDER').nodes.find(n=>n.kind==='keystone'&&n.path===0)!;
 const route=statTreeRouteV2(statTreeV2('WAYFINDER'),new Set<string>(),keystone.id);
 const services:GameplayServices={
  authenticate:async token=>token==='tree-token'?accountId:null,
  randomId:()=>{throw Error('unexpected_random');},randomRoll:()=>{throw Error('unexpected_random');},
  compactSnapshotWireV1:true,
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   assert.equal(args.p_account_id,accountId);
   if(name==='record_player_activity_server_v1')return null as T;
   if(name==='load_online_game_server_v1')return {state:structuredClone(state),version,serverNow:1000,characterId,walletGold:state.character!.gold,guildMember:false,communityProgress:{}} as T;
   if(name==='read_gameplay_tree_server_v2'){
    reads++;assert.equal(args.p_character_id,characterId);assert.equal(args.p_expected_version,version);
    if(mode==='stale')throw Error('stale_state');
    return {accountId:mode==='foreign'?'another-owner':accountId,characterId,gameRevision:version,buildRevision,classId:'WAYFINDER',policyVersion:CONSTELLATION_POLICY_VERSION_V2,slotEmpty:mode==='empty',nodes:mode==='empty'?null:mode==='refunded'?[]:mode==='keystone'?route:[root.id]} as T;
   }
   throw Error('unexpected_rpc:'+name);
  },
 };
 const headers={Authorization:'Bearer tree-token'};
 const url='https://example.invalid/gameplay';
 const disabled=await gameplayHandler(services)(new Request(url,{headers}));
 assert.equal(disabled.status,200);assert.equal((await disabled.json()).confirmedTreeV2,undefined);assert.equal(reads,0);
 const handler=gameplayHandler({...services,statTreeAuthorityFromMs:1});
 assert.equal((await handler(new Request(url))).status,401);assert.equal(reads,0);
 const before=JSON.stringify(state);
 const full=await handler(new Request(url,{headers:{...headers,[COMPACT_WIRE_HEADER_V1]:COMPACT_WIRE_MODE_V1}}));
 assert.equal(full.status,200);
 const decoded=decodeWireSnapshotV1(await full.json(),accountId,null,false);
 const scoped=confirmedTreeDisplayEffectsV2(decoded.snapshot.confirmedTreeV2,{accountId,characterId,gameRevision:version});
 assert.deepEqual(scoped,{...effects});
 assert.deepEqual(confirmedTreeKeystoneEffectsV2(decoded.snapshot.confirmedTreeV2),[]);
 const gameplayState=decoded.snapshot.state as unknown as GameState;
 assert.ok(effectiveStats(gameplayState,scoped).accuracy>effectiveStats(gameplayState).accuracy);
 assert.ok(combatPowerRating(gameplayState,scoped).total>=combatPowerRating(gameplayState).total);
 assert.equal(Object.hasOwn(gameplayState,'confirmedTreeV2'),false);
 assert.equal(JSON.stringify(state),before);
 assert.ok(decoded.baseline);
 const repeat=await handler(new Request(url,{headers:{...headers,[COMPACT_WIRE_HEADER_V1]:COMPACT_WIRE_MODE_V1,[COMPACT_WIRE_TOKEN_HEADER_V1]:decoded.baseline!.token}}));
 assert.equal(repeat.status,200);
 const reopened=decodeWireSnapshotV1(await repeat.json(),accountId,decoded.baseline,false);
 assert.deepEqual(reopened.snapshot.confirmedTreeV2,decoded.snapshot.confirmedTreeV2);
 // Same authoritative row, real connected Keystone route and class-skill budget.
 assert.ok(route.length<=level-1,'fixture has enough tree points for Keystone');
 version++;buildRevision++;mode='keystone';
 const withKeystone=await handler(new Request(url,{headers}));
 assert.equal(withKeystone.status,200);
 const projected=(await withKeystone.json()).confirmedTreeV2;
 assert.deepEqual(projected.effectFamilies,[keystone.effect]);
 assert.deepEqual(projected.effects,{...compileGameplayTreeV2('WAYFINDER',level,route)});
 assert.deepEqual(compileGameplayTreeFamiliesV2('WAYFINDER',level,route),[keystone.effect]);
 assert.throws(()=>compileGameplayTreeFamiliesV2('WAYFINDER',level,[keystone.id]),/disconnected_nodes/);
 // A refunded final node is a valid persisted active build, not an empty
 // slot. Reopening at the new revision removes only the allocated bonuses.
 version++;buildRevision++;mode='refunded';
 const refunded=await handler(new Request(url,{headers}));
 assert.equal(refunded.status,200);
 const refundedTree=(await refunded.json()).confirmedTreeV2;
 assert.deepEqual(refundedTree.effectFamilies,[],'server emits explicit empty Keystone list on refund');
 const refundedProjection=confirmedTreeDisplayEffectsV2(refundedTree,{accountId,characterId,gameRevision:version});
 assert.deepEqual(refundedProjection,{});
 assert.deepEqual(effectiveStats(gameplayState,refundedProjection),effectiveStats(gameplayState));
 assert.deepEqual(combatPowerRating(gameplayState,refundedProjection),combatPowerRating(gameplayState));
 assert.equal(confirmedTreeDisplayEffectsV2(decoded.snapshot.confirmedTreeV2,{accountId,characterId,gameRevision:version}),undefined);
 version++;buildRevision++;mode='empty';
 const empty=await handler(new Request(url,{headers}));
 assert.equal(empty.status,200);assert.equal((await empty.json()).confirmedTreeV2,null);
 mode='foreign';assert.equal((await handler(new Request(url,{headers}))).status,503);
 mode='stale';assert.equal((await handler(new Request(url,{headers}))).status,409);
 console.log('PASS authenticated Stat Tree readback, compact parity, reset, owner/revision rejection and no saved stat mutation');
}

async function confirmedSoloHuntSettlement(){
 const accountId='solo-tree-owner',characterId='11111111-1111-4111-8111-111111111111';
 let state=createCharacter(newGame(0),'WAYFINDER','Solo Tree Tester');
 state={...state,character:{...awardClassSkillXp(state.character!,10000).character,id:characterId}};
 const root=statTreeV2('WAYFINDER').nodes.find(n=>n.root&&n.stat==='accuracyBps')!;
 const effects={...compileGameplayTreeV2('WAYFINDER',combinedClassCombatSkillProgress(state.character!).level,[root.id])};
 let version=7,clock=1000,buildRevision=1,nodes=[root.id],commits=0,treeReads=0;
 const receipts=new Map<string,{requestHash:string;response:unknown}>();
 const services:GameplayServices={
  authenticate:async token=>token==='solo-token'?accountId:null,
  randomId:()=>characterId,randomRoll:()=>.25,soloStatTreeAuthorityFromMs:1,
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(name==='record_online_command_outcome_server_v1'||name==='guild_quest_record_contributions_v1')return null as T;
   assert.equal(args.p_account_id,accountId);
   if(name==='record_player_activity_server_v1')return null as T;
   if(name==='load_online_game_server_v1')return {state:structuredClone(state),version,serverNow:clock,characterId,walletGold:state.character!.gold,guildMember:false,communityProgress:{}} as T;
   if(name==='read_online_game_receipt_server_v1')return (receipts.get(String(args.p_request_id))??null) as T;
   if(name==='read_gameplay_tree_server_v2'){
    treeReads++;
    assert.equal(args.p_character_id,characterId);assert.equal(args.p_expected_version,version);
    return {accountId,characterId,gameRevision:version,buildRevision,classId:'WAYFINDER',policyVersion:CONSTELLATION_POLICY_VERSION_V2,slotEmpty:false,nodes} as T;
   }
   if(name==='commit_online_game_guild_pve_v1'){
    assert.equal(args.p_expected_version,version);
    const response=args.p_response as {state:GameState;version:number};
    state=structuredClone(response.state);version=response.version;commits++;
    receipts.set(String(args.p_request_id),{requestHash:String(args.p_request_hash),response:structuredClone(response)});
    return response as T;
   }
   throw Error('unexpected_rpc:'+name);
  },
 };
 const handler=gameplayHandler(services),url='https://example.invalid/gameplay',headers={Authorization:'Bearer solo-token'};
 const post=(command:unknown,requestId:string,expectedVersion=version)=>handler(new Request(url,{method:'POST',headers,body:JSON.stringify({command,requestId,expectedVersion})}));
 const start={type:'start',args:{kind:'combat',id:'MOSS_RAT'}};
 assert.equal((await post({...start,args:{...start.args,soloHuntTreeV2:{effects:{attackFlat:10000}}}},'solo-inject-01')).status,400);
 assert.equal(commits,0);
 const started=await post(start,'solo-start-01');assert.equal(started.status,200);
 assert.deepEqual(state.activity?.soloHuntTreeV2?.effects,effects);
 const reload=await handler(new Request(url,{headers}));assert.equal(reload.status,200);
 const snapshot=await reload.json();
 assert.deepEqual(snapshot.state.activity.soloHuntTreeV2.effects,effects);
 const legacy={...state,activity:{...state.activity!,soloHuntTreeV2:undefined}};
 assert.ok(activeCombatRuntimeProjection(state)!.playerHitChance>=activeCombatRuntimeProjection(legacy)!.playerHitChance);
 clock+=120000;const expected=previewActivityReward(state,clock);
 // Simulate a later accepted allocation change independently of this hunt.
 nodes=['invalid-new-build'];buildRevision++;version++;
 const readsBeforeClaim=treeReads;
 const claimVersion=version;
 const claimed=await post({type:'claim'},'solo-claim-01');assert.equal(claimed.status,200);
 const payload=await claimed.json();
 assert.equal(payload.reward.kills,expected.kills);assert.equal(payload.reward.endHp,expected.endHp);
 assert.equal(treeReads,readsBeforeClaim,'claim without queue never rereads the new build');
 assert.equal(commits,2);
 const replay=await post({type:'claim'},'solo-claim-01',claimVersion);
 assert.equal(replay.status,200);assert.deepEqual(await replay.json(),payload);assert.equal(commits,2);
 const badStart=await post(start,'solo-invalid-build-01');assert.equal(badStart.status,400,'invalid selected nodes are a definitive pre-commit rejection');assert.equal(commits,2);
 assert.equal((await badStart.json()).error,'Review Stats & Skills before starting combat.');
 assert.equal(treeReads,readsBeforeClaim+1,'new combat must read and validate the latest build');
 // Reproduce the reported non-combat freeze: a valid fishing/forge command
 // must commit even when the saved combat tree is no longer compilable.
 state={...state,character:{...state.character!,level:10,xp:characterTotalXpAtLevel(10),gold:10000,activityQueue:[]},skills:state.skills.map(skill=>skill.skillId==='fishing'?{...skill,level:10,xp:totalXpAtLevel(10)}:skill),inventory:{...state.inventory,stacks:[...state.inventory.stacks.filter(x=>x.itemId!=='GREENWOOD_LOG'&&x.itemId!=='MOSS_FIBER'),{itemId:'GREENWOOD_LOG',quantity:100},{itemId:'MOSS_FIBER',quantity:100}]}};
 const readsBeforeFishing=treeReads;
 const fishing=await post({type:'start',args:{kind:'gathering',id:'MEADOW_PERCH_POOL'}},'solo-fishing-01');
 assert.equal(fishing.status,200);assert.equal(state.activity?.kind,'fishing');
 clock+=120000;
 const fishVersion=version;
 const fishClaim=await post({type:'claim'},'solo-fish-claim-01');
 assert.equal(fishClaim.status,200);const fishPayload=await fishClaim.json();assert.ok(fishPayload.reward.kills>0);
 const fishReplay=await post({type:'claim'},'solo-fish-claim-01',fishVersion);
 assert.equal(fishReplay.status,200);assert.deepEqual(await fishReplay.json(),fishPayload);
 const craftVersion=version;
 const craft=await post({type:'craft',args:{id:'CRAFT_REEDLINE_ROD',quantity:1}},'solo-fish-craft-01');
 assert.equal(craft.status,200);const craftPayload=await craft.json();
 assert.ok(state.account.equipmentCraftingQueue?.some(job=>job.recipeId==='CRAFT_REEDLINE_ROD'));
 const craftReplay=await post({type:'craft',args:{id:'CRAFT_REEDLINE_ROD',quantity:1}},'solo-fish-craft-01',craftVersion);
 assert.equal(craftReplay.status,200);assert.deepEqual(await craftReplay.json(),craftPayload);
 assert.equal(treeReads,readsBeforeFishing,'fishing and crafting never read an unrelated combat build');
 assert.equal(commits,5,'claims and crafts replay without duplicate commits');
 console.log('PASS server solo start, frozen allocation reload, offline settlement independent of invalid new build and idempotent claim');
 // Independently opt into the new boundary handoff and exercise the real
 // gameplay handler, revision-scoped read and durable receipt.
 services.soloStatTreeLiveRefresh=true;
 state=createCharacter(newGame(0),'WAYFINDER','Live Tree Tester');
 state={...state,character:{...awardClassSkillXp(state.character!,10000).character,id:characterId}};
 nodes=[root.id];buildRevision++;version++;
 assert.equal((await post(start,'solo-live-start-01')).status,200);
 const liveRead=await handler(new Request(url,{headers}));
 assert.equal(liveRead.status,200);assert.equal((await liveRead.json()).liveStatTreeRefreshV2,true);
 const liveStart=clock,oldRevision=buildRevision,startedAt=state.activity?.startedAtMs;
 nodes=[];buildRevision++;version++;clock++;
 const liveClaimVersion=version;
 const liveClaim=await post({type:'claim'},'solo-live-claim-01');
 assert.equal(liveClaim.status,200);
 const livePayload=await liveClaim.json();
 assert.equal(livePayload.reward.kills,0);
 assert.equal(state.activity?.soloHuntTreeV2?.buildRevision,oldRevision);
 assert.equal(state.activity?.pendingSoloHuntTreeV2?.buildRevision,buildRevision);
 assert.deepEqual(state.activity?.pendingSoloHuntTreeV2?.effects,{});
 const liveReplay=await post({type:'claim'},'solo-live-claim-01',liveClaimVersion);
 assert.equal(liveReplay.status,200);assert.deepEqual(await liveReplay.json(),livePayload);
 while(clock<liveStart+120000&&previewActivityReward(state,clock).kills===0)clock+=100;
 assert.ok(previewActivityReward(state,clock).kills>0);
 const boundary=await post({type:'claim'},'solo-live-boundary-01');
 assert.equal(boundary.status,200);
 assert.equal(state.activity?.soloHuntTreeV2?.buildRevision,buildRevision);
 assert.deepEqual(state.activity?.soloHuntTreeV2?.effects,{});
 assert.equal(state.activity?.pendingSoloHuntTreeV2,undefined);
 assert.equal(state.activity?.startedAtMs,startedAt);
 services.soloStatTreeLiveRefresh=false;
 const gatedRead=await handler(new Request(url,{headers}));
 assert.equal(gatedRead.status,200);assert.equal((await gatedRead.json()).liveStatTreeRefreshV2,undefined);
 services.soloStatTreeLiveRefresh=true;
 state={...state,activity:null};
 const idleRead=await handler(new Request(url,{headers}));
 assert.equal(idleRead.status,200);assert.equal((await idleRead.json()).liveStatTreeRefreshV2,undefined);
 console.log('PASS gated ordinary hunt revision handoff, empty refund and durable replay');
}

function verifiedGameplaySkillSelection(){
 for(const field of ['RESOURCE_BY_CLASS_V2','RESOURCE_NAME_V2','RESOURCE_CAP_V2','TRIGGERS_V2'] as const)assert.deepEqual(mobileResourcePolicy[field],canonicalResourcePolicy[field],'mobile resource policy drift: '+field);
 const early={specializationId:null,capstoneId:null,activeSkills:[{skillId:'v2:skill:wayfinder:windshot',variantId:'v2:skill:wayfinder:windshot:gale'}],talentRanks:{},signaturePassiveIds:[]};
 assert.deepEqual(compileGameplaySkillSelectionV2('WAYFINDER',1,early),early);
 assert.throws(()=>compileGameplaySkillSelectionV2('HEXWEAVER',1,early),/unknown_skill/);
 assert.throws(()=>compileGameplaySkillSelectionV2('WAYFINDER',1,{...early,activeSkills:[...early.activeSkills,...early.activeSkills]}),/duplicate_skill/);
 assert.throws(()=>compileGameplaySkillSelectionV2('WAYFINDER',1,{...early,activeSkills:[{...early.activeSkills[0],variantId:'v2:skill:wayfinder:windshot:swift'}]}),/variant_locked/);
 assert.throws(()=>compileGameplaySkillSelectionV2('WAYFINDER',1,{...early,attackPower:99999}),/skill_selection/);
 assert.throws(()=>compileGameplaySkillSelectionV2('WAYFINDER',1,{...early,capstoneId:'v2:capstone:wayfinder:perfect_aim'}),/capstone_locked/);
 const profile=compileGameplayCompactSkillsV2('WAYFINDER',1,early);
 assert.equal(profile.selectedIds.length,1);
 assert.deepEqual(profile.unresolved,[],'basic authored skills are fully compact-runtime representable');
 assert.ok(profile.direct.every(a=>a.id.startsWith('WF_SHOT')));
 assert.equal(profile.resource,'focus');
 assert.ok(profile.direct.some(a=>a.resourceSpend?.spend===1));
 const deadeye=compileGameplayCompactSkillsV2('WAYFINDER',20,{...early,specializationId:'v2:spec:wayfinder:deadeye'});
 assert.ok(Math.abs((deadeye.statBonus?.critChance??0)-.04)<1e-8,'Deadeye actual crit bonus derived from authored compiler');
 const numerical=compileGameplayCompactSkillsV2('WAYFINDER',20,{...early,specializationId:'v2:spec:wayfinder:deadeye',talentRanks:{'v2:passive:wayfinder:eagle_eye':1}});
 assert.ok(Math.abs((numerical.statBonus?.accuracy??0)-(deadeye.statBonus?.accuracy??0)-28/1400)<1e-8,'numerical Eagle Eye applied exactly once');
 assert.deepEqual(numerical.passiveRanks,{},'fully compiled numerical talent requires no encounter proc');
 assert.equal(assertCompactRuntimeSupportV2(numerical,'hunt'),numerical);
 const conditional=compileGameplayCompactSkillsV2('WAYFINDER',30,{...early,specializationId:'v2:spec:wayfinder:deadeye',talentRanks:{'v2:passive:wayfinder:quick_nock':1,'v2:passive:wayfinder:relentless_arrows':1}});
 assert.equal(conditional.passiveRanks?.['v2:passive:wayfinder:relentless_arrows'],1);
 assert.equal(assertCompactRuntimeSupportV2(conditional,'hunt'),conditional,'single-hit Relentless Arrows has an actual hit counter');
 assert.equal(assertCompactRuntimeSupportV2(conditional,'story'),conditional);
 assert.throws(()=>assertCompactRuntimeSupportV2({...conditional,direct:[{...conditional.direct[0],damage:[...conditional.direct[0].damage,...conditional.direct[0].damage]}]},'hunt'),/reactive_or_conditional_passive/,'multi-hit aggregation remains gated');
 // Marked-target bonuses are compiled into actual direct damage, not
 // a second runtime rank; multi-hit abilities retain their explicit omission.
 const markBuild={...early,specializationId:'v2:spec:wayfinder:deadeye',activeSkills:[...early.activeSkills,{skillId:'v2:skill:wayfinder:hunter_mark',variantId:'v2:skill:wayfinder:hunter_mark:weak_point'}],talentRanks:{'v2:passive:wayfinder:eagle_eye':1,'v2:passive:wayfinder:deadly_window':2,'v2:passive:wayfinder:true_shot':3}};
 const marked=compileGameplayCompactSkillsV2('WAYFINDER',60,markBuild);
 assert.ok(marked.direct.some(s=>s.modifiers?.some(m=>m.authoredDebuff&&m.tag==='damage_taken')));
 assert.ok(marked.direct.every(s=>s.damage.every(d=>Math.abs((d.criticalDamageBonusVsMarked??0)-.08)<1e-8&&Math.abs((d.criticalHitBonusVsMarked??0)-.06)<1e-8)));
 for(const lane of ['hunt','story'] as const)assert.deepEqual(projectCompactRuntimeSupportV2(marked,lane).omitted,[]);
 const multiMarked=compileGameplayCompactSkillsV2('WAYFINDER',60,{...markBuild,activeSkills:[{skillId:'v2:skill:wayfinder:twin_arrows',variantId:'v2:skill:wayfinder:twin_arrows:volley'}]});
 assert.ok(multiMarked.unresolved.length,'aggregated multi-hit conditional damage must remain reported');
 // Lightfoot and Arcane Footing already enter the simplified Speed
 // projection, not a second reactive talent path.
 const trail=compileGameplayCompactSkillsV2('WAYFINDER',60,{...markBuild,talentRanks:{'v2:passive:wayfinder:lightfoot':1,'v2:passive:wayfinder:trail_sense':3}});
 const noTrail=compileGameplayCompactSkillsV2('WAYFINDER',60,{...markBuild,talentRanks:{}});
 assert.ok(Math.abs((trail.statBonus!.speed-noTrail.statBonus!.speed)-28/1400)<1e-8);
 assert.equal(trail.passiveRanks?.['v2:passive:wayfinder:lightfoot'],undefined);
 for(const lane of ['hunt','story'] as const)assert.deepEqual(projectCompactRuntimeSupportV2(trail,lane).omitted,[]);
 const paceBuild=compileGameplayCompactSkillsV2('WAYFINDER',60,{...early,specializationId:'v2:spec:wayfinder:pathfinder',activeSkills:[{skillId:'v2:skill:wayfinder:perfect_quarry',variantId:'v2:skill:wayfinder:perfect_quarry:sniper'}],talentRanks:{'v2:passive:wayfinder:quick_nock':1,'v2:passive:wayfinder:relentless_arrows':2,'v2:passive:wayfinder:unbroken_pace':3}});
 assert.ok(paceBuild.direct.some(s=>s.modifiers?.some(m=>m.tag==='haste'&&Math.abs(m.value-.06)<1e-8&&m.durationMs===4000)));
 assert.equal(paceBuild.passiveRanks?.['v2:passive:wayfinder:unbroken_pace'],undefined);
 for(const lane of ['hunt','story'] as const)assert.deepEqual(projectCompactRuntimeSupportV2(paceBuild,lane).omitted,[]);
 // A pure coefficient talent is already part of the selected authored cast.
 // Requiring a separate reactive rank would falsely report the applied talent
 // as omitted. Preserve the actual multiplier and do not double count it.
 const titan={specializationId:'v2:spec:ravager:berserker',capstoneId:null,activeSkills:[{skillId:'v2:skill:ravager:titan_swing',variantId:'v2:skill:ravager:titan_swing:brutal'}],talentRanks:{},signaturePassiveIds:[]};
 const titanBase=compileGameplayCompactSkillsV2('RAVAGER',40,titan);
 const dawnRenewalProfile=compileGameplayCompactSkillsV2('DAWNKEEPER',60,{specializationId:'v2:spec:dawnkeeper:lightbringer',capstoneId:'v2:capstone:dawnkeeper:dawn_renewal',activeSkills:[{skillId:'v2:skill:dawnkeeper:dawn_mend',variantId:'v2:skill:dawnkeeper:dawn_mend:mercy'}],talentRanks:{},signaturePassiveIds:[]});
 assertCompactRuntimeSupportV2(dawnRenewalProfile,'story');assert.equal(dawnRenewalProfile.supportStoryTimeline,true);
 assert.ok(projectCompactRuntimeSupportV2(dawnRenewalProfile,'hunt').omitted.includes('capstone:v2:capstone:dawnkeeper:dawn_renewal'));
 const dawnBuff=compileGameplayCompactSkillsV2('DAWNKEEPER',60,{specializationId:'v2:spec:dawnkeeper:sunwarden',capstoneId:null,activeSkills:[{skillId:'v2:skill:dawnkeeper:solar_hymn',variantId:'v2:skill:dawnkeeper:solar_hymn:war_hymn'}],talentRanks:{},signaturePassiveIds:[]});
 assert.ok(dawnBuff.support?.some(s=>s.modifiers?.some(m=>m.tag==='damage_done')));
 assertCompactRuntimeSupportV2(dawnBuff,'story');
 const dawnBuffHunt=projectCompactRuntimeSupportV2(dawnBuff,'hunt');
 assert.ok(dawnBuffHunt.omitted.some(s=>s.startsWith('support_modifier:')));
 const cleanse=compileGameplayCompactSkillsV2('DAWNKEEPER',60,{specializationId:'v2:spec:dawnkeeper:lightbringer',capstoneId:null,activeSkills:[{skillId:'v2:skill:dawnkeeper:purifying_light',variantId:'v2:skill:dawnkeeper:purifying_light:cleanse'}],talentRanks:{},signaturePassiveIds:[]});
 assert.ok(cleanse.unresolved.length,'cleanse must not be reported as executed in a lane without hostile status state');
 const stone=compileGameplayCompactSkillsV2('STONECALLER',60,{specializationId:'v2:spec:stonecaller:runeshaper',capstoneId:'v2:capstone:stonecaller:ritual_surge',activeSkills:[{skillId:'v2:skill:stonecaller:thunder_totem',variantId:'v2:skill:stonecaller:thunder_totem:storm_drum'}],talentRanks:{},signaturePassiveIds:[]});
 assert.ok(stone.direct.some(s=>s.totem));
 const stoneProjected=projectCompactRuntimeSupportV2(stone,'story');assert.equal(stoneProjected.profile.capstoneId,stone.capstoneId);
 const stoneHunt=projectCompactRuntimeSupportV2(stone,'hunt');
 assert.ok(stoneHunt.omitted.includes('capstone:v2:capstone:stonecaller:ritual_surge'));
 assert.ok(stoneHunt.omitted.some(s=>s.startsWith('totem:')));
 assert.ok(stoneHunt.profile.direct.every(s=>!s.totem));assertCompactRuntimeSupportV2(stoneHunt.profile,'hunt');
 for(const [spec,capstone] of [['fortress','immovable'],['guardian','sheltering_wall']]){
  const base={...titan,specializationId:'v2:spec:bastion:'+spec,capstoneId:'v2:capstone:bastion:'+capstone,activeSkills:[{skillId:'v2:skill:bastion:bulwark_pulse',variantId:'v2:skill:bastion:bulwark_pulse:wide_rampart'},{skillId:'v2:skill:bastion:bastion_challenge',variantId:'v2:skill:bastion:bastion_challenge:anchor'},{skillId:'v2:skill:bastion:fortress_rebuff',variantId:'v2:skill:bastion:fortress_rebuff:heavy_rebuff'}],talentRanks:{'v2:passive:bastion:heavy_presence':1,'v2:passive:bastion:seismic_guard':2,'v2:passive:bastion:unbroken_line':3}};
  const bastion=compileGameplayCompactSkillsV2('BASTION',60,base);
  assertCompactRuntimeSupportV2(bastion,'story');
  assert.ok(bastion.direct.some(s=>s.taunt));
  assert.ok(bastion.support?.some(s=>s.effects.some(e=>e.partyShield)));
  const self=compileGameplayCompactSkillsV2('BASTION',60,{...base,activeSkills:[{skillId:'v2:skill:bastion:bulwark_pulse',variantId:'v2:skill:bastion:bulwark_pulse:deep_foundation'}]});
  assert.ok(!self.support?.some(s=>s.effects.some(e=>e.partyShield)));
  assert.ok(projectCompactRuntimeSupportV2(bastion,'hunt').omitted.includes('capstone:v2:capstone:bastion:'+capstone));
  const mixed=compileGameplayCompactSkillsV2('BASTION',60,{...base,activeSkills:[{skillId:'v2:skill:bastion:layered_fortress',variantId:'v2:skill:bastion:layered_fortress:granite'},{skillId:'v2:skill:bastion:citadel_slam',variantId:'v2:skill:bastion:citadel_slam:quake'}]});
  const projectedMixed=projectCompactRuntimeSupportV2(mixed,'hunt');
  assert.ok(projectedMixed.omitted.includes('bastion_timeline'),'dropping Barrier resource also drops its dependent story flag');
  assert.equal(projectedMixed.profile.bastionStoryTimeline,undefined);
  assertCompactRuntimeSupportV2(projectedMixed.profile,'hunt');
 }
 const fury=compileGameplayCompactSkillsV2('RAVAGER',60,{...titan,capstoneId:'v2:capstone:ravager:unbound_fury'});
 assertCompactRuntimeSupportV2(fury,'story');
 assert.ok(projectCompactRuntimeSupportV2(fury,'hunt').omitted.includes('capstone:v2:capstone:ravager:unbound_fury'));
 // Fury's HP-dependent generation is not available in split-clock hunts.
 const furyTalents={...fury,passiveRanks:Object.fromEntries(['adrenaline','relentless','unchained'].map(n=>['v2:passive:ravager:'+n,3]))};
 assertCompactRuntimeSupportV2(furyTalents,'story');
 for(const id of Object.keys(furyTalents.passiveRanks))assert.ok(projectCompactRuntimeSupportV2(furyTalents,'hunt').omitted.includes('passive:'+id));
 const weaveBuild=compileGameplayCompactSkillsV2('HEXWEAVER',60,{specializationId:'v2:spec:hexweaver:cursebinder',capstoneId:'v2:capstone:hexweaver:endless_weave',activeSkills:[{skillId:'v2:skill:hexweaver:black_thread',variantId:'v2:skill:hexweaver:black_thread:wither'}],talentRanks:{},signaturePassiveIds:[]});
 for(const lane of ['hunt','story'] as const)assertCompactRuntimeSupportV2(weaveBuild,lane);
 for(const rank of [1,2,3]){
  const heavy=compileGameplayCompactSkillsV2('RAVAGER',40,{...titan,talentRanks:{'v2:passive:ravager:heavy_hands':rank}});
  assert.equal(heavy.passiveRanks?.['v2:passive:ravager:heavy_hands'],undefined);
  assert.ok(Math.abs(heavy.direct[0].damage[0].coeff-titanBase.direct[0].damage[0].coeff*(1+.03*rank))<.000002);
  for(const lane of ['hunt','story'] as const){
   const projected=projectCompactRuntimeSupportV2(heavy,lane);
   assert.ok(!projected.omitted.includes('passive:v2:passive:ravager:heavy_hands'));
   assert.deepEqual(projected.profile.direct[0].damage,heavy.direct[0].damage,'frozen coefficient preserved');
  }
 }
 // Merciless requires its preceding ranks. Weak Point penetration still
 // has a separately reported omission; don't lose Merciless's valid metadata.
 const merciless=compileGameplayCompactSkillsV2('RAVAGER',60,{...titan,specializationId:'v2:spec:ravager:executioner',capstoneId:'v2:capstone:ravager:final_verdict',talentRanks:{'v2:passive:ravager:heavy_hands':1,'v2:passive:ravager:weak_point':2,'v2:passive:ravager:merciless':3}});
 assert.ok(merciless.direct.some(s=>s.damage.some(d=>d.additionalExecuteBelowHpPct===.30&&Math.abs((d.additionalExecuteBonus??0)-.12)<1e-8)));
 assert.equal(merciless.passiveRanks?.['v2:passive:ravager:merciless'],undefined);
 for(const lane of ['hunt','story'] as const){
  const projected=projectCompactRuntimeSupportV2(merciless,lane);
  assert.equal(projected.profile.capstoneId,'v2:capstone:ravager:final_verdict');
  assert.ok(!projected.omitted.includes('passive:v2:passive:ravager:merciless'));
  assert.ok(projected.omitted.includes('passive:v2:passive:ravager:weak_point'),'unimplemented penetration remains visible');
 }
 // Canonical single-effect lifesteal variants now retain their actual
 // recovery rate in both projected solo lanes. Rupture also preserves its
 // authored coefficient and is handled by the encounter's own DoT queue.
 for(const [cls,spec,skill,variant,rate] of [
  ['DREADGUARD','bloodbound','soul_rend','blood_rend',.12],
  ['HEXWEAVER','cursebinder','hex_detonation','soul_rend',.10]
 ] as const){
  const prefix='v2:skill:'+cls.toLowerCase()+':'+skill;
  const compiled=compileGameplayCompactSkillsV2(cls,40,{specializationId:'v2:spec:'+cls.toLowerCase()+':'+spec,capstoneId:null,activeSkills:[{skillId:prefix,variantId:prefix+':'+variant}],talentRanks:{},signaturePassiveIds:[]});
  assert.equal(compiled.direct.length,1);
  assert.equal(compiled.direct[0].lifestealPct,rate);
  assert.deepEqual(compiled.unresolved,[]);
  for(const lane of ['hunt','story'] as const){
   const projected=projectCompactRuntimeSupportV2(compiled,lane);
   assert.equal(projected.profile.direct[0].lifestealPct,rate);
   assert.ok(!projected.omitted.includes('effect:'+compiled.selectedIds[0]));
  }
 }
 const rupture=compileGameplayCompactSkillsV2('HEXWEAVER',40,{specializationId:'v2:spec:hexweaver:cursebinder',capstoneId:null,activeSkills:[{skillId:'v2:skill:hexweaver:black_thread',variantId:'v2:skill:hexweaver:black_thread:rupture'}],talentRanks:{},signaturePassiveIds:[]});
 assert.equal(rupture.direct.length,1);
 assert.equal(rupture.direct[0].consumeOwnedDotFraction,.35);
 assert.deepEqual(rupture.unresolved,[]);
 for(const lane of ['hunt','story'] as const)assertCompactRuntimeSupportV2(rupture,lane);
 assert.deepEqual(compileGameplayCompactSkillsV2('WAYFINDER',1,{...early,activeSkills:[]}).direct,[]);
 const dawn={specializationId:null,capstoneId:null,activeSkills:[{skillId:'v2:skill:dawnkeeper:dawn_mend',variantId:'v2:skill:dawnkeeper:dawn_mend:mercy'}],talentRanks:{},signaturePassiveIds:[]};
 assert.throws(()=>compileGameplayCompactSkillsV2('DAWNKEEPER',1,dawn),/skill_locked/);
 const dawnProfile=compileGameplayCompactSkillsV2('DAWNKEEPER',10,{...dawn,specializationId:'v2:spec:dawnkeeper:lightbringer'});
 assert.deepEqual(dawnProfile.unresolved,[],'support cast timing and restoration are compact-runtime representable');
 assert.equal(dawnProfile.direct.length,0);
 assert.ok(dawnProfile.support?.some(a=>a.id.startsWith('DK_HEAL')&&a.effects.some(e=>e.kind==='heal')));
 const guard={specializationId:null,capstoneId:null,activeSkills:[{skillId:'v2:skill:ironwarden:oathwall',variantId:'v2:skill:ironwarden:oathwall:stone_oath'}],talentRanks:{},signaturePassiveIds:[]};
 const guardProfile=compileGameplayCompactSkillsV2('IRONWARDEN',1,guard);
 assert.deepEqual(guardProfile.unresolved,[],'resource spenders are compact-runtime representable');
 assert.ok(guardProfile.support?.some(a=>a.effects.some(e=>e.kind==='shield')));
 const thread={specializationId:null,capstoneId:null,activeSkills:[{skillId:'v2:skill:hexweaver:black_thread',variantId:'v2:skill:hexweaver:black_thread:wither'}],talentRanks:{},signaturePassiveIds:[]};
 const threadProfile=compileGameplayCompactSkillsV2('HEXWEAVER',1,thread);
 assert.deepEqual(threadProfile.unresolved,[],'periodic resource skills are compact-runtime representable');
 assert.ok(threadProfile.direct.some(a=>a.dots?.length),'authored Black Thread periodic effect is compiled');
 const sunthread={...dawn,activeSkills:[{skillId:'v2:skill:dawnkeeper:sunthread',variantId:'v2:skill:dawnkeeper:sunthread:golden_thread'}]};
 assert.ok(compileGameplayCompactSkillsV2('DAWNKEEPER',1,sunthread).support?.some(a=>a.effects.some(e=>e.kind==='hot')),'authored Sunthread restoration ticks are compiled');
 const crush={...early,activeSkills:[{skillId:'v2:skill:ravager:crush_guard',variantId:'v2:skill:ravager:crush_guard:shatter'}]};
 assert.ok(compileGameplayCompactSkillsV2('RAVAGER',1,crush).direct.some(a=>a.modifiers?.some(m=>m.subject==='enemy'&&m.tag==='damage_taken')),'authored Crush Guard vulnerability is compiled');
 const nullScript={...early,activeSkills:[{skillId:'v2:skill:hexweaver:null_script',variantId:'v2:skill:hexweaver:null_script:silence_script'}]};
 assert.ok(compileGameplayCompactSkillsV2('HEXWEAVER',1,nullScript).direct.some(a=>a.interrupt&&a.interruptOnly),'authored Null Script retains its casting condition');
 // Knife Dancer authored evasion variants must reach the compact profile
 // with their original rating and duration, including pure defensive casts.
 for(const [skill,variant,rating,duration] of [
  ['feintstep','ghoststep',28,4500],['blade_flurry','shadow',84,4500],['shadow_veil','untouchable',56,6000],
 ] as const){
  const prefix='v2:skill:knife_dancer:'+skill;
  const profile=compileGameplayCompactSkillsV2('KNIFE_DANCER',40,{...early,specializationId:'v2:spec:knife_dancer:bladedancer',activeSkills:[{skillId:prefix,variantId:prefix+':'+variant}]});
  assert.equal(profile.rhythmEvadeTimeline,true);
  assert.deepEqual(profile.unresolved,[],skill+' should compile without discarding the evasion effect');
  assert.ok(profile.direct.some(a=>a.modifiers?.some(m=>m.tag==='evasion'&&Math.abs(m.value-rating/1400)<1e-9&&m.durationMs===duration)),skill+' original authored rating and duration');
  assertCompactRuntimeSupportV2(profile,'hunt');assertCompactRuntimeSupportV2(profile,'story');
 }
 for(const [skill,variant] of [['twin_fang','safe_cut'],['final_dance','blood_waltz']] as const){
  const prefix='v2:skill:knife_dancer:'+skill;
  const profile=compileGameplayCompactSkillsV2('KNIFE_DANCER',40,{...early,specializationId:'v2:spec:knife_dancer:bladedancer',activeSkills:[{skillId:prefix,variantId:prefix+':'+variant}]});
  assert.deepEqual(profile.unresolved,[]);
  assert.equal(profile.direct.find(a=>a.selfHealCoeff)?.selfHealCoeff,.28);
  assertCompactRuntimeSupportV2(profile,'hunt');assertCompactRuntimeSupportV2(profile,'story');
 }
 // Full active catalogue: all eighteen variants under both specializations.
 const knifeVariants=[
  ['scarlet_loop','flurry','red_edge','shadow_arc'],
  ['feintstep','ghoststep','lunge','counterstep'],
  ['blade_flurry','rapid','precise','shadow'],
  ['twin_fang','venom','finisher','safe_cut'],
  ['shadow_veil','untouchable','assassin','smoke_screen'],
  ['final_dance','blood_waltz','perfect_finale','flow_state']
 ];
 let knifeCoverage=0;
 for(const spec of ['bladedancer','shadowblade'])for(const [skill,...variants] of knifeVariants)for(const variant of variants){
  const prefix='v2:skill:knife_dancer:'+skill;
  const profile=compileGameplayCompactSkillsV2('KNIFE_DANCER',40,{...early,specializationId:'v2:spec:knife_dancer:'+spec,activeSkills:[{skillId:prefix,variantId:prefix+':'+variant}]});
  assert.deepEqual(profile.unresolved,[],spec+'/'+skill+'/'+variant);
  assertCompactRuntimeSupportV2(profile,'hunt');assertCompactRuntimeSupportV2(profile,'story');
  if(variant==='flow_state')assert.ok(profile.direct.some(a=>a.modifiers?.some(m=>m.tag==='haste'&&m.value===.04&&m.durationMs===5000)));
  knifeCoverage++;
 }
 assert.equal(knifeCoverage,36);
 console.log('PASS Knife Dancer 18 active variants x 2 specializations in both compact lanes; talents and capstones remain gated');
 const talentId=(name:string)=>'v2:passive:knife_dancer:'+name;
 // Max nine points at level 60; all nine nodes cannot be simultaneously
 // invested because the third node in each row needs two prior ranks.
 const knifeBuild={...early,specializationId:'v2:spec:knife_dancer:bladedancer',capstoneId:'v2:capstone:knife_dancer:scarlet_crescendo',activeSkills:[{skillId:'v2:skill:knife_dancer:twin_fang',variantId:'v2:skill:knife_dancer:twin_fang:finisher'}]};
 const talentRows=[['quick_steel','chain_keeper','endless_dance'],['fine_edge','critical_tempo','perfect_point'],['light_steps','countercraft','exit_wound']];
 const untalentedProfile=compileGameplayCompactSkillsV2('KNIFE_DANCER',60,{...knifeBuild,talentRanks:{}});
 const legalProfiles=talentRows.map(row=>compileGameplayCompactSkillsV2('KNIFE_DANCER',60,{...knifeBuild,talentRanks:Object.fromEntries(row.map((name,i)=>[talentId(name),i===1?2:1]))}));
 for(const p of legalProfiles){assert.deepEqual(p.unresolved,[]);assertCompactRuntimeSupportV2(p,'hunt');assertCompactRuntimeSupportV2(p,'story');}
 assert.ok(legalProfiles[1].direct.some(a=>a.damage.some(d=>Math.abs((d.critMultiplierBonus??0)-.04)<1e-8)));
 assert.ok(legalProfiles[0].direct[0].damage[0].coeff>untalentedProfile.direct[0].damage[0].coeff,'Chain Keeper baked in exactly once');
 assert.ok(legalProfiles[0].statBonus!.speed>untalentedProfile.statBonus!.speed,'Quick Steel uses simplified Speed');
 assert.ok(legalProfiles[2].statBonus!.speed>untalentedProfile.statBonus!.speed,'Light Steps uses simplified Speed');
 for(const rank of [1,2,3]){
  for(const name of ['quick_steel','light_steps']){
   const p=compileGameplayCompactSkillsV2('KNIFE_DANCER',60,{...knifeBuild,talentRanks:{[talentId(name)]:rank}});
   assert.ok(Math.abs(p.statBonus!.speed-untalentedProfile.statBonus!.speed-.02*rank)<1e-8,name+' permanent Speed at rank '+rank);
   assert.equal(p.passiveRanks?.[talentId(name)],undefined,name+' must not also enter reactive metadata');
  }
 }
 const bothSpeed=compileGameplayCompactSkillsV2('KNIFE_DANCER',60,{...knifeBuild,talentRanks:{[talentId('quick_steel')]:3,[talentId('light_steps')]:3}});
 assert.ok(Math.abs(bothSpeed.statBonus!.speed-untalentedProfile.statBonus!.speed-.12)<1e-8,'both legacy channels enter nominal Speed exactly once');

 const counterRanks=Object.fromEntries(talentRows[2].map((name,i)=>[talentId(name),i===1?2:1]));
 const counterBuild=compileGameplayCompactSkillsV2('KNIFE_DANCER',60,{...knifeBuild,talentRanks:counterRanks,specializationId:'v2:spec:knife_dancer:shadowblade',capstoneId:'v2:capstone:knife_dancer:silent_answer'});
 assert.deepEqual(counterBuild.unresolved,[]);
 assertCompactRuntimeSupportV2(counterBuild,'hunt');assertCompactRuntimeSupportV2(counterBuild,'story');
 assert.throws(()=>compileGameplayCompactSkillsV2('KNIFE_DANCER',60,{...knifeBuild,talentRanks:{},capstoneId:'v2:capstone:knife_dancer:silent_answer'}),/capstone_invalid/);
 console.log('PASS Knife Dancer nine talent nodes tested in legal prerequisite rows and both specialization capstones');
 // Deadeye's specialization is an authored scoped critical multiplier, not
 // an unresolved effect or a permanent global critical increase.
 const deadeyeScoped=compileGameplayCompactSkillsV2('WAYFINDER',40,{...early,specializationId:'v2:spec:wayfinder:deadeye',activeSkills:[{skillId:'v2:skill:wayfinder:perfect_quarry',variantId:'v2:skill:wayfinder:perfect_quarry:sniper'}]});
 assert.deepEqual(deadeyeScoped.unresolved,[]);
 assert.ok(deadeyeScoped.direct.some(a=>a.damage.some(d=>d.critMultiplierBonus===.05)));
 assertCompactRuntimeSupportV2(deadeyeScoped,'hunt');assertCompactRuntimeSupportV2(deadeyeScoped,'story');
 // Ironwarden: story bosses have a single chronological Guard Mark state
 // and real interrupt windows. Direct-only taunt hunts now have a bounded
 // Guard Mark timeline; mixed shield/interrupt profiles remain gated.
 for(const spec of ['sentinel','warlord'])for(const variant of ['vow_of_steel','provocation','war_cry']){
  const prefix='v2:skill:ironwarden:rune_challenge';
  const p=compileGameplayCompactSkillsV2('IRONWARDEN',40,{...early,specializationId:'v2:spec:ironwarden:'+spec,activeSkills:[{skillId:prefix,variantId:prefix+':'+variant}]});
  assert.deepEqual(p.unresolved,[]);
  assert.equal(p.resource,'guard');assert.ok(p.direct.some(a=>a.taunt&&a.resourceSpend?.spend===1));
  assertCompactRuntimeSupportV2(p,'story');
  assertCompactRuntimeSupportV2(p,'hunt');
 }
 console.log('PASS Ironwarden Rune Challenge: three variants x two specializations, direct hunt and story lanes');
 // Reuse reviewed direct-cast healing and temporary haste without changing
 // the class coefficients or relaxing the mixed Guard resource hunt gate.
 for(const spec of ['sentinel','warlord'])for(const [skill,...variants] of [['iron_riposte','unbroken','punisher','rallying'],['runic_judgment','execution_seal','defiant_seal','binding_seal']])for(const variant of variants){
  const prefix='v2:skill:ironwarden:'+skill;
  const p=compileGameplayCompactSkillsV2('IRONWARDEN',40,{...early,specializationId:'v2:spec:ironwarden:'+spec,activeSkills:[{skillId:prefix,variantId:prefix+':'+variant}]});
  assert.deepEqual(p.unresolved,[],spec+'/'+skill+'/'+variant);assertCompactRuntimeSupportV2(p,'story');
  assertCompactRuntimeSupportV2(p,'hunt');
  if(variant==='rallying')assert.ok(p.direct.some(a=>a.modifiers?.some(m=>m.tag==='haste'&&m.value===.03&&m.durationMs===5000)));
  if(variant==='defiant_seal')assert.equal(p.direct.find(a=>a.selfHealCoeff)?.selfHealCoeff,.4);
 }
 console.log('PASS Ironwarden Riposte and Judgment: twelve authored variants/specialization combinations');
 let ironWardVariants=0;
 for(const spec of ['sentinel','warlord'])for(const [skill,...variants] of [['oathwall','stone_oath','shared_oath','reflective_oath'],['shieldline','hold_fast','battle_line','bastion_link'],['rune_bash','silencing_rune','breaker_rune','guarding_rune']])for(const variant of variants){
  const prefix='v2:skill:ironwarden:'+skill;
  const p=compileGameplayCompactSkillsV2('IRONWARDEN',40,{...early,specializationId:'v2:spec:ironwarden:'+spec,activeSkills:[{skillId:prefix,variantId:prefix+':'+variant}]});
  assert.deepEqual(p.unresolved,[],spec+'/'+skill+'/'+variant);assertCompactRuntimeSupportV2(p,'story');
  if(variant==='reflective_oath'){assert.ok(p.support?.some(s=>s.effects.some(e=>e.reflectPct===.15)));assertCompactRuntimeSupportV2(p,'hunt');}
  if(variant==='bastion_link'){assert.ok(Math.abs((p.direct.find(s=>s.selfShieldCoeff)?.selfShieldCoeff??0)-.45*(spec==='sentinel'?1.10:1))<1e-8);assertCompactRuntimeSupportV2(p,'hunt');}
  ironWardVariants++;
 }
 assert.equal(ironWardVariants,18);
 console.log('PASS Ironwarden Oathwall, Shieldline and Rune Bash: eighteen authored story combinations');
 const ironMixed=compileGameplayCompactSkillsV2('IRONWARDEN',40,{...early,specializationId:'v2:spec:ironwarden:sentinel',activeSkills:[{skillId:'v2:skill:ironwarden:oathwall',variantId:'v2:skill:ironwarden:oathwall:reflective_oath'},{skillId:'v2:skill:ironwarden:runic_judgment',variantId:'v2:skill:ironwarden:runic_judgment:defiant_seal'}]});
 assert.throws(()=>assertCompactRuntimeSupportV2(ironMixed,'hunt'),/unsupported_shield_timeline/);
 assertCompactRuntimeSupportV2(ironMixed,'story');
 const ironRows=[['iron_skin','steady_guard','last_bastion'],['firm_challenge','shared_resolve','stand_together'],['tempered_edge','rune_sparks','vengeful_rhythm']];
 for(const [spec,capstone] of [['sentinel','oathkeeper'],['warlord','runic_retribution']]){
  for(const row of ironRows){
   const ranks=Object.fromEntries(row.map((n,i)=>['v2:passive:ironwarden:'+n,i===1?2:1]));
   const p=compileGameplayCompactSkillsV2('IRONWARDEN',60,{...early,specializationId:'v2:spec:ironwarden:'+spec,capstoneId:'v2:capstone:ironwarden:'+capstone,talentRanks:ranks,activeSkills:[{skillId:'v2:skill:ironwarden:rune_challenge',variantId:'v2:skill:ironwarden:rune_challenge:vow_of_steel'},{skillId:'v2:skill:ironwarden:iron_riposte',variantId:'v2:skill:ironwarden:iron_riposte:rallying'},{skillId:'v2:skill:ironwarden:rune_bash',variantId:'v2:skill:ironwarden:rune_bash:silencing_rune'}]});
   assert.deepEqual(p.unresolved,[]);assertCompactRuntimeSupportV2(p,'story');
   assert.throws(()=>assertCompactRuntimeSupportV2(p,'hunt'),/unsupported_capstone/);
  }
 }
 console.log('PASS Ironwarden nine talents and both capstones in legal story profiles');
 for(const [spec,capstone] of [['sentinel','oathkeeper'],['warlord','runic_retribution']]){
  const p=compileGameplayCompactSkillsV2('IRONWARDEN',60,{...early,specializationId:'v2:spec:ironwarden:'+spec,capstoneId:'v2:capstone:ironwarden:'+capstone,talentRanks:{'v2:passive:ironwarden:firm_challenge':1,'v2:passive:ironwarden:shared_resolve':2,'v2:passive:ironwarden:stand_together':1,'v2:passive:ironwarden:tempered_edge':1,'v2:passive:ironwarden:rune_sparks':2,'v2:passive:ironwarden:vengeful_rhythm':1},activeSkills:[{skillId:'v2:skill:ironwarden:rune_challenge',variantId:'v2:skill:ironwarden:rune_challenge:vow_of_steel'},{skillId:'v2:skill:ironwarden:iron_riposte',variantId:'v2:skill:ironwarden:iron_riposte:rallying'},{skillId:'v2:skill:ironwarden:runic_judgment',variantId:'v2:skill:ironwarden:runic_judgment:defiant_seal'}]});
  assert.deepEqual(p.unresolved,[]);assertCompactRuntimeSupportV2(p,'hunt');
 }
 console.log('PASS Ironwarden direct-only hunt profiles with both capstones and legal non-HP-dependent talents');
 const ironLastBastion=compileGameplayCompactSkillsV2('IRONWARDEN',60,{...early,specializationId:'v2:spec:ironwarden:sentinel',capstoneId:'v2:capstone:ironwarden:oathkeeper',talentRanks:{'v2:passive:ironwarden:iron_skin':1,'v2:passive:ironwarden:steady_guard':2,'v2:passive:ironwarden:last_bastion':1},activeSkills:[{skillId:'v2:skill:ironwarden:rune_challenge',variantId:'v2:skill:ironwarden:rune_challenge:vow_of_steel'},{skillId:'v2:skill:ironwarden:iron_riposte',variantId:'v2:skill:ironwarden:iron_riposte:rallying'},{skillId:'v2:skill:ironwarden:runic_judgment',variantId:'v2:skill:ironwarden:runic_judgment:defiant_seal'}]});
 assertCompactRuntimeSupportV2(ironLastBastion,'hunt');
 // Enumerate the actual six-skill catalogue: choose three distinct abilities
 // and one of three variants each, under each of the two specializations.
 // Record the still-gated live combinations separately from the review clock.
 const ironCatalogue=[
  ['rune_challenge','vow_of_steel','provocation','war_cry'],
  ['oathwall','stone_oath','shared_oath','reflective_oath'],
  ['rune_bash','silencing_rune','breaker_rune','guarding_rune'],
  ['iron_riposte','unbroken','punisher','rallying'],
  ['shieldline','hold_fast','battle_line','bastion_link'],
  ['runic_judgment','execution_seal','defiant_seal','binding_seal']
 ];
 const reviewInput=(profile:ReturnType<typeof compileGameplayCompactSkillsV2>,seed:string):GuardEncounterInputV2=>({profile,seed,maxHp:2000,maxEnemyHp:6000,playerHit:95,enemyHit:65,playerIntervalMs:2500,enemyIntervalMs:3500,searchMs:3000,hitChance:.95,critChance:.15,critMultiplier:1.5,abilityPower:.1,healingBase:60,healingMultiplier:1,shieldMultiplier:1});
 let mixedCoverage=0,liveHuntReady=0;const mixedBlockers:Record<string,number>={};
 for(const spec of ['sentinel','warlord'])for(let a=0;a<6;a++)for(let b=a+1;b<6;b++)for(let c=b+1;c<6;c++)for(let va=1;va<=3;va++)for(let vb=1;vb<=3;vb++)for(let vc=1;vc<=3;vc++){
  const activeSkills=[[a,va],[b,vb],[c,vc]].map(([slot,variant])=>{const [name]=ironCatalogue[slot],skillId='v2:skill:ironwarden:'+name;return {skillId,variantId:skillId+':'+ironCatalogue[slot][variant]};});
  const profile=compileGameplayCompactSkillsV2('IRONWARDEN',60,{...early,specializationId:'v2:spec:ironwarden:'+spec,activeSkills});
  assert.deepEqual(profile.unresolved,[]);assertCompactRuntimeSupportV2(profile,'story');
  try{assertCompactRuntimeSupportV2(profile,'hunt');liveHuntReady++;}catch(e){if(!(e instanceof Error)||!e.message.startsWith('combat_v2_compact_unsupported_'))throw e;mixedBlockers[e.message]=(mixedBlockers[e.message]??0)+1;}
  const input=reviewInput(profile,'iron-matrix:'+mixedCoverage);
  const result=advanceGuardEncounterV2(input,createGuardEncounterV2(input,900),120000);
  assert.ok(result.state.resource.stacks>=0&&result.state.resource.stacks<=3);
  assert.ok(result.state.playerHp>=0&&result.state.playerHp<=input.maxHp&&result.state.enemyHp>=0&&result.state.enemyHp<=input.maxEnemyHp);
  assert.ok(result.events.every(e=>(e.amount??0)>=0&&(e.after??0)<=3));
  mixedCoverage++;
 }
 assert.equal(mixedCoverage,1080);
 assert.equal(liveHuntReady+Object.values(mixedBlockers).reduce((n,count)=>n+count,0),mixedCoverage);
 console.log('PASS Ironwarden 1080 three-skill review encounters and live capability audit',JSON.stringify({mixedCoverage,liveHuntReady,mixedBlockers}));
 // Prove actual incoming shield absorption funds later offensive casts using
 // a single ledger, including a partial-claim serialization boundary.
 const mixedProfile=compileGameplayCompactSkillsV2('IRONWARDEN',60,{...early,specializationId:'v2:spec:ironwarden:sentinel',capstoneId:'v2:capstone:ironwarden:oathkeeper',activeSkills:[
  {skillId:'v2:skill:ironwarden:rune_challenge',variantId:'v2:skill:ironwarden:rune_challenge:vow_of_steel'},
  {skillId:'v2:skill:ironwarden:oathwall',variantId:'v2:skill:ironwarden:oathwall:reflective_oath'},
  {skillId:'v2:skill:ironwarden:runic_judgment',variantId:'v2:skill:ironwarden:runic_judgment:defiant_seal'}
 ]});
 const mixedInput=reviewInput(mixedProfile,'iron-mixed-guard');
 const mixedStart=createGuardEncounterV2(mixedInput,900),mixedOriginal=JSON.stringify(mixedStart);
 const mixedWhole=advanceGuardEncounterV2(mixedInput,mixedStart,60000);
 assert.equal(JSON.stringify(mixedStart),mixedOriginal,'review cannot mutate the starting receipt');
 assert.ok(mixedWhole.events.some(e=>e.kind==='gain'&&e.id==='ENEMY_SWING'),'actual shield absorption earns a mark');
 assert.ok(mixedWhole.events.some(e=>e.kind==='spend'&&e.id.startsWith('SK2_RUNIC_JUDGMENT')),'Judgment consumes marks from the same ledger');
 assert.ok(mixedWhole.events.some(e=>e.kind==='reflect'),'reflective shield returns real absorbed damage');
 assert.ok(mixedWhole.events.some(e=>e.kind==='heal'&&e.id.startsWith('SK2_RUNIC_JUDGMENT')),'Judgment heals missing HP');
 let cursor=mixedStart,allEvents:typeof mixedWhole.events=[];
 for(const through of [6000,7999,12000,14000,24000,30000,60000]){
  const result=advanceGuardEncounterV2(mixedInput,JSON.parse(JSON.stringify(cursor)),through);
  cursor=result.state;allEvents.push(...result.events);
 }
 assert.deepEqual(cursor,mixedWhole.state,'split clock settlement equals uninterrupted encounter');
 assert.deepEqual(allEvents,mixedWhole.events,'no repeated cast, absorption, spend, heal or reflection on resume');
 console.log('PASS Ironwarden mixed Guard review clock: one ledger and exact partial-claim replay');
 const reviewBase=createCharacter(newGame(1000),'IRONWARDEN','Guard Review');
 reviewBase.account.longTermAccountScopeId='guard-review-owner';
 const reviewState:GameState={...reviewBase,character:{...reviewBase.character!,level:40,xp:characterTotalXpAtLevel(40)},activity:{kind:'combat',targetId:'MOSS_RAT',startedAtMs:1000,lastClaimAtMs:1000,sessionKills:0,soloHuntTreeV2:{accountId:'guard-review-owner',characterId:reviewBase.character!.id,buildRevision:1,effects:{maxHpFlat:500},compactSkills:mixedProfile}}};
 const adapted=guardHuntReviewInputV2(reviewState,'MOSS_RAT',1000);
 assert.equal(adapted.profile,mixedProfile);
 assert.equal(adapted.maxHp,effectiveStats(reviewState,{maxHpFlat:500},mixedProfile).hp);
 assert.ok(adapted.settlement&&adapted.settlement.fatigue>0);
 const originalReview=JSON.stringify(reviewState);
 const adaptedFight=advanceGuardEncounterV2(adapted,createGuardEncounterV2(adapted),120000);
 assert.ok(adaptedFight.state.outcome==='completed'||adaptedFight.state.outcome==='too_injured');
 assert.equal(JSON.stringify(reviewState),originalReview,'review adapter cannot mutate live state');
 // Food, companion and fatigue accounting are tested with a deterministic
 // resource-bearing fight and an independently frozen inventory.
 const fedInput={...mixedInput,maxEnemyHp:2000,playerHit:80,enemyHit:100,settlement:{fatigue:10,healing:5,foodThreshold:.5,food:[{id:'FIRST',quantity:1,heal:200},{id:'SECOND',quantity:30,heal:150}],guard:{id:'TANK_GUARD',firstAtMs:5000,rate:.025}}};
 const fedStart=createGuardEncounterV2(fedInput,900);
 const fedWhole=advanceGuardEncounterV2(fedInput,fedStart,120000);
 assert.equal(fedWhole.state.outcome,'completed');
 assert.ok(fedWhole.events.some(e=>e.kind==='food'&&e.id==='FIRST'));
 assert.equal(fedWhole.events.filter(e=>e.kind==='companion_guard').length,1);
 assert.equal(fedWhole.events.filter(e=>e.kind==='fatigue').length,1);
 assert.equal(fedWhole.events.filter(e=>e.kind==='complete').length,1);
 const fedSplit=advanceGuardEncounterV2(fedInput,fedStart,14000);
 const fedResume=advanceGuardEncounterV2(fedInput,JSON.parse(JSON.stringify(fedSplit.state)),120000);
 assert.deepEqual(fedResume.state,fedWhole.state);
 assert.deepEqual([...fedSplit.events,...fedResume.events],fedWhole.events);
 const afterComplete=advanceGuardEncounterV2(fedInput,JSON.parse(JSON.stringify(fedWhole.state)),120000);
 assert.deepEqual(afterComplete.events,[],'completed encounter cannot award again');
 const lethalFatigue={...fedInput,maxEnemyHp:1,settlement:{...fedInput.settlement,fatigue:5000}};
 const lethalResult=advanceGuardEncounterV2(lethalFatigue,createGuardEncounterV2(lethalFatigue),120000);
 assert.equal(lethalResult.state.outcome,'too_injured');
 assert.ok(!lethalResult.events.some(e=>e.kind==='complete'||e.kind==='food'),'lethal fatigue cannot award or revive');
 console.log('PASS Ironwarden review adapter: real game stats, bounded food, companion guard, fatigue and exactly-once encounter completion');
 const candyClock={startsAtMs:8000,endsAtMs:19000,speedFactor:1.1};
 const wallClock=guardReviewClockV2(1000,candyClock);
 assert.equal(wallClock.workAt(8000),7000);
 assert.equal(wallClock.workAt(19000),19100);
 assert.equal(wallClock.wallAt(19100),19000);
 const wallWhole=advanceGuardWallClockV2(fedInput,fedStart,1000,121000,candyClock);
 const wallFirst=advanceGuardWallClockV2(fedInput,fedStart,1000,15555,candyClock);
 const wallResumed=advanceGuardWallClockV2(fedInput,JSON.parse(JSON.stringify(wallFirst.state)),1000,121000,candyClock);
 assert.deepEqual(wallResumed.state,wallWhole.state);
 assert.deepEqual([...wallFirst.events,...wallResumed.events],wallWhole.events);
 assert.equal(wallResumed.wallMs,wallWhole.wallMs);
 assert.ok(wallWhole.wallMs<1000+fedWhole.state.clockMs,'candy reduces wall duration without changing action work');
 const sessionWhole=previewGuardHuntSessionReviewV2(reviewState,121000);
 assert.ok(sessionWhole.reward.kills>0);
 assert.equal(sessionWhole.reward.kills,sessionWhole.receipt.completed.length);
 assert.ok(sessionWhole.reward.xp>0&&sessionWhole.reward.gold>0);
 const sessionFirst=previewGuardHuntSessionReviewV2(reviewState,15555);
 const sessionResume=previewGuardHuntSessionReviewV2(reviewState,121000,JSON.parse(JSON.stringify(sessionFirst.receipt)));
 assert.deepEqual(sessionResume.receipt,sessionWhole.receipt);
 assert.deepEqual(sessionResume.reward,sessionWhole.reward,'cumulative reward preview is identical across partial review claims');
 assert.deepEqual([...sessionFirst.events,...sessionResume.events],sessionWhole.events);
 assert.equal(JSON.stringify(reviewState),originalReview,'review reward never changes live inventory or progression');
 console.log('PASS Ironwarden multi-encounter review: candy wall clock, shared reward calculator and exact cumulative preview');
 // Review the balance of the new pressure reference using existing regional
 // equipment fixtures. Do not equate passing accounting invariants with
 // approved tuning: report observed kill, XP, food and remaining-HP deltas.
 const balanceRows:Array<{region:string;preparation:string;spec:string;legacyKills:number;reviewKills:number;legacyXp:number;reviewXp:number;legacyFood:number;reviewFood:number;legacyHp:number;reviewHp:number;stopped:string}>=[];
 for(const def of REGIONAL_COMBAT_FIXTURES)for(const prep of ['underprepared','prepared','optimized'] as const)for(const spec of ['sentinel','warlord']){
  const base=regionalCombatFixture(def,prep,'IRONWARDEN'),owner='guard-balance-owner';
  base.account.longTermAccountScopeId=owner;
  const profile=compileGameplayCompactSkillsV2('IRONWARDEN',60,{...early,specializationId:'v2:spec:ironwarden:'+spec,capstoneId:'v2:capstone:ironwarden:'+(spec==='sentinel'?'oathkeeper':'runic_retribution'),activeSkills:[
   {skillId:'v2:skill:ironwarden:rune_challenge',variantId:'v2:skill:ironwarden:rune_challenge:vow_of_steel'},
   {skillId:'v2:skill:ironwarden:oathwall',variantId:'v2:skill:ironwarden:oathwall:reflective_oath'},
   {skillId:'v2:skill:ironwarden:runic_judgment',variantId:'v2:skill:ironwarden:runic_judgment:defiant_seal'}
  ]});
  const baseActivity={kind:'combat' as const,targetId:def.monsterId,startedAtMs:1000,lastClaimAtMs:1000,sessionKills:0};
  const source:GameState={...base,inventory:{...base.inventory,stacks:[...base.inventory.stacks.filter(x=>x.itemId!==def.foodId),{itemId:def.foodId,quantity:100}]},activity:baseActivity};
  const candidate:GameState={...source,activity:{...baseActivity,soloHuntTreeV2:{accountId:owner,characterId:base.character!.id,buildRevision:1,effects:{},compactSkills:profile}}};
  const legacy=previewActivityReward(source,301000),review=previewGuardHuntSessionReviewV2(candidate,301000),r=review.reward;
  assert.ok([r.kills,r.xp,r.gold,r.endHp??0,r.foodConsumed??0].every(x=>Number.isFinite(x)&&x>=0));
  assert.equal(r.kills,review.receipt.completed.length);
  assert.ok((r.foodConsumed??0)<=100);
  assert.ok(r.kills>0||r.xp===0&&r.gold===0&&r.items.length===0);
  balanceRows.push({region:def.regionName,preparation:prep,spec,legacyKills:legacy.kills,reviewKills:r.kills,legacyXp:legacy.xp,reviewXp:r.xp,legacyFood:legacy.foodConsumed??0,reviewFood:r.foodConsumed??0,legacyHp:Math.round(legacy.endHp??0),reviewHp:Math.round(r.endHp??0),stopped:r.stoppedReason??''});
 }
 assert.equal(balanceRows.length,48);
 console.log('PASS Ironwarden 48 regional balance review comparisons (not tuning approval)',JSON.stringify(balanceRows));
 // These longer fixtures start at 30% HP, where food and Oathwall matter,
 // instead of relying on the five-minute full-HP comparison alone.
 const sustainRows:Array<{region:string;foodStock:number;kills:number;foodUsed:number;endHp:number;stopped:string}>=[];
 for(const def of REGIONAL_COMBAT_FIXTURES.filter(d=>['Greenfields','Old Mines','Mirage Basin','Wyrmspine'].includes(d.regionName)))for(const stock of [0,5,100]){
  const base=regionalCombatFixture(def,'underprepared','IRONWARDEN'),owner='guard-sustain-owner';
  base.account.longTermAccountScopeId=owner;
  const activity={kind:'combat' as const,targetId:def.monsterId,startedAtMs:1000,lastClaimAtMs:1000,sessionKills:0,soloHuntTreeV2:{accountId:owner,characterId:base.character!.id,buildRevision:1,effects:{},compactSkills:mixedProfile}};
  const source:GameState={...base,settings:{...base.settings,autoEatThresholdPct:50},character:{...base.character!,currentHp:Math.max(2,Math.floor(effectiveStats(base,{},mixedProfile).hp*.3)),foodQueueIds:[]},inventory:{...base.inventory,stacks:[...base.inventory.stacks.filter(x=>x.itemId!==def.foodId),...(stock?[{itemId:def.foodId,quantity:stock}]:[])]},activity};
  const full=previewGuardHuntSessionReviewV2(source,3601000);
  const first=previewGuardHuntSessionReviewV2(source,621001);
  const resumed=previewGuardHuntSessionReviewV2(source,3601000,JSON.parse(JSON.stringify(first.receipt)));
  assert.deepEqual(resumed.receipt,full.receipt);
  assert.deepEqual(resumed.reward,full.reward);
  assert.ok((full.reward.foodConsumed??0)<=stock);
  assert.equal(full.reward.kills,full.receipt.completed.length);
  const oathId=mixedProfile.support!.find(s=>s.name==='Oathwall')!.id;
  const oathCasts=full.events.filter(e=>e.kind==='cast'&&e.id===oathId);
  const oathCooldown=mixedProfile.support!.find(s=>s.id===oathId)!.cooldownMs;
  for(let i=1;i<oathCasts.length;i++)assert.ok(oathCasts[i].atMs-oathCasts[i-1].atMs>=oathCooldown-1e-6,'Oathwall cooldown persists across consecutive encounters');
  sustainRows.push({region:def.regionName,foodStock:stock,kills:full.reward.kills,foodUsed:full.reward.foodConsumed??0,endHp:Math.round(full.reward.endHp??0),stopped:full.reward.stoppedReason??''});
 }
 assert.equal(sustainRows.length,12);
 assert.ok(sustainRows.some(row=>row.foodUsed>0),'sustain review must actually exercise food');
 assert.ok(sustainRows.filter(row=>row.foodStock===0).every(row=>row.foodUsed===0));
 console.log('PASS Ironwarden 12 one-hour injured sustain reviews and cross-encounter cooldown continuity',JSON.stringify(sustainRows));
 // Apply the shared production reward pipeline to a detached fixture, never
 // a live account. The result must stop the review activity; no second
 // settlement of that completed window or legacy resume is possible.
 const committedReview=settleGuardHuntReviewV2(reviewState,121000);
 assert.equal(committedReview.state.activity,null);
 assert.equal(committedReview.state.character!.xp-reviewState.character!.xp,committedReview.reward.xp);
 assert.equal(committedReview.reward.kills,sessionWhole.reward.kills);
 assert.equal(committedReview.reward.xp,sessionWhole.reward.xp);
 assert.equal(committedReview.reward.gold,sessionWhole.reward.gold);
 assert.equal(committedReview.state.character!.gold-reviewState.character!.gold,committedReview.reward.gold);
 assert.equal((committedReview.state.account.monsterMasteryPoints?.MOSS_RAT??0)-(reviewState.account.monsterMasteryPoints?.MOSS_RAT??0),committedReview.reward.kills);
 assert.throws(()=>settleGuardHuntReviewV2(committedReview.state,121000),/guard_review_session_scope/);
 assert.equal(JSON.stringify(reviewState),originalReview,'detached settlement leaves the source untouched');
 console.log('PASS Ironwarden shared reward application on detached fixture: inventory, XP, gold, mastery and terminal review scope');
 // An actual committed delta starts from the new GameState, not the original
 // fixture and its historical kill list. The bounded cursor travels alongside
 // that state. It is not a public gameplay input.
 const checkpointFirst=settleGuardHuntCheckpointReviewV2(reviewState,7555);
 assert.ok(checkpointFirst.checkpoint&&checkpointFirst.state.activity);
 assert.equal(checkpointFirst.state.activity.lastClaimAtMs,7555);
 const checkpointSaved=JSON.parse(JSON.stringify(checkpointFirst.checkpoint));
 assert.ok(!('completed' in checkpointSaved)&&!('foodSpent' in checkpointSaved));
 assert.ok(JSON.stringify(checkpointSaved).length<16384);
 const checkpointSecond=settleGuardHuntCheckpointReviewV2(JSON.parse(JSON.stringify(checkpointFirst.state)),21555,checkpointSaved);
 assert.ok(checkpointSecond.checkpoint&&checkpointSecond.state.activity);
 assert.equal(checkpointSecond.state.activity.sessionKills,(checkpointFirst.state.activity.sessionKills??0)+checkpointSecond.reward.kills);
 assert.equal(checkpointSecond.state.character!.xp,checkpointFirst.state.character!.xp+checkpointSecond.reward.xp);
 assert.equal(checkpointSecond.state.character!.gold,checkpointFirst.state.character!.gold+checkpointSecond.reward.gold);
 assert.throws(()=>settleGuardHuntCheckpointReviewV2(checkpointSecond.state,31555,checkpointSaved),/guard_checkpoint_receipt/);
 assert.throws(()=>settleGuardHuntCheckpointReviewV2(checkpointSecond.state,31555),/guard_checkpoint_required/);
 assert.throws(()=>settleGuardHuntCheckpointReviewV2(checkpointFirst.state,21555,{...checkpointSaved,scope:'wrong-account'}),/guard_checkpoint_receipt/);
 const checkpointThird=settleGuardHuntCheckpointReviewV2(JSON.parse(JSON.stringify(checkpointSecond.state)),121000,JSON.parse(JSON.stringify(checkpointSecond.checkpoint)));
 const rewardCount=checkpointFirst.reward.kills+checkpointSecond.reward.kills+checkpointThird.reward.kills;
 assert.equal(checkpointThird.state.activity?.sessionKills,rewardCount);
 assert.equal((checkpointThird.state.account.monsterMasteryPoints?.MOSS_RAT??0)-(reviewState.account.monsterMasteryPoints?.MOSS_RAT??0),rewardCount);
 assert.equal(checkpointThird.state.character!.xp-reviewState.character!.xp,checkpointFirst.reward.xp+checkpointSecond.reward.xp+checkpointThird.reward.xp);
 assert.equal(JSON.stringify(reviewState),originalReview);
 console.log('PASS Ironwarden bounded checkpoint: three committed deltas, no cumulative rewards, stale and cross-scope cursor rejection');
 const foregroundState:GameState={...reviewState,activity:{...reviewState.activity!,guardCheckpointReviewV2:{engine:'guard-checkpoint-review-v1'}}};
 const foregroundOriginal=JSON.stringify(foregroundState);
 const foregroundEarly=activeCombatHitProjection(foregroundState,1000)!;
 assert.equal(foregroundEarly.searching,true);
 assert.equal(foregroundEarly.lastHit,undefined);
 let foreground=foregroundEarly;
 for(const at of [2000,7555,9555,15555,21555,61555,121000])foreground=activeCombatHitProjection(foregroundState,at,foreground.cursor)!;
 const foregroundWhole=activeCombatHitProjection(foregroundState,121000)!;
 assert.equal(foreground.playerHp,foregroundWhole.playerHp);
 assert.equal(foreground.enemyHp,foregroundWhole.enemyHp);
 assert.equal(foreground.searching,foregroundWhole.searching);
 assert.equal(foreground.playerHp,sessionWhole.receipt.hp);
 assert.equal(foreground.enemyHp,sessionWhole.receipt.enemyHp);
 assert.deepEqual(foreground.cursor.guardReviewReceipt,foregroundWhole.cursor.guardReviewReceipt);
 assert.equal(JSON.stringify(foregroundState),foregroundOriginal,'foreground replay never mutates inventory, XP or gold');
 const resumedForeground:GameState={...checkpointFirst.state,activity:{...checkpointFirst.state.activity!,guardCheckpointReviewV2:{engine:'guard-checkpoint-review-v1',checkpoint:checkpointFirst.checkpoint}}};
 const afterReload=activeCombatHitProjection(resumedForeground,21555,foreground.cursor)!;
 assert.equal(afterReload.playerHp,checkpointSecond.state.character!.currentHp);
 assert.equal(afterReload.enemyHp,checkpointSecond.state.activity!.combatEnemyHp);
 assert.equal(afterReload.cursor.source,resumedForeground);
 console.log('PASS Ironwarden foreground review projection: actual events, incremental replay and checkpoint reload without reward mutation');
 // The actual claim wrapper owns meal expiry, including fractional seconds.
 // A meal affects combat XP only, not attack timing. Compare one claim across
 // the boundary with an explicit split at that same boundary.
 const mealState:GameState={...foregroundState,character:{...foregroundState.character!,activeMealBuff:{itemId:'SUNSCAR_SPICED_PLATTER',remainingSeconds:21.5555}}};
 const mealBefore=JSON.stringify(mealState),mealCut=22555.5;
 const mealWhole=claimActivity(mealState,121000);
 const mealPart=claimActivity(mealState,mealCut);
 assert.equal(mealPart.state.character!.activeMealBuff,undefined);
 assert.equal(mealPart.state.activity?.lastClaimAtMs,mealCut);
 assert.equal(mealPart.state.activity?.guardCheckpointReviewV2?.checkpoint?.wallMs,mealCut);
 const mealRest=claimActivity(JSON.parse(JSON.stringify(mealPart.state)),121000);
 assert.equal(mealWhole.state.character!.xp,mealRest.state.character!.xp);
 assert.equal(mealWhole.state.character!.gold,mealRest.state.character!.gold);
 assert.deepEqual(mealWhole.state.activity,mealRest.state.activity);
 assert.equal(mealWhole.reward.kills,mealPart.reward.kills+mealRest.reward.kills);
 assert.equal(mealWhole.state.character!.activeMealBuff,undefined);
 assert.equal(previewActivityReward(mealState,121000).xp,mealWhole.reward.xp);
 assert.equal(JSON.stringify(mealState),mealBefore);
 // Use a real authored 50-kill goal across multiple committed claims.
 // The final claim must stop at exactly 50 kills.
 const goalState:GameState={...foregroundState,activity:{...foregroundState.activity!,huntGoal:{kind:'session_kills',value:50,label:'50 kills'}}};
 const goalFirst=claimActivity(goalState,121000);
 assert.ok(goalFirst.state.activity&&goalFirst.state.activity.sessionKills!<50);
 const goalResult=claimActivity(goalFirst.state,3601000);
 assert.equal(goalResult.state.activity,null);
 assert.equal(goalFirst.reward.kills+goalResult.reward.kills,50);
 assert.equal(goalResult.reward.goalReached,true);
 assert.match(goalResult.reward.stoppedReason??'',/Hunt goal reached/);
 assert.equal((goalResult.state.account.monsterMasteryPoints?.MOSS_RAT??0)-(goalState.account.monsterMasteryPoints?.MOSS_RAT??0),50);
 console.log('PASS Ironwarden hunt goal and fractional meal expiry through shared claim wrapper');
 const idleId='guard-review-stop';
 const idleRule={id:idleId,characterId:foregroundState.character!.id,name:'Guard review stop',conditions:[{id:'three-kills',kind:'session_kills' as const,value:3,enabled:true}],stopIfOutOfFood:false,stopIfRewardsWouldOverflow:false,finishCurrentCycle:true};
 const idleSource:GameState={...foregroundState,character:{...foregroundState.character!,activeIdleRuleIdV40:idleId,idleRulesV40:[idleRule]}};
 const idleStop=claimActivity(idleSource,121000);
 assert.equal(idleStop.reward.kills,3);
 assert.equal(idleStop.reward.goalReached,true);
 assert.equal(idleStop.state.activity,null);
 assert.match(idleStop.reward.stoppedReason??'',/Configured stop target/);
 const foodRule={...idleRule,conditions:[],stopIfOutOfFood:true};
 const noFood:GameState={...idleSource,inventory:{...idleSource.inventory,stacks:[]},character:{...idleSource.character!,idleRulesV40:[foodRule]}};
 const safetyStop=claimActivity(noFood,121000);
 assert.equal(safetyStop.reward.kills,0);
 assert.equal(safetyStop.state.activity,null);
 assert.match(safetyStop.reward.stoppedReason??'',/Food reserve/);
 const queueSource:GameState={...foregroundState,character:{...foregroundState.character!,activityQueue:[{kind:'gathering',targetId:'MEADOW_PERCH_POOL',goal:{kind:'duration_seconds',value:60}}]},activity:{...foregroundState.activity!,queueManaged:true,queueGoal:{kind:'session_kills',value:3}}};
 const queueHandoff=claimActivity(queueSource,301000);
 assert.ok(queueHandoff.reward.activityResults?.length);
 assert.equal(queueHandoff.reward.activityResults![0].activity.kind,'combat');
 assert.equal(queueHandoff.reward.activityResults![0].reward.kills,3);
 assert.equal(queueHandoff.reward.activityResults![1]?.activity.kind,'fishing');
 assert.equal(queueHandoff.state.activity?.kind,'fishing');
 assert.equal(queueHandoff.state.activity?.guardCheckpointReviewV2,undefined);
 assert.equal(queueHandoff.state.character?.activityQueue?.length,0);
 assert.equal((queueHandoff.state.account.monsterMasteryPoints?.MOSS_RAT??0)-(queueSource.account.monsterMasteryPoints?.MOSS_RAT??0),3);
 const emptyQueue={...queueSource,character:{...queueSource.character!,activityQueue:[]}};
 const endedQueue=claimActivity(emptyQueue,121000);
 assert.equal(endedQueue.reward.kills,3);
 assert.equal(endedQueue.state.activity,null,'no stale guard checkpoint survives an empty queue goal');
 console.log('PASS Ironwarden custom idle-rule and safety boundaries, queued gathering handoff and empty-queue termination');
 const guardedRate=activeCombatRuntimeProjection(foregroundState)!;
 const guardedSustain=combatSustainProjection(foregroundState,'MOSS_RAT',1,{nowMs:1000})!;
 assert.ok(Number.isFinite(guardedRate.killsPerHour)&&guardedRate.killsPerHour>0);
 assert.equal(guardedRate.killCycleSeconds,guardedSustain.killCycleSeconds);
 const idleView=activeCombatHitProjection(idleSource,121000)!;
 assert.match(idleView.stoppedReason??'',/Configured stop target/);
 assert.equal(idleView.cursor.guardReviewReceipt!.completed.length,3);
 const idleViewLater=activeCombatHitProjection(idleSource,241000,idleView.cursor)!;
 assert.deepEqual(idleViewLater.cursor.guardReviewReceipt,idleView.cursor.guardReviewReceipt);
 assert.equal(idleViewLater.lastHit,undefined);
 assert.equal(idleViewLater.playerHp,idleView.playerHp);
 assert.equal(activeCombatHitProjection(noFood,121000)!.cursor.guardReviewReceipt!.completed.length,0);
 assert.equal(JSON.stringify(foregroundState),foregroundOriginal);
 console.log('PASS Ironwarden foreground goal freeze and unified bounded rate/sustain projection');
 console.log('PASS saved skills validated by class, character level, slots, variants and capstone gates');
}
/** Exercise the real authenticated command handler and its existing
 * revision-fenced commit RPC with a fully detached fake database. The review
 * account is an injected service fixture, never a deployed Edge option. */
async function guardCheckpointHttpReview(){
 const accountId='guard-http-review-owner',characterId='11111111-1111-4111-8111-111111111111';
 let state=createCharacter(newGame(0),'IRONWARDEN','Guard HTTP Review');
 state={...state,account:{...state.account,longTermAccountScopeId:accountId},character:{...awardClassSkillXp(state.character!,5913540).character,id:characterId,level:40,xp:characterTotalXpAtLevel(40),activityQueue:[]},activity:null};
 state.character!.currentHp=effectiveStats(state).hp;
 const skills={specializationId:'v2:spec:ironwarden:sentinel',capstoneId:null,talentRanks:{},signaturePassiveIds:[],activeSkills:[
  {skillId:'v2:skill:ironwarden:rune_challenge',variantId:'v2:skill:ironwarden:rune_challenge:vow_of_steel'},
  {skillId:'v2:skill:ironwarden:oathwall',variantId:'v2:skill:ironwarden:oathwall:reflective_oath'},
  {skillId:'v2:skill:ironwarden:runic_judgment',variantId:'v2:skill:ironwarden:runic_judgment:defiant_seal'}
 ]};
 let version=7,clock=1000,commits=0,treeReads=0,lostResponse=false;
 const receipts=new Map<string,{requestHash:string;response:unknown}>();
 const services:GameplayServices={
  authenticate:async token=>token==='guard-token'?accountId:null,
  randomId:()=>characterId,randomRoll:()=>.25,soloStatTreeAuthorityFromMs:1,compactSkillTreeAuthorityFromMs:1,
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(name==='record_online_command_outcome_server_v1'||name==='guild_quest_record_contributions_v1'||name==='record_player_activity_server_v1')return null as T;
   assert.equal(args.p_account_id,accountId);
   if(name==='load_online_game_server_v1')return {state:JSON.parse(JSON.stringify(state)),version,serverNow:clock,characterId,walletGold:state.character!.gold,guildMember:false,communityProgress:{}} as T;
   if(name==='read_online_game_receipt_server_v1')return (receipts.get(String(args.p_request_id))??null) as T;
   if(name==='read_gameplay_tree_server_v2'){
    treeReads++;assert.equal(args.p_expected_version,version);assert.equal(args.p_character_id,characterId);
    return {accountId,characterId,gameRevision:version,buildRevision:1,classId:'IRONWARDEN',characterLevel:state.character!.level,policyVersion:CONSTELLATION_POLICY_VERSION_V2,slotEmpty:false,nodes:[],skills} as T;
   }
   if(name==='commit_online_game_guild_pve_v1'){
    assert.equal(args.p_expected_version,version);
    const response=JSON.parse(JSON.stringify(args.p_response)) as {state:GameState;version:number;reward?:{kills:number}};
    // The full save and checkpoint are one commit argument. No other write
    // can advance resources, HP, inventory or the encounter independently.
    state=response.state;version=response.version;commits++;
    receipts.set(String(args.p_request_id),{requestHash:String(args.p_request_hash),response});
    if(lostResponse){lostResponse=false;throw Error('fixture_lost_response_after_commit');}
    return response as T;
   }
   throw Error('unexpected_rpc:'+name);
  },
 };
 const handler=gameplayHandler(services),url='https://example.invalid/gameplay',headers={Authorization:'Bearer guard-token'};
 const post=(command:unknown,requestId:string,expectedVersion=version)=>handler(new Request(url,{method:'POST',headers,body:JSON.stringify({command,requestId,expectedVersion})}));
 const start={type:'start',args:{kind:'combat',id:'MOSS_RAT'}};
 // A mixed Guard profile is no longer a refusal on the default handler. The
 // ordinary planner starts the subset it can execute and the reviewed engine
 // is still never entered, so the player keeps the encounter while the Guard
 // timeline waits for the engine that implements it.
 const degraded=await post(start,'guard-gate-off-01');
 assert.equal(degraded.status,200,await degraded.clone().text());
 assert.equal(commits,1,'a legal mixed profile starts rather than being refused');
 assert.equal(state.activity?.guardCheckpointReviewV2,undefined,'the reviewed engine is not entered without its account');
 assert.equal(state.activity?.soloHuntTreeV2?.compactSkills?.guardTauntTimeline,undefined,'the ordinary planner never receives the Guard timeline');
 assert.ok((state.activity?.soloHuntTreeV2?.omittedEffects??[]).includes('guard_timeline'),'the frozen snapshot records what was set aside');
 state=JSON.parse(JSON.stringify({...state,activity:null})) as GameState;
 services.guardCheckpointReviewAccountId='different-account';
 const otherAccount=await post(start,'guard-gate-wrong-01');
 assert.equal(otherAccount.status,200,await otherAccount.clone().text());
 assert.equal(commits,2);
 assert.equal(state.activity?.guardCheckpointReviewV2,undefined,'another account cannot reach the reviewed engine');
 // The reviewed-engine phase below is a fresh fixture: those two degraded
 // starts are a separate contract and their commits are not part of the
 // replay, idempotency and stale-version counts that follow.
 state=JSON.parse(JSON.stringify({...state,activity:null})) as GameState;
 commits=0;
 services.guardCheckpointReviewAccountId=accountId;
 assert.equal((await post({...start,args:{...start.args,guardCheckpointReviewV2:{engine:'guard-checkpoint-review-v1'}}},'guard-injection-01')).status,400);
 assert.equal(commits,0);
 const started=await post(start,'guard-start-01');assert.equal(started.status,200,await started.clone().text());
 assert.equal(state.activity?.guardCheckpointReviewV2?.engine,'guard-checkpoint-review-v1');
 assert.equal(state.activity?.guardCheckpointReviewV2?.checkpoint,undefined);
 clock=7555;
 const first=await post({type:'claim'},'guard-claim-01');assert.equal(first.status,200,await first.clone().text());
 const firstPayload=await first.json() as {state:GameState};
 const cursor=firstPayload.state.activity?.guardCheckpointReviewV2?.checkpoint;
 assert.ok(cursor&&cursor.wallMs===clock);
 assert.deepEqual(cursor,(state as GameState).activity?.guardCheckpointReviewV2?.checkpoint);
 assert.equal(commits,2);
 const loaded=await handler(new Request(url,{headers}));assert.equal(loaded.status,200);
 assert.deepEqual((await loaded.json()).state.activity.guardCheckpointReviewV2.checkpoint,cursor);
 // Pause new starts, leave existing frozen combat claimable, and exercise a
 // lost response *after* the one atomic save + receipt commit.
 services.guardCheckpointReviewAccountId=undefined;
 services.compactSkillTreeAuthorityFromMs=undefined;
 const beforeVersion=version,beforeGold=state.character!.gold,readsBeforeClaim=treeReads;
 clock=121000;lostResponse=true;
 const failed=await post({type:'claim'},'guard-claim-02',beforeVersion);assert.equal(failed.status,503);
 assert.equal(commits,3);
 const replay=await post({type:'claim'},'guard-claim-02',beforeVersion);assert.equal(replay.status,200);
 const payload=await replay.json();
 assert.ok(payload.reward.kills>0);
 assert.equal(payload.state.character.gold,beforeGold+payload.reward.gold);
 assert.deepEqual(payload.state.activity.guardCheckpointReviewV2.checkpoint,(state as GameState).activity?.guardCheckpointReviewV2?.checkpoint);
 assert.equal(commits,3,'receipt replay cannot apply the reward twice');
 assert.equal(treeReads,readsBeforeClaim,'frozen claim does not reread current selections');
 assert.equal((await post({type:'claim'},'guard-stale-01',beforeVersion)).status,409);
 assert.equal(commits,3);
 clock+=1000;
 const stop=await post({type:'stop'},'guard-stop-01');assert.equal(stop.status,200,await stop.clone().text());
 assert.equal(state.activity,null);
 assert.equal(commits,4);
 console.log('PASS mixed Ironwarden authenticated transaction fixture: default off, account scope, atomic checkpoint, reload, paused claim, lost-response receipt replay, stale revision and stop');
}

async function levelledSkillReadback(){
 const accountId='levelled-owner';
 const base=createCharacter(newGame(0),'WAYFINDER','Levelled Skills');
 const state={...base,account:{...base.account,longTermAccountScopeId:accountId},character:{...base.character!,level:10,xp:characterTotalXpAtLevel(10)}};
 const c=state.character;
 const saved={specializationId:null,capstoneId:null,activeSkills:[
  {skillId:'v2:skill:wayfinder:perfect_quarry',variantId:'v2:skill:wayfinder:perfect_quarry:sniper'},
  {skillId:'v2:skill:wayfinder:windshot',variantId:'v2:skill:wayfinder:windshot:gale'}
 ],talentRanks:{},signaturePassiveIds:[]};
 const rpc=async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
  assert.equal(name,'read_gameplay_tree_server_v2');
  assert.equal(args.p_character_id,c.id);
  return {accountId,characterId:c.id,gameRevision:7,buildRevision:1,classId:c.classId,characterLevel:10,policyVersion:CONSTELLATION_POLICY_VERSION_V2,slotEmpty:false,nodes:[],skills:saved} as T;
 };
 const projection=await readGameplayTreeV2(rpc,accountId,state,7,true);
 assert.equal(projection?.skills?.activeSkills.length,3);
 assert.deepEqual(projection?.skills?.activeSkills.slice(0,2),saved.activeSkills);
 assert.equal(projection?.skills?.specializationId,'v2:spec:wayfinder:deadeye');
 assert.equal(projection?.skills?.activeSkills[2]?.skillId,'v2:skill:wayfinder:hunter_mark');
 assert.equal(saved.activeSkills.length,2);
 const profile=compileGameplayCompactSkillsV2(c.classId,c.level,projection!.skills);
 assert.equal(profile.selectedIds.length,3,'all three selected skills reach canonical compiler');
 assert.equal(new Set(profile.selectedIds).size,3);
 assert.deepEqual(profile.unresolved,[],'level-ten default Hunter Mark no longer blocks the three-skill build');
 assertCompactRuntimeSupportV2(profile,'hunt');
 assertCompactRuntimeSupportV2(profile,'story');
 // Legacy XP-derived levels above the v2 cap must not strand existing heroes.
 const capped=compileGameplayCompactSkillsV2(c.classId,60,projection!.skills);
 for(const legacyLevel of [60,61,64,100]){
  const legacyState={...state,character:{...c,level:legacyLevel,xp:characterTotalXpAtLevel(legacyLevel)}};
  const legacyRpc=async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   assert.equal(name,'read_gameplay_tree_server_v2');
   assert.equal(args.p_character_id,c.id);
   return {accountId,characterId:c.id,gameRevision:7,buildRevision:1,classId:c.classId,characterLevel:legacyLevel,policyVersion:CONSTELLATION_POLICY_VERSION_V2,slotEmpty:false,nodes:[],skills:projection!.skills} as T;
  };
  const confirmed=await readGameplayTreeV2(legacyRpc,accountId,legacyState,7,true);
  assert.deepEqual(confirmed?.skills,projection!.skills);
  assert.deepEqual(compileGameplayCompactSkillsV2(c.classId,legacyLevel,confirmed!.skills),capped);
  assert.equal(legacyState.character.level,legacyLevel);
  assert.equal(legacyState.character.xp,characterTotalXpAtLevel(legacyLevel));
  await assert.rejects(()=>readGameplayTreeV2(legacyRpc,accountId,{...legacyState,character:{...legacyState.character,xp:0}},7,true),/skill_character_level_mismatch/);
 }
 for(const invalidLevel of [0,61.5,101,NaN,Infinity]){
  assert.throws(()=>compileGameplaySkillSelectionV2(c.classId,invalidLevel,projection!.skills),/skill_selection/);
  assert.throws(()=>compileGameplayCompactSkillsV2(c.classId,invalidLevel,projection!.skills),/skill_selection/);
 }
 // Reproduce the reported Dreadguard selection without using player identifiers.
 const dreadguardBuild={
  specializationId:'v2:spec:dreadguard:bloodbound',capstoneId:'v2:capstone:dreadguard:blood_oath',
  activeSkills:[
   {skillId:'v2:skill:dreadguard:dread_challenge',variantId:'v2:skill:dreadguard:dread_challenge:blood_call'},
   {skillId:'v2:skill:dreadguard:grim_resolve',variantId:'v2:skill:dreadguard:grim_resolve:sanguine'},
   {skillId:'v2:skill:dreadguard:binding_chain',variantId:'v2:skill:dreadguard:binding_chain:iron_chain'}
  ],
  talentRanks:{'v2:passive:dreadguard:blood_iron':3,'v2:passive:dreadguard:dark_presence':3,'v2:passive:dreadguard:pain_dividend':2},
  signaturePassiveIds:['v2:passive:dreadguard:blood_iron','v2:passive:dreadguard:dark_presence']
 };
 assert.deepEqual(compileGameplaySkillSelectionV2('DREADGUARD',61,dreadguardBuild),dreadguardBuild);
 const dreadguardProfile=compileGameplayCompactSkillsV2('DREADGUARD',61,dreadguardBuild);
 assert.deepEqual(dreadguardProfile,compileGameplayCompactSkillsV2('DREADGUARD',60,dreadguardBuild));
 assert.equal(dreadguardProfile.capstoneId,dreadguardBuild.capstoneId);
 // Hunt still rejects the full mixed resource timeline. The story lane has
 // one Dread ledger, and Grim Resolve's one-stack spend can never activate
 // Blood Oath. Any future support spender of three or more remains gated.
 assert.throws(()=>assertCompactRuntimeSupportV2(dreadguardProfile,'hunt'),/combat_v2_compact_unsupported_/);
 assert.ok(dreadguardProfile.support?.some(s=>s.resourceSpend?.spend===1));
 assert.throws(()=>assertCompactRuntimeSupportV2({...dreadguardProfile,support:dreadguardProfile.support?.map(s=>({...s,resourceSpend:{spend:'all' as const,bonusPerStack:.055}}))},'story'),/unsupported_capstone|unsupported_effects/);
 // The executable subset starts and reports its remaining omissions.
 for(const lane of ['hunt','story'] as const){
  const projected=projectCompactRuntimeSupportV2(dreadguardProfile,lane);
  assertCompactRuntimeSupportV2(projected.profile,lane);
  if(lane==='hunt'){
   assert.ok(projected.omitted.includes('capstone:v2:capstone:dreadguard:blood_oath'));
   assert.ok(projected.omitted.includes('passive:v2:passive:dreadguard:dark_presence'));
   assert.equal(projected.profile.capstoneId,undefined);
  }else{
   assert.equal(projected.profile.capstoneId,dreadguardBuild.capstoneId,'mixed one-stack support spender does not prevent actual Blood Oath');
   assert.equal(projected.profile.passiveRanks?.['v2:passive:dreadguard:pain_dividend'],2);
   assert.equal(projected.profile.passiveRanks?.['v2:passive:dreadguard:dark_presence'],3,'threat-only coefficient is already authored; no competing story ally');
  }
  assert.ok(projected.profile.direct.length>0,lane+' must still have a rotation to run');
  // Reduction is a projection, never a rewrite of the saved build.
  assert.equal(dreadguardProfile.capstoneId,dreadguardBuild.capstoneId);
  assert.deepEqual(dreadguardProfile.passiveRanks,compileGameplayCompactSkillsV2('DREADGUARD',61,dreadguardBuild).passiveRanks);
 }
 // Direct-only Dreadguard receives the reviewed chronological story lane.
 const dreadDirect={...dreadguardBuild,activeSkills:[dreadguardBuild.activeSkills[0],{skillId:'v2:skill:dreadguard:harbinger_strike',variantId:'v2:skill:dreadguard:harbinger_strike:execution_chain'}],talentRanks:{'v2:passive:dreadguard:blood_iron':1,'v2:passive:dreadguard:pain_dividend':2,'v2:passive:dreadguard:scar_pact':1},signaturePassiveIds:[]};
 const dreadStory=compileGameplayCompactSkillsV2('DREADGUARD',60,dreadDirect);
 assert.equal(dreadStory.dreadStoryTimeline,true);
 assert.ok(dreadStory.direct.some(s=>s.taunt));
 assertCompactRuntimeSupportV2(dreadStory,'story');
 const dreadHunt=projectCompactRuntimeSupportV2(dreadStory,'hunt');
 assert.ok(dreadHunt.omitted.includes('capstone:v2:capstone:dreadguard:blood_oath'));
 assert.ok(dreadHunt.omitted.some(x=>x.startsWith('control:')));
 assert.ok(dreadHunt.omitted.some(x=>x.startsWith('resource_spend:')));
 assertCompactRuntimeSupportV2(dreadHunt.profile,'hunt');
 const secondWindBuild=compileGameplayCompactSkillsV2('WAYFINDER',60,{specializationId:'v2:spec:wayfinder:deadeye',capstoneId:null,activeSkills:[{skillId:'v2:skill:wayfinder:hunter_mark',variantId:'v2:skill:wayfinder:hunter_mark:weak_point'}],talentRanks:{'v2:passive:wayfinder:lightfoot':1,'v2:passive:wayfinder:trail_sense':2,'v2:passive:wayfinder:second_wind':3},signaturePassiveIds:[]});
 assertCompactRuntimeSupportV2(secondWindBuild,'story');
 assert.ok(projectCompactRuntimeSupportV2(secondWindBuild,'hunt').omitted.includes('passive:v2:passive:wayfinder:second_wind'));
 const calmBuild=compileGameplayCompactSkillsV2('HEXWEAVER',60,{specializationId:'v2:spec:hexweaver:cursebinder',capstoneId:null,activeSkills:[{skillId:'v2:skill:hexweaver:black_thread',variantId:'v2:skill:hexweaver:black_thread:wither'}],talentRanks:{'v2:passive:hexweaver:shadow_ward':1,'v2:passive:hexweaver:arcane_footing':2,'v2:passive:hexweaver:calm_mind':3},signaturePassiveIds:[]});
 const calmStory=projectCompactRuntimeSupportV2(calmBuild,'story');
 assert.equal(calmStory.profile.passiveRanks?.['v2:passive:hexweaver:calm_mind'],3);
 assert.ok(projectCompactRuntimeSupportV2(calmBuild,'hunt').omitted.includes('passive:v2:passive:hexweaver:calm_mind'));
 // No legally saved build on any class may cost a player their encounter. This
 // walks the whole authored catalogue: both capstones per class and every
 // talent branch with its prerequisite ranks, at the level where all of it is
 // unlocked, and requires each to start in both lanes.
 let probed=0,reduced=0;
 for(const [classId,className] of Object.entries(CLASS_NAMES_V2) as [ClassId,string][]){
  const identity=SKILL_CONCEPT_IDENTITY_V2[className as keyof typeof SKILL_CONCEPT_IDENTITY_V2];
  const specs=identity.s.map(([spec])=>specializationIdV2(classId as never,spec));
  const capstones=identity.s.map(([,capstone])=>capstoneIdV2(classId as never,capstone));
  type Partial2={specializationId:string|null;capstoneId:string|null;talentRanks:Record<string,number>};
  const selections:Partial2[]=[];
  for(let i=0;i<specs.length;i++)selections.push({specializationId:specs[i],capstoneId:capstones[i],talentRanks:{}});
  for(const branch of identity.p as readonly (readonly string[])[])for(let j=0;j<branch.length;j++){
   const talentRanks:Record<string,number>={};
   // The third node of a branch requires rank two of the second.
   for(let k=0;k<=j;k++)talentRanks[passiveIdV2(classId as never,branch[k])]=k===j?1:k===1?2:1;
   selections.push({specializationId:specs[0],capstoneId:null,talentRanks});
  }
  for(const partial of selections){
   const selected=completeUnlockedSkillSlotsV2<Partial2&{equipment:Record<string,string>;activeSkills:{skillId:string;variantId:string}[];signaturePassiveIds:string[]}>(
    {...partial,equipment:{},activeSkills:[],signaturePassiveIds:[]},
    {classId,level:60,ownedInstanceIds:new Set()},serverBuildCatalogV2({},{}),true);
   const profile=compileGameplayCompactSkillsV2(classId,60,{specializationId:selected.specializationId??null,capstoneId:selected.capstoneId??null,
    activeSkills:selected.activeSkills.map(x=>({skillId:x.skillId,...(x.variantId?{variantId:x.variantId}:{})})),
    talentRanks:{...selected.talentRanks},signaturePassiveIds:[...selected.signaturePassiveIds]});
   for(const lane of ['hunt','story'] as const){
    const projected=projectCompactRuntimeSupportV2(profile,lane);
    assertCompactRuntimeSupportV2(projected.profile,lane);
    assert.equal(projected.profile.classId,classId);
    assert.deepEqual(projected.profile.unresolved,[],'a frozen profile carries no unresolved report');
    probed++;if(projected.omitted.length)reduced++;
   }
  }
 }
 assert.equal(probed,198,'nine classes, two capstones and nine talent nodes each, in two lanes');
 console.log('PASS: every authored capstone and talent branch on all nine classes starts combat in both lanes ('+probed+' probed, '+reduced+' partly unimplemented)');
 // Expanded release inventory, not a claim of full parity. Every variant is
 // paired with two other default skills, each specialization, each solo lane.
 // Every talent rank is likewise probed in a complete legal three-skill build.
 // Explicit compiler failures are counted separately from supported subsets.
 const matrix:Record<string,{full:number;partial:number;blocked:number;reasons:Record<string,number>}>=Object.create(null);
 let variantCases=0,talentCases=0,capstoneCases=0;
 for(const [classId,className] of Object.entries(CLASS_NAMES_V2) as [ClassId,string][]){
  const identity=SKILL_CONCEPT_IDENTITY_V2[className as keyof typeof SKILL_CONCEPT_IDENTITY_V2];
  const skills=SKILL_IDENTITIES_V2.filter(s=>s.classId===classId);
  const defaults=skills.slice(0,3).map(s=>({skillId:s.id,variantId:s.variants[0].id}));
  const probe=(kind:string,selection:{specializationId:string;capstoneId:string|null;activeSkills:{skillId:string;variantId:string}[];talentRanks:Record<string,number>;signaturePassiveIds:string[]})=>{
   assert.equal(selection.activeSkills.length,3);
   for(const lane of ['hunt','story'] as const){
    const row=matrix[classId+'/'+lane+'/'+kind]??={full:0,partial:0,blocked:0,reasons:{}};
    try{
     const profile=compileGameplayCompactSkillsV2(classId,60,selection);
     const projected=projectCompactRuntimeSupportV2(profile,lane);
     assertCompactRuntimeSupportV2(projected.profile,lane);
     if(projected.omitted.length)row.partial++;else row.full++;
     for(const reason of new Set(projected.omitted.map(x=>x.split(':')[0])))row.reasons[reason]=(row.reasons[reason]??0)+1;
    }catch(error){
     // An authored legal selection that cannot compile is a blocked case,
     // not a successful projected subset. Retain the concrete cause for QA.
     row.blocked++;
     const reason=error instanceof Error?error.message:String(error);
     row.reasons[reason]=(row.reasons[reason]??0)+1;
    }
   }
  };
  for(const [specName,capstoneName] of identity.s){
   const specializationId=specializationIdV2(classId,specName);
   const base={specializationId,capstoneId:null,activeSkills:defaults,talentRanks:{},signaturePassiveIds:[]};
   for(const skill of skills)for(const variant of skill.variants){
    const activeSkills=[{skillId:skill.id,variantId:variant.id},...skills.filter(s=>s.id!==skill.id).slice(0,2).map(s=>({skillId:s.id,variantId:s.variants[0].id}))];
    probe('variant',{...base,activeSkills});variantCases+=2;
   }
   for(const branch of identity.p as readonly (readonly string[])[])for(let j=0;j<branch.length;j++)for(const rank of [1,2,3]){
    const talentRanks:Record<string,number>={};
    for(let k=0;k<=j;k++)talentRanks[passiveIdV2(classId,branch[k])]=k===j?rank:k===1?2:1;
    probe('talent',{...base,talentRanks});talentCases+=2;
   }
   probe('capstone',{...base,capstoneId:capstoneIdV2(classId,capstoneName)});capstoneCases+=2;
  }
 }
 assert.equal(variantCases,648);
 assert.equal(talentCases,972);
 assert.equal(capstoneCases,36);
 const totals=Object.values(matrix).reduce((a,r)=>({full:a.full+r.full,partial:a.partial+r.partial,blocked:a.blocked+r.blocked}),{full:0,partial:0,blocked:0});
 assert.equal(totals.full+totals.partial+totals.blocked,variantCases+talentCases+capstoneCases);
 console.log('COMPACT_SKILL_RELEASE_INVENTORY '+JSON.stringify({variantCases,talentCases,capstoneCases,totals,matrix}));
 console.log('PASS: reported legacy Dreadguard selection validates and starts without relaxing the runtime capability gate');
 console.log('PASS: authenticated levelled skill readback and three selected skills reach supported combat compiler');
}
async function lateHerbalismPaceHttp(){
 const time=Date.UTC(2026,8,10,12),id='SUNSCALE_BLOOM',base=createCharacter(newGame(time),'IRONWARDEN','Herbalism Fixture');
 const ready={...base,currentRegionId:'SAFFRON_GATE',character:{...base.character!,level:45,xp:characterTotalXpAtLevel(45)},defeatedBossIds:['FALLEN_KNIGHT'],exploredRouteIds:['SCOUT_KINGS_ROAD'],skills:base.skills.map(skill=>skill.skillId==='herbalism'?{...skill,level:40,xp:gatheringTotalXpAtLevel(40)}:skill)};
 const faster=startGathering(ready,id,time),legacy={...faster,activity:{...faster.activity!,herbalismPaceVersion:undefined}};
 const now=time+Math.ceil(activityCycleSeconds(legacy,time)*4000)+5;
 const expectedWeight=4*herbalismNodeForActivity(id)!.seconds/22;
 for(const [fixture,actions] of [[legacy,4],[faster,8]] as const){
  let captured:Record<string,unknown>[]|undefined;
  const services:GameplayServices={authenticate:async token=>token==='alice-token'?'alice':null,randomId:()=>fixture.character!.id,randomRoll:()=>.25,
   rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
    if(name==='record_player_activity_server_v1'||name==='record_online_command_outcome_server_v1'||name==='guild_quest_record_contributions_v1')return null as T;
    if(name==='read_online_game_receipt_server_v1')return null as T;
    if(name==='load_online_game_server_v1')return {state:structuredClone(fixture),version:7,serverNow:now,characterId:fixture.character!.id,walletGold:fixture.character!.gold,guildMember:false,communityProgress:{}} as T;
    if(name==='commit_online_game_guild_pve_v1'){captured=args.p_contributions as Record<string,unknown>[];return args.p_response as T;}
    throw Error('unexpected RPC '+name);
   }};
  const response=await gameplayHandler(services)(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer alice-token'},body:JSON.stringify({requestId:'herbalism-pace-http-'+actions,expectedVersion:7,command:{type:'claim'}})}));
  assert.equal(response.status,200);assert.ok(captured);
  const entry=captured!.find(row=>row.contentId===id)!;
  assert.equal(entry.metric,'verified_weighted_gather_actions');assert.equal(entry.questUnits,actions);assert.equal(entry.units,expectedWeight,'same verified time-weighted effort under either reservation');
 }
 console.log('PASS legacy and faster Sunscar Herbalism settle through authenticated gameplay with equal weighted effort');
}
async function combatXpPaceHttp(){
 const time=Date.UTC(2026,8,10,12),id='ANCIENT_TREANT';
 const ready=regionalCombatFixture(REGIONAL_COMBAT_FIXTURES.find(row=>row.monsterId===id)!,'prepared','WAYFINDER');
 ready.inventory.stacks=[{itemId:'ROASTED_ROOTSTREAM_TROUT',quantity:200}];
 const current=startCombat(ready,id,time),legacy=structuredClone(current);
 delete legacy.activity!.characterCombatXpPaceVersion;
 let stored=legacy,version=7,now=time+3600000,commits=0;
 const receipts=new Map<string,{response:unknown;requestHash:string}>();
 const handler=gameplayHandler({authenticate:async token=>token==='alice-token'?'alice':null,randomId:()=>ready.character!.id,randomRoll:()=>.25,
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(['record_player_activity_server_v1','record_online_command_outcome_server_v1','guild_quest_record_contributions_v1'].includes(name))return null as T;
   if(name==='read_online_game_receipt_server_v1')return (receipts.get(args.p_request_id as string)??null) as T;
   if(name==='load_online_game_server_v1')return {state:structuredClone(stored),version,serverNow:now,characterId:stored.character!.id,walletGold:stored.character!.gold,guildMember:false,communityProgress:{}} as T;
   if(name==='commit_online_game_guild_pve_v1'){
    assert.equal(args.p_expected_version,version);
    const response=args.p_response as {state:GameState;version:number};stored=response.state;version=response.version;commits++;
    receipts.set(args.p_request_id as string,{response,requestHash:args.p_request_hash as string});return response as T;
   }
   throw Error('unexpected RPC '+name);
  }});
 const claim=(key:string,expectedVersion:number,command:unknown={type:'claim'})=>handler(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer alice-token'},body:JSON.stringify({requestId:key,expectedVersion,command})}));
 const localOld=previewActivityReward(legacy,now),localNew=previewActivityReward(current,now);
 assert.ok(localOld.xp>localNew.xp&&localNew.kills===localOld.kills);
 const first=await claim('xp-pace-legacy-01',7);assert.equal(first.status,200);const receipt=await first.json();
 assert.equal(receipt.reward.xp,localOld.xp);assert.equal(receipt.reward.kills,localOld.kills);
 assert.deepEqual(receipt.reward.classSkillXp,localOld.classSkillXp);
 assert.equal(stored.activity!.characterCombatXpPaceVersion,2);
 const same=await claim('xp-pace-legacy-01',7);assert.deepEqual(await same.json(),receipt);assert.equal(commits,1);
 now+=3600000;
 const nextLocal=previewActivityReward(stored,now);
 const second=await claim('xp-pace-current-01',8);assert.equal(second.status,200);
 const nextReceipt=await second.json();assert.equal(nextReceipt.reward.xp,nextLocal.xp);assert.equal(nextReceipt.reward.kills,nextLocal.kills);
 assert.equal(stored.activity!.characterCombatXpPaceVersion,2);assert.equal(commits,2);
 const forged=await claim('xp-pace-forged-01',9,{type:'claim',args:{characterCombatXpPaceVersion:1}});
 assert.equal(forged.status,400);assert.equal(commits,2);
 console.log('PASS authenticated old earned character XP interval, new rate, canonical receipt replay and client parity');
}
// Disposable authenticated HTTP fixture exercises the exact runtime disposal
// reducer and atomic server commit/replay boundary, not just its reward helper.
async function tier5SalvageHttp(){
 const accountId='alice',characterId='11111111-1111-4111-8111-111111111111',clock=1700000000000;
 let state=createCharacter(newGame(clock),'IRONWARDEN','Salvage Fixture');
 state={...state,character:{...state.character!,id:characterId,level:60,xp:characterTotalXpAtLevel(60),equipmentPouch:{capacity:30,stacks:[]}},
  inventory:{...state.inventory,stacks:[{itemId:'EQ2_WHITEPINE_PLANK',quantity:7}]},bank:{...state.bank,stacks:[]},activity:null};
 const weaponId='EQ2_WEAPON_T5_IRONWARDEN',chestId='EQ2_LAUNCH_T5_OATHPLATE_CHEST';
 const grant=(itemId:string,jobId:string,place:'bank'|'equipment_pouch')=>{
  const crafted=createCraftedGearInstance(state,{itemId,ownerCharacterId:characterId,jobId,createdAtMs:clock,roll:.5});
  const instance={...crafted.instance,quality:50,rarity:'common' as const};
  state={...crafted.state,account:{...crafted.state.account,craftedGearInstances:crafted.state.account.craftedGearInstances!.map(row=>row.id===instance.id?instance:row)}};
  const stack={itemId,instanceId:instance.id,quantity:1};
  if(place==='bank')state={...state,bank:{...state.bank,stacks:[...state.bank.stacks,stack]}};
  else state={...state,character:{...state.character!,equipmentPouch:{...state.character!.equipmentPouch!,stacks:[...state.character!.equipmentPouch!.stacks,stack]}}};
  return instance;
 };
 const bankWeapon=grant(weaponId,'salvage-t5-bank','bank');
 const pouchWeapon=grant(weaponId,'salvage-t5-pouch','equipment_pouch');
 const pouchChest=grant(chestId,'salvage-t5-chest','equipment_pouch');
 const initialGold=state.character!.gold,bankGold=state.bank.gold;
 let version=7,commits=0,lostResponse=false;
 const receipts=new Map<string,{requestHash:string;response:unknown}>();
 const services:GameplayServices={authenticate:async token=>token==='salvage-token'?accountId:null,randomId:()=>characterId,randomRoll:()=>.25,
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(name==='record_online_command_outcome_server_v1'||name==='record_player_activity_server_v1'||name==='guild_quest_record_contributions_v1')return null as T;
   assert.equal(args.p_account_id,accountId);
   if(name==='load_online_game_server_v1')return {state:structuredClone(state),version,serverNow:clock,characterId,walletGold:state.character!.gold,guildMember:false,communityProgress:{}} as T;
   if(name==='read_online_game_receipt_server_v1')return (receipts.get(String(args.p_request_id))??null) as T;
   if(name==='commit_online_game_guild_pve_v1'){
    assert.equal(args.p_expected_version,version);
    const response=structuredClone(args.p_response) as {state:GameState;version:number};
    state=response.state;version=response.version;commits++;
    receipts.set(String(args.p_request_id),{requestHash:String(args.p_request_hash),response});
    if(lostResponse){lostResponse=false;throw Error('fixture_lost_response_after_salvage_commit');}
    return response as T;
   }
   throw Error('unexpected salvage RPC: '+name);
  }};
 const handler=gameplayHandler(services),headers={Authorization:'Bearer salvage-token'};
 const post=(command:unknown,requestId:string,expectedVersion=version)=>handler(new Request('https://example.invalid/gameplay',{method:'POST',headers,body:JSON.stringify({command,requestId,expectedVersion})}));
 const amount=(itemId:string)=>state.inventory.stacks.filter(row=>row.itemId===itemId&&!row.instanceId).reduce((sum,row)=>sum+row.quantity,0);
 const goldUnchanged=()=>{assert.equal(state.character!.gold,initialGold);assert.equal(state.bank.gold,bankGold);};
 const expectedAfterBank={TEMPERING_DUST:3,EQ2_FROSTIRON_FASTENING:2,EQ2_RIMEWOLF_LEATHER:1,EQ2_SALT_TEMPERED_PLATE:3,EQ2_WHITEPINE_PLANK:9};
 const expectedAfterBatch={TEMPERING_DUST:9,EQ2_FROSTIRON_FASTENING:4,EQ2_RIMEWOLF_LEATHER:2,EQ2_SALT_TEMPERED_PLATE:8,EQ2_WHITEPINE_PLANK:12,EQ2_INSULATED_LINING:2,FROSTIRON_INGOT:2};
 const assertAmounts=(expected:Record<string,number>)=>{for(const [id,n] of Object.entries(expected))assert.equal(amount(id),n,id+' exact server quantity');goldUnchanged();};
 assert.equal((await post({type:'gear_salvage',args:{instanceId:bankWeapon.id,materials:[{itemId:'FROSTIRON_INGOT',quantity:1000}]}},'salvage-t5-inject')).status,400);
 assert.equal(commits,0,'client reward injection is forbidden');
 const single={type:'gear_salvage',args:{instanceId:bankWeapon.id}};
 const startVersion=version;
 const response=await post(single,'salvage-t5-single');assert.equal(response.status,200,await response.clone().text());
 const committedSingle=await response.json();
 assertAmounts(expectedAfterBank);assert.equal(state.bank.stacks.length,0);assert.ok(!state.account.craftedGearInstances!.some(row=>row.id===bankWeapon.id));
 const replay=await post(single,'salvage-t5-single',startVersion);assert.equal(replay.status,200);assert.deepEqual(await replay.json(),committedSingle);
 assert.equal(commits,1);assertAmounts(expectedAfterBank);
 assert.equal((await post(single,'salvage-t5-single-new')).status,400,'consumed instance cannot be redeemed with a new request ID');assert.equal(commits,1);
 // The canonical Pouch selector is shared with the client confirmation.
 const actualIds=equipmentPouchSalvageCandidates(state).filter(row=>row.itemId===weaponId||row.itemId===chestId).map(row=>row.id);
 assert.equal(actualIds.length,2);
 // Existing selection semantics deduplicate repeated selectors; one copy can
 // never pay twice even if a malformed client repeats it in one batch.
 const batch={type:'equipment_pouch_salvage',args:{ids:[...actualIds,actualIds[0]]}},batchVersion=version;
 lostResponse=true;
 const lost=await post(batch,'salvage-t5-batch');assert.equal(lost.status,503,await lost.clone().text());
 assert.equal(commits,2);assertAmounts(expectedAfterBatch);
 assert.ok(!state.character!.equipmentPouch!.stacks.some(row=>row.instanceId===pouchWeapon.id||row.instanceId===pouchChest.id));
 assert.ok(!state.account.craftedGearInstances!.some(row=>row.id===pouchWeapon.id||row.id===pouchChest.id));
 const batchReplay=await post(batch,'salvage-t5-batch',batchVersion);assert.equal(batchReplay.status,200,await batchReplay.clone().text());
 assert.deepEqual(await batchReplay.json(),JSON.parse(JSON.stringify(receipts.get('salvage-t5-batch')!.response)));
 assert.equal((await post(batch,'salvage-t5-batch-new')).status,400);assert.equal(commits,2);assertAmounts(expectedAfterBatch);
 console.log('PASS authenticated T5 salvage: single Bank exact-copy and two-copy Pouch batch, exact materials and no double credit after receipt replay/lost response');
}
async function main(){
 await tier5SalvageHttp();
 await combatXpPaceHttp();
 await lateHerbalismPaceHttp();
 verifiedGameplaySkillSelection();
 await levelledSkillReadback();
 await telemetryDoesNotDelayResponse();
 await frostfallGoldExchangeAuthority();
 await latencyReadOverlap();
 await confirmedTreeReadback();
 await confirmedSoloHuntSettlement();
 await guardCheckpointHttpReview();
 await fullSetHttpRouting();
 await grantAuthoritySurvivesFullSetPause();
 let state:GameState|null=null,version=0,commits=0,clock=1700000000000,transportFailure=false,suppressLiveEvent=false,generatedIds=0,blockedDeleteCharacterId:string|null=null,deletedCommitCharacterId:string|null=null;
 const commandMetrics:Record<string,unknown>[]=[],guildQuestCalls:Record<string,unknown>[]=[];
 const receipts=new Map<string,{response:unknown;requestHash:string}>();
 const services:GameplayServices={authenticate:async token=>token==='alice-token'?'alice':null,randomId:()=>['11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333'][generatedIds++]??'44444444-4444-4444-8444-444444444444',randomRoll:()=>.25,
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(name==='record_online_command_outcome_server_v1'){commandMetrics.push(args);return null as T;}
   if(name==='guild_quest_record_contributions_v1'){guildQuestCalls.push(args);return null as T;}
   if(name==='read_online_game_receipt_server_v1')return (receipts.get(args.p_request_id as string)??null) as T;
   if(name==='load_online_game_server_v1')return {state:structuredClone(state),version,serverNow:clock,characterId:state?.character?.id??null,walletGold:state?.character?.gold??null,guildMember:false,liveEvent:suppressLiveEvent?undefined:state?.account.liveEvent,communityProgress:{}} as T;
   if(name==='character_delete_coop_guard_server_v1')return {blocked:args.p_character_id===blockedDeleteCharacterId,reason:'Leave the Live co-op queue or ready check before deleting this character.'} as T;
   if(name==='commit_online_game_guild_pve_v1'){
    if(args.p_expected_version!==version)throw new GameplayError('stale_state');
    const response=args.p_response as {state:GameState;version:number};state=response.state;version=response.version;commits++;
    if(args.p_deleted_character_id)deletedCommitCharacterId=args.p_deleted_character_id as string;
    receipts.set(args.p_request_id as string,{response,requestHash:args.p_request_hash as string});
    if(transportFailure){transportFailure=false;throw new Error('lost response after commit');}return response as T;
   }throw new Error('unexpected RPC');
  }};
 const handle=gameplayHandler(services);
 const request=(command:unknown,requestId:string,expectedVersion:number,token='alice-token')=>handle(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:`Bearer ${token}`},body:JSON.stringify({command,requestId,expectedVersion})}));
 assert.equal((await handle(new Request('https://example.invalid/gameplay'))).status,401);
 assert.equal((await request({type:'claim'},'bad-auth-000',0,'forged')).status,401);
 assert.equal((await request({type:'claim',args:{xp:100000}},'inject-xp-01',0)).status,400);
 assert.equal((await request({type:'create',args:{classId:'IRONWARDEN',name:'Alice Hero'}},'create-00001',0)).status,200);
 assert.equal((await request({args:{name:'Alice Hero',classId:'IRONWARDEN'},type:'create'},'create-00001',0)).status,200);assert.equal(commits,1,'canonical replay');
 assert.equal(guildQuestCalls.length,0,'creation and replay have no guild quest contribution call');
 state={...state!,inventory:{...state!.inventory,stacks:[...state!.inventory.stacks,{itemId:'HOLY_WATER',quantity:1}]},character:{...state!.character!,gold:100},skills:state!.skills.map(skill=>skill.skillId==='alchemy'||skill.skillId==='herbalism'?{...skill,xp:0,level:1}:skill)};
 assert.equal((await request({type:'faith_practice',args:{tierId:'FAITH_QUIET',count:1}},'faith-00001',1)).status,200,'Faith reservation persists through online command');
 assert.equal((await request({type:'stop'},'faith-stop-01',2)).status,200,'Faith refund persists through online command');
 assert.equal((await request({type:'start',args:{kind:'gathering',id:'DEWLEAF_PATCH'}},'herb-start-01',3)).status,200,'Herbalism activity starts online');
 assert.equal(guildQuestCalls.length,0,'faith and activity start without earned contributions skip the bridge');
 clock+=60000;
 const herbClaim=await request({type:'claim'},'herb-claim-01',4);assert.equal(herbClaim.status,200,'Herbalism settlement persists online');const herbPayload=await herbClaim.json();assert.equal(herbPayload.guildProjectEffort[0].kind,'skilling');assert.equal(herbPayload.guildProjectEffort[0].endsAtMs-herbPayload.guildProjectEffort[0].startsAtMs,60000);assert.deepEqual(herbPayload.guildPveEffort,[],'Gathering does not damage bosses');
 assert.equal(guildQuestCalls.length,1,'earned gathering contribution still reaches bridge');
 assert.equal(guildQuestCalls[0].p_account_id,'alice');
 assert.ok((guildQuestCalls[0].p_contributions as Array<{kind:string;units:number}>).some(e=>e.kind==='gathering'&&e.units>0),'actual quest units preserved');
 // The healing potion recipe now charges five times the original ingredients.
 const dewleafCost=alchemyRecipeDef('BREW_DEWLEAF_DRAUGHT')!.inputs.find(input=>input.itemId==='DEWLEAF')!.quantity;
 state={...state!,inventory:{...state!.inventory,stacks:state!.inventory.stacks.map(stack=>stack.itemId==='DEWLEAF'?{...stack,quantity:dewleafCost}:stack).concat({itemId:'VERDANT_BINDING_RESIN',quantity:1})}};
 assert.equal((await request({type:'stop'},'herb-stop-01',5)).status,200,'Herbalism activity stops online');
 assert.equal((await request({type:'alchemy_start',args:{id:'BREW_DEWLEAF_DRAUGHT',batches:1}},'brew-start-01',6)).status,200,'Alchemy reservation persists online');
 clock+=60000;
 const brewClaim=await request({type:'claim'},'brew-claim-01',7);assert.equal(brewClaim.status,200,'Alchemy settlement persists online');
 const persisted=await brewClaim.json();assert.equal(persisted.state.activity,null,'Completed alchemy batch is cleared');assert.ok(persisted.guildProjectEffort.some((part:{kind:string;units?:number;endsAtMs?:number;startsAtMs?:number})=>part.kind==='crafting'&&((part.units??0)>0||(part.endsAtMs??0)>(part.startsAtMs??0))),'Verified crafted items contribute to weekly guild activity: '+JSON.stringify({reward:persisted.reward,effort:persisted.guildProjectEffort,activityBefore:state?.activity}).slice(0,1200));
  // Keep the fixture aligned with authoritative potion inputs and Gold after balance changes.
  const regionalRecipe=alchemyRecipeDef('BREW_GREATER_VIGOR_TONIC_SUNSCAR')!;
  assert.ok(regionalRecipe,'Regional Alchemy recipe exists');
  const tonicItems=new Map(state!.inventory.stacks.map(row=>[row.itemId,{...row}]));
  for(const input of regionalRecipe.inputs){
  const previous=tonicItems.get(input.itemId);
  tonicItems.set(input.itemId,{itemId:input.itemId,quantity:Math.max(previous?.quantity??0,input.quantity)});
 }
  state={...state!,character:{...state!.character!,level:30,xp:characterTotalXpAtLevel(30),gold:Math.max(state!.character!.gold,regionalRecipe.gold)},skills:state!.skills.map(skill=>skill.skillId==='herbalism'?{...skill,xp:totalXpAtLevel(26),level:26}:skill.skillId==='alchemy'?{...skill,xp:totalXpAtLevel(35),level:35}:skill.skillId==='exploration'?{...skill,xp:totalXpAtLevel(8),level:8}:skill),inventory:{...state!.inventory,stacks:[...tonicItems.values()]}};
 // This later-region fixture must satisfy the same scouting gates as a real character.
 const beforeLockedTravel=commits;
 const lockedTravel=await request({type:'travel',args:{id:'SAFFRON_GATE'}},'sunscar-locked-01',8);
 assert.equal(lockedTravel.status,400,'Character level alone cannot bypass the Chapter 1 story boss');
 assert.match((await lockedTravel.json()).error,/Fallen Knight/);
 assert.equal(commits,beforeLockedTravel,'Rejected story-locked travel cannot commit progress');
 // Verify the separate scouting gate after the required Chapter 1 boss is defeated.
 state={...state!,defeatedBossIds:[...new Set([...(state!.defeatedBossIds??[]),'FALLEN_KNIGHT'])]};
 const scoutingLocked=await request({type:'travel',args:{id:'SAFFRON_GATE'}},'sunscar-scout-locked-01',8);
 assert.equal(scoutingLocked.status,400,'Finishing Chapter 1 alone does not bypass scouting');
 assert.match((await scoutingLocked.json()).error,/Kings Road scouting/);
 assert.equal(commits,beforeLockedTravel,'Rejected scouting-locked travel cannot commit progress');
 state={...state!,exploredRouteIds:['SCOUT_IRONWOOD','SCOUT_OLD_MINES','SCOUT_KINGS_ROAD']};
 assert.equal((await request({type:'travel',args:{id:'SAFFRON_GATE'}},'sunscar-travel-01',8)).status,200,'Later-region travel persists online');
 assert.equal((await request({type:'explore',args:{id:'SCOUT_SUNSCAR'}},'sunscar-scout-01',9)).status,200,'Later-region scouting starts online');
 clock+=210000;
 const sunscarScout=await request({type:'claim'},'sunscar-scout-claim-01',10);assert.equal(sunscarScout.status,200,'Later-region scouting settles online');
 const sunscarState=await sunscarScout.json();assert.ok(sunscarState.state.unlockedMonsterIds.includes('SUNSCAR_SCORPION'),'Scouting unlock persists online');
 assert.equal((await request({type:'stop'},'sunscar-scout-stop-01',11)).status,200,'Later-region scouting lane stops online');
 assert.equal((await request({type:'start',args:{kind:'gathering',id:'SUNSCALE_BLOOM'}},'sunscale-start-01',12)).status,200,'Later-region Herbalism starts online');
 assert.equal((await request({type:'stop'},'sunscale-stop-01',13)).status,200,'Later-region Herbalism stops online');
 assert.equal((await request({type:'alchemy_start',args:{id:'BREW_GREATER_VIGOR_TONIC_SUNSCAR',batches:1}},'sunscar-brew-start-01',14)).status,200,'Regional Alchemy reservation persists online');
 clock+=132000;
 const regionalBrew=await request({type:'claim'},'sunscar-brew-claim-01',15);assert.equal(regionalBrew.status,200,'Regional Alchemy settlement persists online');
 assert.equal((await request({type:'claim'},'create-00001',1)).status,409,'same key different command');
 assert.equal((await request({type:'claim'},'stale-00001',0)).status,409);
 // The online combat receipt test uses region-attainable equipment:
 // an unprepared level-30 starter loadout should not efficiently farm Sunscar.
 const tierByItem=new Map(V33_EQUIPMENT_RECIPES.map(recipe=>[recipe.output.itemId,Number(recipe.v33EquipmentTier.slice(1))]));
 const sunscarPieces=EQUIPMENT_ITEMS_V33.filter(item=>item.classRestriction===state!.character!.classId&&item.slot
   &&(item.requiredLevel??1)<=state!.character!.level&&(tierByItem.get(item.id)??99)<=3)
   .sort((left,right)=>(tierByItem.get(right.id)??0)-(tierByItem.get(left.id)??0));
 const sunscarKit:Record<string,string>={};
 for(const item of sunscarPieces)if(item.slot&&!sunscarKit[item.slot])sunscarKit[item.slot]=item.id;
 assert.ok(Object.keys(sunscarKit).length>=5,'Sunscar online combat fixture equips attainable T3 gear');
 state={...state!,character:{...state!.character!,equipment:{...state!.character!.equipment,...sunscarKit},
   equippedFoodId:'GRILLED_OASIS_CARP'},inventory:{...state!.inventory,
   stacks:[...state!.inventory.stacks,{itemId:'GRILLED_OASIS_CARP',quantity:30}]}};
 state.character!.currentHp=effectiveStats(state).hp;
 assert.equal((await request({type:'start',args:{kind:'combat',id:'SUNSCAR_SCORPION'}},'start-00001',16)).status,200);
 clock+=120000;transportFailure=true;
 assert.equal((await request({type:'claim'},'claim-00001',17)).status,503,'uncertain commit is retryable');
 const count=commits;const retried=await request({type:'claim'},'claim-00001',17);assert.equal(retried.status,200);assert.equal(commits,count,'no second commit on retry');
 const result=await retried.json();assert.ok(result.reward.kills>0);{const effort=result.reward.combatEffort,seconds=(effort.endsAtMs-effort.startsAtMs)/1000;
  // Party Events also read how much of the hunt went to champions.
  assert.deepEqual(result.guildProjectEffort,[{kind:'combat',...effort,eliteSeconds:Math.floor(seconds*Math.min(1,(result.reward.championEncounters?.count??0)/result.reward.kills))}]);}assert.ok(result.guildPveEffort.length>0,'Verified combat intervals reach the atomic guild commit');assert.deepEqual(result.guildPveEffort[0].combatEffort,result.reward.combatEffort);assert.ok(result.state.character.xp>0);assert.ok(!result.state.unlockedMonsterIds.includes('BLACKGLASS_MIRELING'),'Sunscar combat cannot bypass Ashlands scouting online');
 let receiptReads=0;
 const raced=gameplayHandler({...services,rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
  if(name==='read_online_game_receipt_server_v1'&&receiptReads++===0)return null as T;
  return services.rpc<T>(name,args);
 }});
 const late=await raced(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer alice-token'},body:JSON.stringify({command:{type:'claim'},requestId:'claim-00001',expectedVersion:17})}));
 assert.equal(late.status,200,'a commit between receipt and state reads replays successfully');assert.equal(commits,count);
 const rosterId='22222222-2222-4222-8222-222222222222';
 state={...state!,account:{...state!.account,unlockedCharacterSlots:2},otherCharacters:[{character:{...state!.character!,id:rosterId,name:'Second Hero',classId:'BASTION'},inventory:state!.inventory,overflow:state!.overflow,activity:null,skills:state!.skills,quests:state!.quests,currentRegionId:state!.currentRegionId}]};
 const switched=await request({type:'roster_switch',args:{id:rosterId}},'roster-switch-01',18);assert.equal(switched.status,200,'roster switch routes through authenticated gameplay');
 const switchedPayload=await switched.json();assert.equal(switchedPayload.state.character.id,rosterId,'roster switch persists active identity');
 state={...state!,account:{...state!.account,unlockedCharacterSlots:3}};
 const created=await request({type:'roster_create',args:{classId:'WAYFINDER',name:'Third Hero',body:'male'}},'roster-create-01',19);assert.equal(created.status,200,'roster creation routes through authenticated gameplay');
 const createdPayload=await created.json();assert.equal(createdPayload.state.character.id,'33333333-3333-4333-8333-333333333333','roster creation persists server identity');
 blockedDeleteCharacterId=rosterId;
 const blockedDelete=await request({type:'roster_delete',args:{id:rosterId,confirmation:'DELETE Second Hero'}},'roster-delete-coop-01',20);assert.equal(blockedDelete.status,400,'co-op participation must block server-authoritative roster deletion');assert.equal(commits,20,'blocked co-op deletion must not commit gameplay state');
 blockedDeleteCharacterId=null;
 const removed=await request({type:'roster_delete',args:{id:rosterId,confirmation:'DELETE Second Hero'}},'roster-delete-01',20);assert.equal(removed.status,200,'roster deletion routes through authenticated gameplay');
 const removedPayload=await removed.json();const rosterIds=[removedPayload.state.character?.id,...(removedPayload.state.otherCharacters??[]).map((entry:any)=>entry.character.id)];assert.ok(!rosterIds.includes(rosterId),'server-authoritative deletion removes the requested character');assert.equal(deletedCommitCharacterId,rosterId,'roster deletion must use the atomic delete-aware commit RPC');
 const deniedQa=await request({type:'qa_refill'},'qa-denied-001',21);assert.equal(deniedQa.status,403,'normal authenticated accounts cannot invoke Admin QA commands');
 const qaHandle=gameplayHandler(services,async token=>token==='qa-token'?{accountId:'alice',adminQa:true}:null);
 const qaRequest=(command:unknown,requestId:string,expectedVersion:number)=>qaHandle(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer qa-token'},body:JSON.stringify({command,requestId,expectedVersion})}));
 const qaPrepared=await qaRequest({type:'qa_prepare',args:{classId:'STONECALLER'}},'qa-prepare-001',21);assert.equal(qaPrepared.status,200,'trusted Admin QA account can prepare a server-owned QA profile');
 const qaPayload=await qaPrepared.json();assert.equal(qaPayload.state.character.classId,'STONECALLER');assert.equal(qaPayload.state.character.level,100);assert.equal(qaPayload.state.character.classSkills.every((skill:any)=>skill.level===100),true,'Admin QA class disciplines are maxed');assert.equal(qaPayload.state.skills.every((skill:any)=>skill.level===100),true,'Admin QA professions are maxed');
 state={...state!,activity:{kind:'combat',targetId:'MOSS_RAT',startedAtMs:clock-60000,lastClaimAtMs:clock-60000}};
 const qaCombat=await qaRequest({type:'claim'},'qa-combat-effort-01',22);assert.equal(qaCombat.status,200);
 const qaCombatPayload=await qaCombat.json();assert.ok(qaCombatPayload.reward.combatEffort,'QA fixture actually contains combat effort');assert.deepEqual(qaCombatPayload.guildProjectEffort,[]);assert.deepEqual(qaCombatPayload.guildPveEffort,[],'Admin QA must never credit live guild PvE');
 assert.ok(commandMetrics.some(metric=>metric.p_outcome==='committed'&&metric.p_command_type==='create'),'committed commands emit aggregate outcome telemetry');
 assert.ok(commandMetrics.some(metric=>metric.p_outcome==='replayed'&&metric.p_command_type==='create'),'receipt replays emit aggregate outcome telemetry');
 assert.ok(commandMetrics.some(metric=>metric.p_outcome==='conflict'),'stale or conflicting commands emit aggregate conflict telemetry');
 assert.ok(commandMetrics.some(metric=>metric.p_outcome==='retryable_failure'&&metric.p_command_type==='claim'),'lost responses emit retryable telemetry');
 assert.ok(commandMetrics.every(metric=>Object.keys(metric).every(key=>['p_outcome','p_command_type','p_latency_ms'].includes(key))),'command telemetry never carries player or request identifiers');
 // Exact-copy commands use the same database commit fencing and request receipts.
 const fixtureItemId='T1P_001',fixtureJobId='online-unique-gear-test';
 const crafted=createCraftedGearInstance(state!,{itemId:fixtureItemId,ownerCharacterId:state!.character!.id,jobId:fixtureJobId,createdAtMs:clock,roll:.5});
 const exact=crafted.instance;
 state={...crafted.state,inventory:{...crafted.state.inventory,stacks:[...crafted.state.inventory.stacks,{itemId:fixtureItemId,quantity:1,instanceId:exact.id}]}};
 const firstVersion=version,beforeUniqueCommits=commits;
 const [lock,preference]=await Promise.all([
  request({type:'gear_lock',args:{instanceId:exact.id,locked:true}},'gear-lock-race-1',firstVersion),
  request({type:'gear_autosell',args:{enabled:true}},'gear-pref-race-1',firstVersion),
 ]);
 assert.deepEqual([lock.status,preference.status].sort((a,b)=>a-b),[200,409],'two-device equipment writes must fence the stale revision');
 assert.equal(commits,beforeUniqueCommits+1,'only one concurrent equipment write commits');
 const chosen=lock.status===200?{type:'gear_lock',args:{instanceId:exact.id,locked:true}}:{type:'gear_autosell',args:{enabled:true}};
 const chosenKey=lock.status===200?'gear-lock-race-1':'gear-pref-race-1';
 const commitsAfterRace=commits;
 assert.equal((await request(chosen,chosenKey,firstVersion)).status,200,'same equipment receipt replays successfully');
 assert.equal(commits,commitsAfterRace,'replay cannot apply equipment mutation twice');
 if(state!.account.craftedGearInstances!.find(row=>row.id===exact.id)?.locked){
  assert.equal((await request({type:'gear_lock',args:{instanceId:exact.id,locked:false}},'gear-lock-clear-1',version)).status,200);
 }
 const initialGold=state!.character!.gold;
 const saleVersion=version,saleCommits=commits;
 assert.equal((await request({type:'gear_sell',args:{instanceId:exact.id}},'gear-sale-exact-1',saleVersion)).status,200,'sell is exact-instance-authoritative');
 assert.equal(state!.character!.gold,initialGold+itemDef(fixtureItemId).value,'exact sale grants vendor Gold once');
 assert.equal((state!.account.craftedGearInstances??[]).some(row=>row.id===exact.id),false,'sold unique copy record removed');
 assert.equal(state!.inventory.stacks.some(row=>row.instanceId===exact.id),false,'sold physical receipt removed');
 assert.equal((await request({type:'gear_sell',args:{instanceId:exact.id}},'gear-sale-exact-1',saleVersion)).status,200,'sale receipt replays');
 assert.equal(commits,saleCommits+1,'sale retry cannot produce another credit');
 assert.equal(state!.character!.gold,initialGold+itemDef(fixtureItemId).value,'sale retry credits Gold only once');
 // One server request receipt protects every reward system, including multi-companion candy.
 const firstCompanion=COMBAT_COMPANIONS[0].id,secondCompanion=COMBAT_COMPANIONS[1].id;
 state=unlockCombatCompanion(unlockCombatCompanion(setLocalEventEnabled(state!,true,clock),firstCompanion,clock),secondCompanion,clock);
 const candyEventId=state.account.liveEvent!.eventId,candyId=candyEventId+':candy:companion';
 state={...state,account:{...state.account,
  eventCandyChargesById:{...state.account.eventCandyChargesById,[candyId]:5},
  eventShopPurchaseCounts:{...state.account.eventShopPurchaseCounts,[candyEventId+':candy:companion_material']:5},
 }};
 const candyStartVersion=version,candyStartCommits=commits,candyStartBloom=state.account.companionMaterials?.EVENT_BONDBLOOM??0;
 const [candyRaceA,candyRaceB]=await Promise.all([
  request({type:'event_candy',args:{kind:'companion',companionId:firstCompanion}},'candy-race-a-01',candyStartVersion),
  request({type:'event_candy',args:{kind:'companion',companionId:secondCompanion}},'candy-race-b-01',candyStartVersion),
 ]);
 assert.deepEqual([candyRaceA.status,candyRaceB.status].sort((a,b)=>a-b),[200,409],'concurrent candy actions fence stale revisions');
 assert.equal(commits,candyStartCommits+1,'only one candy claim commits under simultaneous taps/devices');
 assert.equal(state!.account.eventCandyChargesById?.[candyId],4,'accepted action spends exactly one candy');
 assert.equal(state!.account.companionMaterials?.EVENT_BONDBLOOM,candyStartBloom+1,'only one Bondbloom material is credited');
 const wonId=candyRaceA.status===200?firstCompanion:secondCompanion,wonKey=candyRaceA.status===200?'candy-race-a-01':'candy-race-b-01';
 assert.equal(state!.account.eventShopPurchaseCounts?.[candyEventId+':candy:companion_material:'+wonId],1);
 const afterRace=commits;
 assert.equal((await request({type:'event_candy',args:{kind:'companion',companionId:wonId}},wonKey,candyStartVersion)).status,200,'receipt replay returns original candy result');
 assert.equal(commits,afterRace,'duplicate candy delivery cannot duplicate reward');
 assert.equal(state!.account.eventCandyChargesById?.[candyId],4);
 const otherId=wonId===firstCompanion?secondCompanion:firstCompanion;
 const beforeRejected=commits;
 assert.equal((await request({type:'event_candy',args:{kind:'companion',companionId:'NOT_OWNED'}},'candy-forged-001',version)).status,400,'unowned companion must be rejected by server');
 assert.equal(commits,beforeRejected,'rejected target cannot spend candy');
 transportFailure=true;
 assert.equal((await request({type:'event_candy',args:{kind:'companion',companionId:otherId}},'candy-lost-reply-01',version)).status,503,'lost response is retriable');
 const beforeRetry=commits;
 assert.equal((await request({type:'event_candy',args:{kind:'companion',companionId:otherId}},'candy-lost-reply-01',version-1)).status,200,'same request key recovers across a stale expectedVersion');
 assert.equal(commits,beforeRetry,'replay cannot double award under lost transport response');
 assert.equal(state!.account.eventCandyChargesById?.[candyId],3);
 assert.equal(state!.account.eventShopPurchaseCounts?.[candyEventId+':candy:companion_material:'+otherId],1);
 assert.equal(state!.account.eventShopPurchaseCounts?.[candyEventId+':candy:companion_material'],5,'legacy aggregate counter is unchanged by per-companion claims');
 // Candy is permanent: once the event is over and no longer served, unused charges stay.
 const remainingCandy=state!.account.eventCandyChargesById?.[candyId]??0;
 const beforeExpiryEssence=state!.account.companionEssence??0;
 clock=state!.account.liveEvent!.endsAtMs+7*86400_000+1;
 suppressLiveEvent=true;
 const expired=await request({type:'gear_autosell',args:{enabled:false}},'event-expiry-authority-01',version);
 assert.equal(expired.status,200);
 assert.equal(state!.account.eventCandyChargesById?.[candyId],remainingCandy,'unused candy survives the end of its event');
 assert.equal(state!.account.companionEssence??0,beforeExpiryEssence,'unused candy is never exchanged for Essence');

 // Every Gold movement uses the same exactly-once receipt and optimistic
 // version fence as equipment sales and event rewards.
 state={...state!,activity:null,character:{...state!.character!,gold:10000},bank:{...state!.bank,gold:2000}};
 const bankInitialTotal=state.character!.gold+(state.bank.gold??0);
 const bankVersion=version,bankCommits=commits;
 const [depositRace,withdrawRace]=await Promise.all([
  request({type:'bank_gold_deposit',args:{amount:1250}},'bank-deposit-race-a',bankVersion),
  request({type:'bank_gold_withdraw',args:{amount:850}},'bank-withdraw-race-b',bankVersion),
 ]);
 assert.deepEqual([depositRace.status,withdrawRace.status].sort((a,b)=>a-b),[200,409],'concurrent deposits/withdrawals cannot both save an old wallet revision');
 assert.equal(commits,bankCommits+1,'only one Gold movement commits under concurrent requests');
 assert.equal(state!.character!.gold+(state!.bank.gold??0),bankInitialTotal,'total Gold conserved across bank race');
 const firstBankCommand=depositRace.status===200?{type:'bank_gold_deposit',args:{amount:1250}}:{type:'bank_gold_withdraw',args:{amount:850}};
 const firstBankKey=depositRace.status===200?'bank-deposit-race-a':'bank-withdraw-race-b';
 const afterBankRace=commits;
 assert.equal((await request(firstBankCommand,firstBankKey,bankVersion)).status,200,'same bank receipt replays without a new charge');
 assert.equal(commits,afterBankRace,'bank receipt replay never duplicates Gold');
 const bankReject=await request({type:'bank_gold_deposit',args:{amount:100000}},'bank-insufficient-1',version);
 assert.equal(bankReject.status,400,'server refuses a bank deposit larger than carried Gold');
 assert.equal(commits,afterBankRace,'rejected bank transaction is not persisted');
 transportFailure=true;
 const failedBankVersion=version;
 assert.equal((await request({type:'bank_gold_deposit',args:{amount:500}},'bank-deposit-retry-1',failedBankVersion)).status,503,'lost bank receipt remains retriable');
 const bankCommitted=commits;
 const confirmedBankTotal=state!.character!.gold+(state!.bank.gold??0);
 assert.equal((await request({type:'bank_gold_deposit',args:{amount:500}},'bank-deposit-retry-1',failedBankVersion)).status,200,'retry reuses the original Gold deposit receipt');
 assert.equal(commits,bankCommitted,'retry cannot debit carried Gold twice');
 assert.equal(confirmedBankTotal,bankInitialTotal,'all online Gold movements conserve account value');
 // Gem refinements create dynamic Forge recipe ids. Their finished claims must
 // be accepted by the online contribution projection and delivered to Gem Pouch.
 const gemRecipe=gemRefineRecipeV1(gemRefineRecipeIdV1('stat_might',1))!;
 state={...state!,activity:null,character:{...state!.character!,level:100,gold:100000},
  skills:state!.skills.map(skill=>skill.skillId==='enchanting'?{...skill,level:100,xp:totalXpAtLevel(100)}:skill),
  inventory:{...state!.inventory,stacks:gemRecipe.inputs.map(input=>({...input}))},
  bank:{...state!.bank,stacks:[]}};
 const refineVersion=version;
 const refine=await request({type:'gem_refine',args:{familyId:'stat_might',grade:1}},'gem-refine-online-1',refineVersion);
 assert.equal(refine.status,200,'online gem refinement starts');
 const refinePayload=await refine.json(),gemJob=refinePayload.state.account.equipmentCraftingQueue.find((job:{recipeId:string})=>job.recipeId===gemRecipe.id);
 assert.ok(gemJob,'online gem refinement persists a Forge job');
 clock=gemJob.completesAtMs;
 const claim=await request({type:'craft_claim',args:{id:gemJob.id}},'gem-claim-online-1',version);
 assert.equal(claim.status,200,'online gem Forge claim settles');
 const claimPayload=await claim.json();
 assert.ok(claimPayload.state.account.gemPouch.stacks.some((stack:{itemId:string;quantity:number})=>stack.itemId===gemRecipe.output.itemId&&stack.quantity>=1),'online gem Forge claim delivers to Gem Pouch');
 // Legacy stored account quest data must create an entitlement only from the
 // server's trusted snapshot, before account-to-character normalization.
 const legacyBase=createCharacter(newGame(0),'STONECALLER','Legacy Returner');
 clock=Date.UTC(2026,10,14,7,20);
 state={...legacyBase,skills:legacyBase.skills.map(skill=>({...skill,xp:10000})),
  account:{...legacyBase.account,seasonalContractClaimIds:['DAILY_2026-11-13_0'],
   seasonalContractProgress:{daily:{key:'2026-11-14',counts:{gathering:12}}}}};
 const beforeLegacy=commits;
 const legacyOnline=await request({type:'seasonal',args:{period:'daily',id:'DAILY_2026-11-14_1'}},'online-legacy-seasonal-1',version);
 const legacyPayload=await legacyOnline.json();
 assert.equal(legacyOnline.status,200,'HTTP must preserve earned old quest before migration: '+JSON.stringify(legacyPayload).slice(0,320));
 assert.equal(commits,beforeLegacy+1,'Legacy claim commits once');
 assert.ok(legacyPayload.state.character.personalSeasonal.claimIds.includes('DAILY_2026-11-14_1'),'Grant is scoped to claiming character');
 assert.equal(legacyPayload.state.account.legacySeasonalGrantSnapshot?.ownerCharacterId,legacyPayload.state.character.id,'Legacy entitlement owner is authoritative');
 const duplicateLegacy=await request({type:'seasonal',args:{period:'daily',id:'DAILY_2026-11-14_1'}},'online-legacy-seasonal-2',version);
 assert.equal(duplicateLegacy.status,400,'Different request key cannot claim same entitlement again');
 assert.equal(commits,beforeLegacy+1,'Double claim does not commit');
 state={...legacyBase,skills:legacyBase.skills.map(skill=>({...skill,xp:10000})),
  account:{...legacyBase.account,seasonalContractProgress:{daily:{key:'2026-11-14',counts:{gathering:12}}}}};
 const forgedLegacy=await request({type:'seasonal',args:{period:'daily',id:'DAILY_2026-11-14_1'}},'online-legacy-no-history-1',version);
 assert.equal(forgedLegacy.status,400,'No old historical claims means no entitlement');
 assert.equal(commits,beforeLegacy+1,'Forged migration cannot commit');
 // Production 1.0.13 sends full settings with the expanded More menu IDs.
 state=createCharacter(newGame(clock),'IRONWARDEN','Shortcut Fixture');
 const beforeShortcut=commits;
 const selections=[['Guild','Quests','ResourceCodex','Party','Activity'],['Forge','Pets','Collections','Events','Dungeon'],['Quests','Dungeon','Companions','Guild','Settings']];
 for(const [index,quickNavDestinations] of selections.entries()){
  const response=await request({type:'settings',args:{settings:{...state.settings,quickNavDestinations}}},'shortcut-compat-'+index,version);
  const payload=await response.json();
  assert.equal(response.status,200,JSON.stringify(payload).slice(0,200));
  assert.deepEqual(payload.state.settings.quickNavDestinations,quickNavDestinations);
 }
 const rejectedShortcut=await request({type:'settings',args:{settings:{...state.settings,quickNavDestinations:['not_a_destination']}}},'shortcut-compat-invalid',version);
 assert.equal(rejectedShortcut.status,400);
 assert.equal(commits,beforeShortcut+3);
 // Chat line-count requests must not submit or validate unrelated legacy preferences.
 const chatFixture=createCharacter(newGame(clock),'IRONWARDEN','Chat Fixture');
 state={...chatFixture,settings:{...chatFixture.settings,chatDockLines:2,defaultWorldChat:99 as unknown as 1}};
 const beforeChat=commits;
 for(const lines of [1,3,2]){
  const response=await request({type:'chat_dock_lines',args:{lines}},'chat-lines-'+lines,version);
  const payload=await response.json();
  assert.equal(response.status,200,'Chat setting must save independently: '+JSON.stringify(payload).slice(0,200));
  assert.equal(payload.state.settings.chatDockLines,lines);
  assert.equal(payload.state.settings.autoJoinWorldChat,chatFixture.settings.autoJoinWorldChat);
  assert.equal(payload.state.character.gold,chatFixture.character!.gold);
 }
 assert.equal(commits,beforeChat+3);
 for(const [index,lines] of [0,4,1.5,'2',null].entries()){
  const response=await request({type:'chat_dock_lines',args:{lines}},'chat-invalid-'+index,version);
  assert.equal(response.status,400);
 }
 assert.equal((await request({type:'chat_dock_lines',args:{lines:1,gold:100}},'chat-injection-1',version)).status,400);
 assert.equal(commits,beforeChat+3,'Invalid chat preference requests cannot commit');
 // Shortcut changes must be accepted independently, including older valid orders.
 const shortcutFixture=createCharacter(newGame(clock),'IRONWARDEN','Shortcut Fixture');
 state={...shortcutFixture,settings:{...shortcutFixture.settings,defaultWorldChat:99 as unknown as 1}};
 const beforeShortcuts=commits;
 const shortcutChoices=[['Forge','Pets','Collections','Events','ResourceCodex'],['Quests','Dungeon','Companions','Guild','Settings'],['Guild','Quests','ResourceCodex','Party','Activity']];
 for(const [index,destinations] of shortcutChoices.entries()){
  const response=await request({type:'quick_nav_destinations',args:{destinations}},'quick-nav-'+index,version);
  const payload=await response.json();
  assert.equal(response.status,200,JSON.stringify(payload).slice(0,200));
  assert.deepEqual(payload.state.settings.quickNavDestinations,destinations);
  assert.equal(payload.state.settings.defaultWorldChat,99);
  assert.equal(payload.state.character.gold,shortcutFixture.character!.gold);
 }
 for(const [index,args] of [{},{destinations:[]},{destinations:['Guild','Guild','Party','Forge','Events']},{destinations:['Guild','Party','Forge','Events','Unknown']},{destinations:['Guild','Party','Forge','Events','Empty']},{destinations:shortcutChoices[0],gold:999}].entries()){
  assert.equal((await request({type:'quick_nav_destinations',args},'quick-nav-invalid-'+index,version)).status,400);
 }
 assert.equal(commits,beforeShortcuts+3,'Only valid shortcut selections commit');
 // Gameplay settings must also be isolated from unrelated legacy preferences.
 const gameplayFixture=createCharacter(newGame(clock),'IRONWARDEN','Preference Fixture');
 state={...gameplayFixture,settings:{...gameplayFixture.settings,defaultWorldChat:99 as unknown as 1,autoTravelQueuedActivities:false}};
 const beforePreferences=commits;
 for(const threshold of [20,60,80,40]){
  const response=await request({type:'gameplay_preferences',args:{autoEatThresholdPct:threshold}},'gameplay-threshold-'+threshold,version);
  const payload=await response.json();
  assert.equal(response.status,200,JSON.stringify(payload).slice(0,200));
  assert.equal(payload.state.settings.autoEatThresholdPct,threshold);
  assert.equal(payload.state.settings.stopCombatWhenOutOfFood,gameplayFixture.settings.stopCombatWhenOutOfFood);
 }
 const stop=await request({type:'gameplay_preferences',args:{stopCombatWhenOutOfFood:false}},'gameplay-stop-food',version);
 assert.equal(stop.status,200);assert.equal((await stop.json()).state.settings.stopCombatWhenOutOfFood,false);
 const denied=await request({type:'gameplay_preferences',args:{autoTravelQueuedActivities:true}},'gameplay-travel-denied',version);
 assert.equal(denied.status,400);
 assert.equal(commits,beforePreferences+5);
 for(const [index,args] of [{},{autoEatThresholdPct:21},{autoEatThresholdPct:'80'},{autoEatThresholdPct:null},{stopCombatWhenOutOfFood:1},{autoTravelQueuedActivities:'true'},{autoEatThresholdPct:20,gold:999}].entries()){
  assert.equal((await request({type:'gameplay_preferences',args},'gameplay-prefs-invalid-'+index,version)).status,400);
 }
 assert.equal(commits,beforePreferences+5,'Invalid preferences must not commit');
 state={...state,account:{...state.account,entitlements:{...state.account.entitlements,vip:true}}};
 const travel=await request({type:'gameplay_preferences',args:{autoTravelQueuedActivities:true}},'gameplay-travel-allowed',version);
 assert.equal(travel.status,200);assert.equal((await travel.json()).state.settings.autoTravelQueuedActivities,true);
 const reset=await request({type:'gameplay_preferences',args:{autoEatThresholdPct:40,stopCombatWhenOutOfFood:true,autoTravelQueuedActivities:false}},'gameplay-prefs-reset',version);
 assert.equal(reset.status,200);
 const resetSettings=(await reset.json()).state.settings;
 assert.equal(resetSettings.autoEatThresholdPct,40);assert.equal(resetSettings.stopCombatWhenOutOfFood,true);assert.equal(resetSettings.autoTravelQueuedActivities,false);
 assert.equal(commits,beforePreferences+7);
 // All synced settings use one narrow authenticated patch command; legacy malformed
 // inventory/chat values cannot block unrelated settings or be silently replaced.
 const patchFixture=createCharacter(newGame(clock),'IRONWARDEN','Settings Fixture');
 state={...patchFixture,settings:{...patchFixture.settings,defaultWorldChat:99 as unknown as 1}};
 const beforePatches=commits;
 const patches=[{language:'nl'},{uiTheme:'ember'},{numberMode:'exact'},{reduceMotion:true},{textScale:1.15},{autoEatThresholdPct:80},{stopCombatWhenOutOfFood:false},{autoTravelQueuedActivities:false},{autoJoinWorldChat:false},{defaultWorldChat:2},{defaultWorldChat:5},{chatDockLines:3},{chatEmoteTrayIds:['male_01','male_02','male_03','male_04','male_05']},{quickNavDestinations:['Forge','Pets','Collections','Events','ResourceCodex']}];
 for(const [index,patch] of patches.entries()){
  const before:GameState['settings']=structuredClone(state.settings);
  const response=await request({type:'settings_patch',args:{patch}},'settings-patch-'+index,version);
  const payload=await response.json();
  assert.equal(response.status,200,JSON.stringify(payload).slice(0,200));
  assert.deepEqual(payload.state.settings,{...before,...patch});
  assert.equal(payload.state.character.gold,patchFixture.character!.gold);
 }
 for(const [index,patch] of [{},{gold:100},{favoriteItemIds:[]},{language:'xx'},{reduceMotion:'true'},{autoEatThresholdPct:99},{autoTravelQueuedActivities:true},{chatDockLines:4},{chatEmoteTrayIds:['fake']},{chatEmoteTrayIds:Array(5).fill('male_01')},{chatEmoteTrayIds:null},{lockedItemIds:[]},{defaultWorldChat:99},{defaultWorldChat:6},{textScale:1.2},{quickNavDestinations:['Guild']}].entries()){
  assert.equal((await request({type:'settings_patch',args:{patch}},'settings-patch-invalid-'+index,version)).status,400);
 }
 assert.equal(commits,beforePatches+patches.length,'Invalid/unauthorized preferences cannot commit');
 console.log('PASS authenticated gameplay HTTP, input authority, Admin QA authorization, canonical replay, stale version, lost-response recovery and aggregate command telemetry');
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
