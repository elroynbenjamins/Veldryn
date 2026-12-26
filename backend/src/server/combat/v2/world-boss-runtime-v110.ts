/**
 * World Boss — the assembled runtime: Postgres store, live roster source,
 * shared-engine fight, chests, World Sigil shop and rankings behind one
 * request handler.
 *
 *   const runtime=createWorldBossRuntimeV110({enabled,pg,chestSecret,roster,characterIds,...});
 *   const reply=await runtime.handle({accountId: <from the verified session>},requestBody);
 *
 * `enabled` must be passed as true by the caller; the account ID must come
 * from the verified session, never from the request body. The save-reading
 * ports (roster, tonic, supplies, reward delivery) are injected because they
 * read the account save; `online/world-boss-live-v112` supplies them.
 */
import type {WorldBossBoardViewV108} from './world-boss-rankings-v108';
import {projectWorldBossPublicBoardV114,WORLD_BOSS_PUBLIC_RANK_LIMIT_V114,type WorldBossPublicBoardV114} from './world-boss-public-rankings-v114';
import {openWorldBossChestV108,worldBossDamageChestRollV108} from './world-boss-chest-opening-v108';
import {isWorldBossTonicV112,worldBossCombatPortsV112,type WorldBossRosterSourceV112} from './world-boss-fight-v112';
import {attackWorldBossV109,buyWorldSigilItemV109,donateWorldBossSuppliesV109,openWorldBossChestV109,worldBossEarlierEventV109,worldBossOverviewV109,
 worldBossRankingsV109,worldBossReplayV109,type WorldBossEarlierEventV109,type WorldBossOverviewV109,type WorldBossCampTrackV109,type WorldBossPortsV109,type WorldBossPersonalSetupV113} from './world-boss-service-v109';
import {createWorldBossStorePgV110,type WorldBossDeliveryPortV112,type WorldBossEnterPortV112,type WorldBossPartyStoreV112,type WorldBossPgV110,
 type WorldBossStorePgV110,type WorldBossSuppliesPortV110,type WorldBossTonicPortV112,type WorldBossPersonalPortV113} from './world-boss-store-pg-v110';

export interface WorldBossRuntimeConfigV110{
 /** The release switch. Anything but `true` refuses to build the runtime. */
 readonly enabled:boolean;
 readonly pg:WorldBossPgV110;
 /** 32 secret bytes that decide chest rolls and loot. Never sent to a client; never changed during an event. */
 readonly chestSecret:Uint8Array;
 readonly nowMs?:()=>number;
 readonly seed?:()=>string;
 /** Where fighting characters come from, built on the store's frozen-party table. */
 readonly roster:(parties:WorldBossPartyStoreV112)=>WorldBossRosterSourceV112;
 /** EVERY character the account owns, in a stable order. An attempt always fights all of them. */
 /** The party for this account. `wanted` is the request's own choice of characters, unverified: the source decides. */
 readonly characterIds:(accountId:string,wanted?:unknown)=>Promise<readonly string[]>;
 /** What the screen shows before an attempt: the party with its companions, and the tonics the account holds. */
 readonly preparation?:(accountId:string,eventId:string,wanted?:unknown)=>Promise<unknown>;
 readonly supplies?:WorldBossSuppliesPortV110;
 readonly spendTonic?:WorldBossTonicPortV112;
 readonly reservePersonal?:WorldBossPersonalPortV113;
 /** Asked at the start of every transaction, see `WorldBossEnterPortV112`. */
 readonly enter?:WorldBossEnterPortV112;
 /** Puts chest loot and shop purchases into the account save. Without it rewards stay queued. */
 readonly deliver?:WorldBossDeliveryPortV112;
 /** Name shown on the rankings. */
 readonly displayName?:(accountId:string)=>Promise<string>;
 readonly collectionOnlyShop?:boolean;
 readonly publicRankings?:(accountId:string,board:WorldBossBoardViewV108)=>Promise<WorldBossPublicBoardV114>;
}
/** Part of every screen reply: what is left from earlier events, rewards that have not reached the save yet, and how many did while answering. */
export interface WorldBossLeftoversV112{readonly earlier:readonly WorldBossEarlierEventV109[];readonly waitingRewards:number;readonly deliveredRewards:number;}
/** The World Boss screen: the running event, or `eventId:null` between events. */
export type WorldBossViewV112=(WorldBossOverviewV109&WorldBossLeftoversV112&{readonly preparation:unknown})|(WorldBossLeftoversV112&{readonly eventId:null;readonly walletBalance:number});
/** Chests opened by one request at most: everything one event can hold. */
const MAX_CHESTS_PER_REQUEST=6;
export type WorldBossReplyV110={readonly ok:true;readonly data:unknown}|{readonly ok:false;readonly code:string};
/** Who asks, decided by the server: the verified account, and whether the gate lets it test without the attempt limit. */
export interface WorldBossPrincipalV112{readonly accountId:string;readonly unlimitedAttempts?:boolean;}
export interface WorldBossRuntimeV110{
 readonly store:WorldBossStorePgV110;
 readonly ports:WorldBossPortsV109;
 /** One request of one authenticated account. Rule violations come back as `{ok:false,code}`; anything else throws. */
 handle(principal:WorldBossPrincipalV112,body:unknown):Promise<WorldBossReplyV110>;
}
/** What the `enter` port throws when the account may not act any more. */
export const WORLD_BOSS_TEST_OVER_V112='world_boss_v112_test_over' as const;
const fail=(code:string):never=>{throw Error('world_boss_v110_'+code);};
const serverSeed=():string=>{
 const crypto=(globalThis as {crypto?:{getRandomValues(bytes:Uint8Array):Uint8Array}}).crypto;
 if(!crypto||typeof crypto.getRandomValues!=='function')return fail('no_secure_entropy');
 return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
};
const text=(v:unknown)=>typeof v==='string'?v:'';

function personalSetupV113(value:unknown):WorldBossPersonalSetupV113|undefined{
 if(value===undefined)return undefined;
 if(!value||typeof value!=='object'||Array.isArray(value))return fail('invalid_personal_setup');
 const raw=value as Record<string,unknown>,fighters=raw.fighters;
 if(raw.schema!=='wb_personal_v113'||Object.keys(raw).length!==2||!Array.isArray(fighters)||fighters.length<2||fighters.length>3)return fail('invalid_personal_setup');
 const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9:_-]{0,127}$/.test(v);
 const parsed=fighters.map(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==4||!id(row.characterId)||!id(row.companionId)||
   (row.loadoutId!==null&&!id(row.loadoutId))||(row.tonicItemId!==null&&!isWorldBossTonicV112(row.tonicItemId)))return fail('invalid_personal_setup');
  return {characterId:row.characterId,companionId:row.companionId,loadoutId:row.loadoutId as string|null,tonicItemId:row.tonicItemId as string|null};
 });
 if(new Set(parsed.map(f=>f.characterId)).size!==parsed.length||new Set(parsed.map(f=>f.companionId)).size!==parsed.length)return fail('invalid_personal_setup');
 return {schema:'wb_personal_v113',fighters:parsed};
}

export function createWorldBossRuntimeV110(config:WorldBossRuntimeConfigV110):WorldBossRuntimeV110{
 if(!config||config.enabled!==true)fail('disabled');
 if(!(config.chestSecret instanceof Uint8Array)||config.chestSecret.length!==32)fail('invalid_chest_secret');
 if(typeof config.roster!=='function'||typeof config.characterIds!=='function')fail('roster_required');
 const secret=config.chestSecret,nowMs=config.nowMs??(()=>Date.now());
 const store=createWorldBossStorePgV110(config.pg,{supplies:config.supplies,spendTonic:config.spendTonic,reservePersonal:config.reservePersonal,enter:config.enter});
 const combat=worldBossCombatPortsV112(config.roster(store.rosters));
 const ports:WorldBossPortsV109={store,collectionOnlyShop:config.collectionOnlyShop===true,nowMs,seed:config.seed??serverSeed,freezeRoster:combat.freezeRoster,fight:combat.fight,
  chestRoll:worldBossDamageChestRollV108(secret),
  openChest:({sourceKey,bossId,kind,ownedSlots})=>{
   const opened=openWorldBossChestV108({secret,sourceKey,bossId,kind,ownedSlots:ownedSlots as never});
   return {resources:opened.resources,gear:opened.gear};
  },
  displayName:config.displayName??(async()=>'Adventurer')};
 /** Rewards reach the save right after the command that earned them; a failure leaves them queued for the next visit. */
 const deliver=async(accountId:string):Promise<number>=>{
  if(!config.deliver)return 0;
  // The command that earned the reward has already been saved: a delivery problem must not turn its answer into an error.
  try{return await store.deliverGrants(accountId,config.deliver);}
  catch(error){console.error('world_boss_delivery_failed',error instanceof Error?error.message:String(error));return 0;}
 };
 /** Everything the screen shows. Waiting rewards are handed over first, so they arrive whether or not an event is running. */
 const view=async({accountId,unlimitedAttempts}:WorldBossPrincipalV112,wanted:unknown,shown?:string):Promise<WorldBossViewV112>=>{
  const deliveredRewards=await deliver(accountId);
  const eventId=shown||await store.currentEventId(nowMs());
  const overview=eventId?await worldBossOverviewV109(ports,{accountId,eventId,unlimitedAttempts}):null;
  const earlier:WorldBossEarlierEventV109[]=[];
  for(const id of await store.earlierEventIds(accountId,eventId,nowMs())){
   const left=await worldBossEarlierEventV109(ports,{accountId,eventId:id});
   if(left)earlier.push(left);
  }
  const leftovers={earlier,waitingRewards:await store.waitingGrants(accountId),deliveredRewards};
  if(!overview)return {eventId:null,walletBalance:await store.walletBalance(accountId),...leftovers};
  return {...overview,...leftovers,preparation:config.preparation?await config.preparation(accountId,overview.eventId,wanted):null};
 };
 /** The refreshed screen that travels with the answer to a command. The command is already saved: a failed read only means the app asks again. */
 const after=async(who:WorldBossPrincipalV112,wanted:unknown):Promise<WorldBossViewV112|null>=>{
  try{return await view(who,wanted);}
  catch(error){console.error('world_boss_view_failed',error instanceof Error?error.message:String(error));return null;}
 };
 const dispatch=async(who:WorldBossPrincipalV112,body:Record<string,unknown>):Promise<unknown>=>{
  const {accountId}=who;
  const asked=text(body.eventId);
  if(body.action==='overview')return view(who,body.partyIds,asked);
  const eventId=asked||await store.currentEventId(nowMs());
  if(!eventId){await deliver(accountId);return fail('no_event');}
  const scope={accountId,eventId};
  switch(body.action){
   case 'attack':{
    const tonicItemId=body.tonicItemId===undefined||body.tonicItemId===null||body.tonicItemId===''?null:body.tonicItemId;
    if(tonicItemId!==null&&!isWorldBossTonicV112(tonicItemId))fail('invalid_tonic');
    // The account's own characters fight. A request may name which of them (`partyIds`) when the account has more
    // than a party holds; the roster source checks every one against the save and falls back to the default party.
    const personalSetup=personalSetupV113(body.personalSetup);
    if(personalSetup&&tonicItemId!==null)fail('invalid_personal_setup');
    const characterIds=personalSetup?personalSetup.fighters.map(f=>f.characterId):await config.characterIds(accountId,body.partyIds);
    const settled=await attackWorldBossV109(ports,{...scope,requestId:text(body.requestId),characterIds:[...characterIds],tonicItemId:tonicItemId as string|null,...(personalSetup?{personalSetup}:{}),
     unlimitedAttempts:who.unlimitedAttempts});
    // The recorded fight and the new standing travel with the receipt, so one attack is one request.
    const next=await after(who,body.partyIds);
    const replay=await worldBossReplayV109(ports,{...scope,ordinal:settled.receipt.ordinal}).catch(()=>null);
    return {...settled,replay,view:next};
   }
   case 'donate':{
    const given=await donateWorldBossSuppliesV109(ports,{...scope,requestId:text(body.requestId),track:body.track as WorldBossCampTrackV109});
    return {...given,view:await after(who,body.partyIds)};
   }
   case 'open_chest':{
    // `sourceKeys` opens several chests of one event; each is its own transaction, so a failure keeps what was opened before it.
    const keys=body.sourceKeys===undefined?[text(body.sourceKey)]:Array.isArray(body.sourceKeys)?body.sourceKeys.map(text):[];
    if(!keys.length||keys.length>MAX_CHESTS_PER_REQUEST||new Set(keys).size!==keys.length)fail('invalid_request');
    const opened:Awaited<ReturnType<typeof openWorldBossChestV109>>[]=[];
    for(const sourceKey of keys){
     try{opened.push(await openWorldBossChestV109(ports,{...scope,sourceKey}));}
     catch(error){
      if(!opened.length)throw error;
      console.error('world_boss_chest_batch_stopped',error instanceof Error?error.message:String(error));break;
     }
    }
    const next=await after(who,body.partyIds);
    return {receipt:opened[0].receipt,repeated:opened[0].repeated,receipts:opened.map(row=>row.receipt),delivered:next!==null&&next.waitingRewards===0,view:next};
   }
   case 'buy':{
    const bought=await buyWorldSigilItemV109(ports,{...scope,requestId:text(body.requestId),itemId:text(body.itemId),
     optionId:typeof body.optionId==='string'?body.optionId:null});
    const next=await after(who,body.partyIds);
    return {...bought,delivered:next!==null&&next.waitingRewards===0,view:next};
   }
   case 'rankings':{
    const requested=typeof body.limit==='number'?body.limit:undefined;
    const limit=body.presentation==='wb_public_ranks_v114'?Math.min(requested??WORLD_BOSS_PUBLIC_RANK_LIMIT_V114,WORLD_BOSS_PUBLIC_RANK_LIMIT_V114):requested;
    const ranked=await worldBossRankingsV109(ports,{...scope,board:body.board as 'damage'|'season',limit});
    if(body.presentation!=='wb_public_ranks_v114')return ranked;
    return config.publicRankings?config.publicRankings(who.accountId,ranked):projectWorldBossPublicBoardV114(ranked,[]);
   }
   case 'replay':return worldBossReplayV109(ports,{...scope,ordinal:body.ordinal as number});
   default:return fail('unknown_action');
  }
 };
 return {store,ports,
  async handle(principal,body){
   try{
    if(!principal||typeof principal.accountId!=='string'||!body||typeof body!=='object'||Array.isArray(body))fail('invalid_request');
    return {ok:true,data:await dispatch({accountId:principal.accountId,unlimitedAttempts:principal.unlimitedAttempts===true},body as Record<string,unknown>)};
   }catch(error){
    // The test of this account ended while the request was on its way: the same answer as a closed mode.
    if(error instanceof Error&&error.message===WORLD_BOSS_TEST_OVER_V112)return {ok:false,code:'feature_disabled'};
    // Rule violations are answers; storage and engine faults are not, and must surface to the caller's error handling.
    if(error instanceof Error&&/^(world_boss_(rankings_)?v10[89]|world_boss_v11[02]|world_sigil_shop_v108)_[a-z0-9_]+$/.test(error.message))return {ok:false,code:error.message};
    throw error;
   }
  }};
}
