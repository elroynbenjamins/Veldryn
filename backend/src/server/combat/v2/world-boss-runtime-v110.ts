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
import {openWorldBossChestV108,worldBossDamageChestRollV108} from './world-boss-chest-opening-v108';
import {isWorldBossTonicV112,worldBossCombatPortsV112,type WorldBossRosterSourceV112} from './world-boss-fight-v112';
import {attackWorldBossV109,buyWorldSigilItemV109,donateWorldBossSuppliesV109,openWorldBossChestV109,worldBossOverviewV109,
 worldBossRankingsV109,worldBossReplayV109,type WorldBossCampTrackV109,type WorldBossPortsV109} from './world-boss-service-v109';
import {createWorldBossStorePgV110,type WorldBossDeliveryPortV112,type WorldBossPartyStoreV112,type WorldBossPgV110,
 type WorldBossStorePgV110,type WorldBossSuppliesPortV110,type WorldBossTonicPortV112} from './world-boss-store-pg-v110';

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
 /** Puts chest loot and shop purchases into the account save. Without it rewards stay queued. */
 readonly deliver?:WorldBossDeliveryPortV112;
 /** Name shown on the rankings. */
 readonly displayName?:(accountId:string)=>Promise<string>;
}
export type WorldBossReplyV110={readonly ok:true;readonly data:unknown}|{readonly ok:false;readonly code:string};
export interface WorldBossRuntimeV110{
 readonly store:WorldBossStorePgV110;
 readonly ports:WorldBossPortsV109;
 /** One request of one authenticated account. Rule violations come back as `{ok:false,code}`; anything else throws. */
 handle(principal:{accountId:string},body:unknown):Promise<WorldBossReplyV110>;
}
const fail=(code:string):never=>{throw Error('world_boss_v110_'+code);};
const serverSeed=():string=>{
 const crypto=(globalThis as {crypto?:{getRandomValues(bytes:Uint8Array):Uint8Array}}).crypto;
 if(!crypto||typeof crypto.getRandomValues!=='function')return fail('no_secure_entropy');
 return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
};
const text=(v:unknown)=>typeof v==='string'?v:'';

export function createWorldBossRuntimeV110(config:WorldBossRuntimeConfigV110):WorldBossRuntimeV110{
 if(!config||config.enabled!==true)fail('disabled');
 if(!(config.chestSecret instanceof Uint8Array)||config.chestSecret.length!==32)fail('invalid_chest_secret');
 if(typeof config.roster!=='function'||typeof config.characterIds!=='function')fail('roster_required');
 const secret=config.chestSecret,nowMs=config.nowMs??(()=>Date.now());
 const store=createWorldBossStorePgV110(config.pg,{supplies:config.supplies,spendTonic:config.spendTonic});
 const combat=worldBossCombatPortsV112(config.roster(store.rosters));
 const ports:WorldBossPortsV109={store,nowMs,seed:config.seed??serverSeed,freezeRoster:combat.freezeRoster,fight:combat.fight,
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
 const dispatch=async(accountId:string,body:Record<string,unknown>):Promise<unknown>=>{
  const eventId=text(body.eventId)||await store.currentEventId(nowMs())||fail('no_event');
  const scope={accountId,eventId};
  switch(body.action){
   case 'overview':{
    const overview=await worldBossOverviewV109(ports,scope);
    await deliver(accountId);
    return {...overview,preparation:config.preparation?await config.preparation(accountId,eventId,body.partyIds):null};
   }
   case 'attack':{
    const tonicItemId=body.tonicItemId===undefined||body.tonicItemId===null||body.tonicItemId===''?null:body.tonicItemId;
    if(tonicItemId!==null&&!isWorldBossTonicV112(tonicItemId))fail('invalid_tonic');
    // The account's own characters fight. A request may name which of them (`partyIds`) when the account has more
    // than a party holds; the roster source checks every one against the save and falls back to the default party.
    const characterIds=await config.characterIds(accountId,body.partyIds);
    return attackWorldBossV109(ports,{...scope,requestId:text(body.requestId),characterIds:[...characterIds],tonicItemId:tonicItemId as string|null});
   }
   case 'donate':return donateWorldBossSuppliesV109(ports,{...scope,requestId:text(body.requestId),track:body.track as WorldBossCampTrackV109});
   case 'open_chest':{
    const opened=await openWorldBossChestV109(ports,{...scope,sourceKey:text(body.sourceKey)});
    return {...opened,delivered:await deliver(accountId)>0||opened.repeated};
   }
   case 'buy':{
    const bought=await buyWorldSigilItemV109(ports,{...scope,requestId:text(body.requestId),itemId:text(body.itemId),
     optionId:typeof body.optionId==='string'?body.optionId:null});
    return {...bought,delivered:await deliver(accountId)>0||bought.repeated};
   }
   case 'rankings':return worldBossRankingsV109(ports,{...scope,board:body.board as 'damage'|'season',
    limit:typeof body.limit==='number'?body.limit:undefined});
   case 'replay':return worldBossReplayV109(ports,{...scope,ordinal:body.ordinal as number});
   default:return fail('unknown_action');
  }
 };
 return {store,ports,
  async handle(principal,body){
   try{
    if(!principal||typeof principal.accountId!=='string'||!body||typeof body!=='object'||Array.isArray(body))fail('invalid_request');
    return {ok:true,data:await dispatch(principal.accountId,body as Record<string,unknown>)};
   }catch(error){
    // Rule violations are answers; storage and engine faults are not, and must surface to the caller's error handling.
    if(error instanceof Error&&/^(world_boss_(rankings_)?v10[89]|world_boss_v11[02]|world_sigil_shop_v108)_[a-z0-9_]+$/.test(error.message))return {ok:false,code:error.message};
    throw error;
   }
  }};
}
