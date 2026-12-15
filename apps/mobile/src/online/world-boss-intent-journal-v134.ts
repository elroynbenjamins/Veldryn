/** Device-local intent journal. Stores only identifiers and quantities, never
 * tokens, balances, rewards or game saves. Server idempotency is authoritative.
 * One unresolved mutation per account/endpoint; no automatic sending. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {WorldBossCampDonationV127} from '../components/WorldBossWarCampPanelV127';
import type {PremiumBuyCommandV129} from '../components/WorldBossRewardsPanelsV129';
import type {GatheringMoveV130} from '../components/WorldBossGatheringCollectionPanelV130';
import type {SigilBuyV133} from './world-boss-sigil-decode-v133';
export type WorldBossIntentV134=
 |({action:'donate_points'}&WorldBossCampDonationV127)
 |({action:'buy_premium_set'}&PremiumBuyCommandV129)
 |({action:'buy'}&SigilBuyV133)
 |{action:'attack';eventId:string;requestId:string;characterIds:readonly string[]}
 |{action:'open_chest';eventId:string;sourceKey:string}
 |({action:'gathering_equip'}&GatheringMoveV130);
export interface WorldBossPendingIntentV134{version:134;accountId:string;endpoint:string;createdAtMs:number;intent:WorldBossIntentV134;}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EVENT=/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const REQUEST=/^[A-Za-z0-9][A-Za-z0-9:._-]{7,127}$/;
const TOKEN=/^[A-Za-z0-9][A-Za-z0-9:._-]{0,199}$/;
const fail=(s:string):never=>{throw Error('world_boss_journal_'+s);};
const matches=(pattern:RegExp,x:unknown):x is string=>typeof x==='string'&&pattern.test(x);
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const exact=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(x,k));
const oneOf=(x:unknown,values:readonly string[]):x is string=>typeof x==='string'&&values.includes(x);
export function validateWorldBossIntentV134(x:unknown):WorldBossIntentV134{
 if(!object(x)||typeof x.action!=='string')return fail('invalid_intent');
 const request=matches(REQUEST,x.requestId),event=matches(EVENT,x.eventId);
 switch(x.action){
  case 'donate_points':if(exact(x,['action','eventId','requestId','track','itemId','quantity'])&&event&&request&&oneOf(x.track,['fortifications','fieldProvisions','siegecraft'])&&matches(TOKEN,x.itemId)&&typeof x.quantity==='number'&&Number.isSafeInteger(x.quantity)&&x.quantity>=1&&x.quantity<=1000000)break;return fail('invalid_intent');
  case 'buy_premium_set':if(exact(x,['action','requestId','setId'])&&request&&matches(TOKEN,x.setId))break;return fail('invalid_intent');
  case 'buy':if(exact(x,['action','eventId','requestId','itemId','optionId'])&&event&&request&&matches(TOKEN,x.itemId)&&matches(TOKEN,x.optionId))break;return fail('invalid_intent');
  case 'attack':if(exact(x,['action','eventId','requestId','characterIds'])&&event&&request&&Array.isArray(x.characterIds)&&x.characterIds.length>=1&&x.characterIds.length<=3&&x.characterIds.every(c=>matches(UUID,c))&&new Set(x.characterIds).size===x.characterIds.length)break;return fail('invalid_intent');
  case 'open_chest':if(exact(x,['action','eventId','sourceKey'])&&event&&matches(TOKEN,x.sourceKey))break;return fail('invalid_intent');
  case 'gathering_equip':if(exact(x,['action','requestId','characterId','skill','slot','instanceId'])&&request&&matches(UUID,x.characterId)&&oneOf(x.skill,['woodcutting','mining','fishing'])&&oneOf(x.slot,['helmet','chest','gloves','legs','boots','weapon','offhand','cape','amulet','ring'])&&(x.instanceId===null||matches(/^wbgear:[a-z0-9:_-]{1,180}$/,x.instanceId)))break;return fail('invalid_intent');
  default:return fail('invalid_intent');
 }
 return x as unknown as WorldBossIntentV134;
}
const stable=(x:WorldBossIntentV134)=>JSON.stringify(Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))));
const locks=new Set<string>();
const erasedAccounts=new Set<string>();
const erasingAccounts=new Set<string>();
const accountPrefix=(accountId:string)=>'veldryn:wb-intent-v134:'+accountId+':';
/** Host-only local cleanup after CONFIRMED permanent account erasure, not a
 * deletion request, logout or network error. No server deletion is performed.
 * Do not discard an unresolved intent while its original account still exists. */
export async function clearErasedWorldBossIntentsV143(accountId:string){
 if(!UUID.test(accountId))return fail('invalid_account');
 const prefix=accountPrefix(accountId);
 if(erasingAccounts.has(accountId)||[...locks].some(k=>k.startsWith(prefix)))return fail('busy');
 erasingAccounts.add(accountId);erasedAccounts.add(accountId);
 try{
  const keys=(await AsyncStorage.getAllKeys()).filter(k=>k.startsWith(prefix));
  if(keys.length)await AsyncStorage.multiRemove(keys);
 }finally{erasingAccounts.delete(accountId);}
}
export function createWorldBossIntentJournalV134(accountId:string,endpoint:string){
 if(!UUID.test(accountId))return fail('invalid_account');
 // Scope by server and account, so a staging intent cannot go to production.
 const key=accountPrefix(accountId)+encodeURIComponent(endpoint);
 const read=async():Promise<WorldBossPendingIntentV134|null>=>{
  if(erasedAccounts.has(accountId))return fail('account_erased');
  const raw=await AsyncStorage.getItem(key);if(raw===null)return null;
  let row:unknown;try{row=JSON.parse(raw);}catch{return fail('invalid_record');}
  if(!object(row)||row.version!==134||row.accountId!==accountId||row.endpoint!==endpoint||typeof row.createdAtMs!=='number'||!Number.isSafeInteger(row.createdAtMs)||row.createdAtMs<0)return fail('invalid_record');
  return {...row,intent:validateWorldBossIntentV134(row.intent)} as WorldBossPendingIntentV134;
 };
 return {read,async execute<T>(intent:WorldBossIntentV134,send:()=>Promise<T>,definitiveRejection:(e:unknown)=>boolean){
  validateWorldBossIntentV134(intent);
  if(erasedAccounts.has(accountId)||erasingAccounts.has(accountId))return fail('account_erased');
  if(locks.has(key))return fail('busy');
  locks.add(key);
  try{
   const previous=await read();
   if(previous&&stable(previous.intent)!==stable(intent))return fail('recovery_required');
   if(!previous)await AsyncStorage.setItem(key,JSON.stringify({version:134,accountId,endpoint,createdAtMs:Date.now(),intent}));
   let result:T;
   try{result=await send();}
   catch(e){
    // Only an explicitly verified terminal rejection can clear a record.
    // Unknown server/storage/network errors, timeouts and decode failures
    // retain it. Never clear a potentially committed mutation on a guess.
    if(definitiveRejection(e))await AsyncStorage.removeItem(key);
    throw e;
   }
   await AsyncStorage.removeItem(key);
   return result;
  }finally{locks.delete(key);}
 }};
}
