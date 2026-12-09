/** Unmounted review-only adapter for the existing authoritative gameplay
 * commit RPC. A reward policy must explicitly authorize the exact frozen
 * encounter; no reward amount or outcome is accepted from a public client.
 * This is not a new economy or a production payout schedule. */
import {createHash} from 'node:crypto';
import {applyCatalogChoiceRewardV2,validateCatalogChoiceEvidenceV2,type CatalogChoiceEvidenceV2} from './choice-loadout-catalog-rewards';
import {routeRewards} from '../../apps/mobile/src/core/game';
import {awardClassSkillXp} from '../../apps/mobile/src/core/class-skills';
import {characterLevelFromXp} from '../../apps/mobile/src/core/progression';
import {withServerCommerceEntitlements} from '../../apps/mobile/src/core/account-entitlements';
import {itemDef} from '../../apps/mobile/src/content/items';
import type {GameState,ItemStack,RewardBundle} from '../../apps/mobile/src/core/types';
import type {CombatV2RewardSqlTransaction} from '../src/server/combat/v2/solo-reward-transactional-store';
import {enemyV2SnapshotDigest as digest} from '../src/server/combat/v2/enemy-engine-authority';
const fail=(code:string):never=>{throw Error('choice_reward_commit_'+code);};
const safe=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const cap=1_000_000;
const bounded=(n:unknown):n is number=>safe(n)&&n<=cap;
export type FrozenChoiceRewardQuoteV2={policyId:string;characterXp:number;classXp:number;gold:number;items:ItemStack[];catalog?:CatalogChoiceEvidenceV2};
export function validateChoiceRewardQuoteV2(q:FrozenChoiceRewardQuoteV2){
 if(!q||!/^[A-Za-z0-9_-]{1,100}$/.test(q.policyId)||!bounded(q.characterXp)||!bounded(q.classXp)||!bounded(q.gold)||!Array.isArray(q.items)||q.items.length>16||
  !Object.keys(q).every(k=>['policyId','characterXp','classXp','gold','items','catalog'].includes(k))||
  q.items.some(x=>!x||!Object.keys(x).every(k=>['itemId','quantity'].includes(k))||!bounded(x.quantity)||x.quantity===0||!(q.catalog?['material','food','gem','quest'].includes(itemDef(x.itemId).type):itemDef(x.itemId).type==='material'))||
  new Set(q.items.map(x=>x.itemId)).size!==q.items.length||q.characterXp+q.classXp+q.gold+q.items.length===0)return fail('quote');
 if(q.catalog)validateCatalogChoiceEvidenceV2(q);
 return q;
}
type Scope={accountId:string;characterId:string;reservationId:string};
type GameRow={character_id:string;revision:string;state:GameState;now_ms:string};
const numeric=(s:string)=>{const n=Number(s);if(!/^(0|[1-9][0-9]*)$/.test(s)||!safe(n))return fail('numeric');return n;};
export type ChoiceRewardCommitProofV2={requestId:string;requestHash:string;quoteDigest:string;gameRevision:number;gold:number;characterXp:number;classSkillXp:{skillId:string;xp:number}[];items:ItemStack[];eventDrops?:RewardBundle['eventDrops'];eventDiscoveries?:RewardBundle['eventDiscoveries'];supplyConsumedSeconds?:number;};
export async function commitFrozenChoiceRewardReviewV2(tx:CombatV2RewardSqlTransaction,scope:Scope,snapshotDigest:string,outcomeDigest:string,quote:FrozenChoiceRewardQuoteV2,reviewOnly=false):Promise<ChoiceRewardCommitProofV2>{
 if(reviewOnly!==true||process.env.NODE_ENV==='production')return fail('disabled');
 validateChoiceRewardQuoteV2(quote);
 if(![snapshotDigest,outcomeDigest].every(d=>/^[0-9a-f]{64}$/.test(d)))return fail('digest');
 // The ledger already holds the account advisory/character locks. Fetch the
 // CURRENT save, not the pre-combat copy. Never overwrite another character's
 // current inventory or restore old equipment and progression.
 const g=await tx.query<GameRow>("select character_id::text,revision::text,state,floor(extract(epoch from transaction_timestamp())*1000)::bigint::text as now_ms from public.online_game_states where account_id=$1::uuid for update",[scope.accountId]);
 const row=g.rows[0],state=row?.state,c=state?.character;
 if(g.rows.length!==1||!c||row.character_id!==scope.characterId||c.id!==scope.characterId||state.activity||c.classTraining||!safe(c.gold)||!safe(c.xp))return fail('active_idle_character_required');
 const version=numeric(row.revision),now=numeric(row.now_ms);
 const wallet=await tx.query<{gold:string}>('select gold::text from public.character_wallets where character_id=$1::uuid for update',[scope.characterId]);
 if(wallet.rows.length!==1||numeric(wallet.rows[0].gold)!==c.gold)return fail('wallet_mismatch');
 const ent=await tx.query<{vip:boolean;vip_plus:boolean;supporter:boolean}>('select vip,vip_plus,supporter from private.commerce_entitlements_v1($1::uuid)',[scope.accountId]);
 const e=ent.rows[0];if(ent.rows.length!==1||!e||[e.vip,e.vip_plus,e.supporter].some(v=>typeof v!=='boolean'))return fail('entitlements');
 if(state.overflow.stacks.length&&(!safe(state.overflow.expiresAtMs)||state.overflow.expiresAtMs<=now))return fail('expired_overflow');
 const authoritative=withServerCommerceEntitlements(structuredClone(state),{vip:e.vip,vipPlus:e.vip_plus,supporter:e.supporter,supporterExpiresAt:null});
 const earned=quote.catalog?applyCatalogChoiceRewardV2(authoritative,quote):{state:authoritative,characterXp:quote.characterXp,classXp:quote.classXp,gold:quote.gold,items:quote.items,eventDrops:[],eventDiscoveries:[],supplyConsumedSeconds:0};
 const xp=c.xp+earned.characterXp,gold=c.gold+earned.gold;
 if(!safe(xp)||!safe(gold)||!safe(version+1))return fail('overflow');
 const routed=routeRewards(earned.state,structuredClone(earned.items),now);
 const trained=awardClassSkillXp(earned.state.character!,earned.classXp);
 const next:GameState={...earned.state,...routed,character:{...trained.character,...(routed.character??{}),
  classSkills:trained.character.classSkills,classSkillRemainders:trained.character.classSkillRemainders,xp,level:characterLevelFromXp(xp),gold}};
 const requestId='choice_reward_'+createHash('sha256').update(scope.reservationId).digest('hex');
 const requestHash=digest({scope,snapshotDigest,outcomeDigest,quote});
 const response={accountId:scope.accountId,state:next,version:version+1,serverNow:now,activity:next.activity,
  reward:{xp:earned.characterXp,gold:earned.gold,items:earned.items,classSkillXp:trained.awards,kills:1,elapsedSeconds:(quote.catalog?.durationMs??0)/1000,eventDrops:earned.eventDrops,eventDiscoveries:earned.eventDiscoveries},guildProjectEffort:[],guildPveEffort:[]};
 // Run the established service-only SQL function on the same connection as
 // the receipt. An independent REST request would break atomicity.
 const result=await tx.query<{result:{state:GameState;version:number;accountId:string}}>('select public.commit_online_game_guild_pve_v1($1::uuid,$2::bigint,$3::bigint,$4,$5,$6::jsonb,$7::jsonb,null::uuid) as result',
  [scope.accountId,version,c.gold,requestId,requestHash,JSON.stringify(response),'[]']);
 const committed=result.rows[0]?.result;
 if(result.rows.length!==1||committed?.version!==version+1||committed.accountId!==scope.accountId)return fail('commit_response');
 const proof=await tx.query<{revision:string;state:GameState;wallet_gold:string;profile_gold:string;profile_xp:string;profile_level:number}>(
  'select g.revision::text,g.state,w.gold::text as wallet_gold,c.gold::text as profile_gold,c.xp::text as profile_xp,c.level as profile_level from public.online_game_states g join public.characters c on c.id=g.character_id and c.account_id=g.account_id join public.character_wallets w on w.character_id=c.id where g.account_id=$1::uuid and g.character_id=$2::uuid',[scope.accountId,scope.characterId]);
 const p=proof.rows[0],saved=p?.state,hero=saved?.character;
 if(proof.rows.length!==1||!hero||hero.id!==scope.characterId||numeric(p.revision)!==version+1||numeric(p.wallet_gold)!==gold||numeric(p.profile_gold)!==gold||numeric(p.profile_xp)!==xp||p.profile_level!==next.character!.level||
  hero.gold!==gold||hero.xp!==xp||digest(hero.classSkills)!==digest(next.character!.classSkills)||digest(hero.classSkillRemainders)!==digest(next.character!.classSkillRemainders)||
  digest(saved.inventory)!==digest(next.inventory)||digest(saved.bank)!==digest(next.bank)||digest(saved.overflow)!==digest(next.overflow)||
  (quote.catalog&&(digest(saved.rewardRemainders??{})!==digest(next.rewardRemainders??{})||digest(saved.account.masteryMaterialRemainders??{})!==digest(next.account.masteryMaterialRemainders??{})||digest(saved.account.monsterMasteryPoints??{})!==digest(next.account.monsterMasteryPoints??{})||['dailySupplies','eventProgressById','eventCurrencyBalanceById','eventActivityById','eventPeriodActivityById','eventDiscoveryCounts'].some(key=>digest((saved.account as unknown as Record<string,unknown>)[key]??null)!==digest((next.account as unknown as Record<string,unknown>)[key]??null))))||
  digest(hero.equipment)!==digest(c.equipment)||digest(hero.equipmentInstanceIds??{})!==digest(c.equipmentInstanceIds??{}))return fail('readback_mismatch');
 return {requestId,requestHash,quoteDigest:digest(quote),gameRevision:version+1,gold:earned.gold,characterXp:earned.characterXp,classSkillXp:trained.awards,items:structuredClone(earned.items),eventDrops:structuredClone(earned.eventDrops),eventDiscoveries:structuredClone(earned.eventDiscoveries),supplyConsumedSeconds:earned.supplyConsumedSeconds};
}
