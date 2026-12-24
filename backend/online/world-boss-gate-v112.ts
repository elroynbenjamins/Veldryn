/**
 * Who the World Boss function answers. Read from the server-only `feature.world_boss.live` row:
 *
 *   {"mode":"all"}                                  everyone
 *   {"mode":"accounts","accounts":["<uuid>",...]}   only these accounts (testers), at most 500
 *
 * Anything else — no row, a malformed value, a list holding something that is not an account ID — is closed for
 * everyone. A tester list is never widened by a mistake in it.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[89ab0-9a-f]{12}$/i;
export type WorldBossGateV112={mode:'all'}|{mode:'accounts';accounts:ReadonlySet<string>};
export function parseWorldBossGateV112(rows:readonly {current_value:unknown}[]):WorldBossGateV112|null{
 if(rows.length!==1)return null;
 let value:{mode?:unknown;accounts?:unknown}|null;
 const raw=rows[0].current_value;
 try{value=(typeof raw==='string'?JSON.parse(raw):raw) as typeof value;}catch{return null;}
 if(!value||typeof value!=='object')return null;
 if(value.mode==='all')return {mode:'all'};
 if(value.mode==='accounts'&&Array.isArray(value.accounts)&&value.accounts.length<=500&&value.accounts.every(a=>typeof a==='string'&&UUID.test(a)))
  return {mode:'accounts',accounts:new Set((value.accounts as string[]).map(a=>a.toLowerCase()))};
 return null;
}
export function worldBossGateAllowsV112(gate:WorldBossGateV112|null,accountId:string):boolean{
 if(!gate||typeof accountId!=='string')return false;
 return gate.mode==='all'||gate.accounts.has(accountId.toLowerCase());
}
