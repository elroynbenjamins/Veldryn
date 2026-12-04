/** Private authenticated-host boundary rehearsal. Never a public route.
 * The account comes exclusively from the host's verified principal.
 * The storage port must apply its own authorization and locked predicates.
 */
import type {GuildWeekScopeV2} from './guild-weekly-settlement-review';
import type {GuildOutcomeReviewStoreV2,GuildReservedRosterReaderV2} from './guild-durable-outcome-review';
import {recordGuildDurableOutcomeReviewV2} from './guild-durable-outcome-review';
export interface GuildBossViewerPortV2{
 readVerifiedPrincipal():Promise<{accountId:string}|null>;
 /** Resolve account access and the exact weekly encounter; never accept a
  * client-supplied week, guild or character ownership assertion. */
 resolveAttemptScope(accountId:string,encounterId:string,requestId:string):Promise<GuildWeekScopeV2|null>;
 readScopedReceipt(scope:GuildWeekScopeV2,requestId:string):Promise<unknown>;
}
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(v);
const fail=(reason:string):never=>{throw Error('guild_boss_viewer_review_'+reason);};
export async function readGuildBossViewerReviewV2(input:{encounterId:string;requestId:string;port:GuildBossViewerPortV2;reader:GuildReservedRosterReaderV2;store:GuildOutcomeReviewStoreV2;mode:'read'|'recompute'},qaEnabled=false){
 if(!qaEnabled||process.env.NODE_ENV==='production')fail('unreleased');
 if(!input||!id(input.encounterId)||!id(input.requestId)||!['read','recompute'].includes(input.mode)||!input.port||typeof input.port.readVerifiedPrincipal!=='function'||typeof input.port.resolveAttemptScope!=='function'||typeof input.port.readScopedReceipt!=='function')fail('invalid_request');
 const encounterId=input.encounterId,requestId=input.requestId,mode=input.mode;
 const principal=await input.port.readVerifiedPrincipal();
 if(!principal||!id(principal.accountId))return fail('unauthenticated');
 const accountId=principal.accountId,scope=await input.port.resolveAttemptScope(accountId,encounterId,requestId);
 if(!scope||scope.accountId!==accountId||scope.encounterId!==encounterId||!id(scope.guildId)||!id(scope.weekKey))return fail('not_available');
 const exact={accountId,encounterId,guildId:scope.guildId,weekKey:scope.weekKey};
 if(mode==='recompute')await recordGuildDurableOutcomeReviewV2({scope:exact,requestId,reader:input.reader,store:input.store},true);
 const raw=await input.port.readScopedReceipt(exact,requestId);
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return fail('not_available');
 const row=raw as Record<string,unknown>;
 if(row.accountId!==accountId||row.encounterId!==encounterId||row.guildId!==exact.guildId||row.weekKey!==exact.weekKey||row.requestId!==requestId||(row.state!=='reserved'&&row.state!=='settled'&&row.state!=='voided'))return fail('not_available');
 if(row.state==='reserved'){if(row.creditedDamage!==undefined&&row.creditedDamage!==null)return fail('invalid_receipt');}
 else if(typeof row.creditedDamage!=='number'||!Number.isSafeInteger(row.creditedDamage)||row.creditedDamage<0||row.state==='voided'&&row.creditedDamage!==0)return fail('invalid_receipt');
 // Never return raw account/guild IDs, frozen combat digest or internal proof.
 return {requestId,encounterId,state:row.state,creditedDamage:row.state==='reserved'?null:row.creditedDamage,claimable:false as const,rewardGranted:false as const};
}
