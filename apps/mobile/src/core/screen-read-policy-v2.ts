/** Read-only UI freshness. Never use these windows to authorize a write. */
export const RANKING_PAGE_TTL_MS=20_000;
export const ONLINE_COUNT_TTL_MS=15_000;
export function rankingReadKey(accountId:string,board:string,page:number,scope?:string){return JSON.stringify([accountId,board,page,scope??null]);}
export type CountReadStamp={accountId:string;count:number;receivedAt:number};
export function reusableOnlineCount(stamp:CountReadStamp|null,accountId:string,now:number,details:boolean,force:boolean):number|null{
 if(force||details||!stamp||stamp.accountId!==accountId)return null;
 const age=now-stamp.receivedAt;
 return Number.isFinite(age)&&age>=0&&age<ONLINE_COUNT_TTL_MS?stamp.count:null;
}
/** Count is presentation only; the guild claim RPC still verifies eligibility and caps. */
export function guildRewardAttentionCount(weekly:unknown,events:unknown):number{
 const row=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
 if(!Array.isArray(weekly)||!Array.isArray(events)||weekly.some(v=>!row(v)||typeof v.eligible!=='boolean'||typeof v.claimed!=='boolean')||events.some(v=>!row(v)||typeof v.claimed!=='boolean'))throw Error('invalid_attention');
 return weekly.filter(v=>v.eligible&&!v.claimed).length+events.filter(v=>!v.claimed).length;
}
