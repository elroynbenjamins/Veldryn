/** Read-only UI freshness. Never use these windows to authorize a write. */
export const RANKING_PAGE_TTL_MS=20_000;
export const ONLINE_COUNT_TTL_MS=15_000;
export function rankingReadKey(accountId:string,board:string,page:number){return JSON.stringify([accountId,board,page]);}
export type CountReadStamp={accountId:string;count:number;receivedAt:number};
export function reusableOnlineCount(stamp:CountReadStamp|null,accountId:string,now:number,details:boolean,force:boolean):number|null{
 if(force||details||!stamp||stamp.accountId!==accountId)return null;
 const age=now-stamp.receivedAt;
 return Number.isFinite(age)&&age>=0&&age<ONLINE_COUNT_TTL_MS?stamp.count:null;
}
