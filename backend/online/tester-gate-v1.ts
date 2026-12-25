/**
 * Who a hidden mode answers. Every mode has its own server-only `public.ops_remote_config` json row:
 *
 *   {"mode":"all"}                                  everyone
 *   {"mode":"accounts","accounts":["<uuid>",...]}   only these accounts (testers), at most 500
 *
 * Anything else — no row, a malformed value, a list holding something that is not an account ID — is closed for
 * everyone. A tester list is never widened by a mistake in it.
 *
 * "accounts" may carry `"testing":{"unlimitedAttempts":true,"refundable":true}`: what is different for testers.
 * It is a record of booleans and exists for testers only; with "all", or when it is malformed, nothing is on.
 *
 * SQL reads the same rows with private.live_mode_gate_v1 / live_mode_allows_v1 / live_mode_testing_v1 (migration
 * 20261224165000); backend/tests/live-mode-testers.mjs compares the two. The owner fills the list by character or
 * party name: docs/operations/live-mode-testers.md.
 */
export const LIVE_MODE_GATE_KEYS_V1={
 world_boss:'feature.world_boss.live',
 party_events:'feature.party_events_weekly.live',
 player_market:'feature.player_market.live',
} as const;
/** Accounts that still have goods in the Player Market, kept by its worker (private.market_worker_v24). They go on seeing the
 * entry after the Market was closed or they left the list, so that they can take their goods out. Same format, no access. */
export const MARKET_GOODS_KEY_V1='feature.player_market.goods';
/** Every row the menu needs; read together, once. */
export const LIVE_MODE_ROW_KEYS_V1:readonly string[]=[...Object.values(LIVE_MODE_GATE_KEYS_V1),MARKET_GOODS_KEY_V1];
export type LiveModeV1=keyof typeof LIVE_MODE_GATE_KEYS_V1;
export const LIVE_MODES_V1=Object.keys(LIVE_MODE_GATE_KEYS_V1) as LiveModeV1[];
/** unlimitedAttempts: no attempt or weekly limits. refundable: every gain and cost is written to the test ledger and undone afterwards. */
export type LiveModeTestingV1=Readonly<Record<string,boolean>>&{readonly unlimitedAttempts?:boolean;readonly refundable?:boolean};
export type TesterGateV1={mode:'all'}|{mode:'accounts';accounts:ReadonlySet<string>;testing?:LiveModeTestingV1};
const NO_TESTING:LiveModeTestingV1=Object.freeze({});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[89ab0-9a-f]{12}$/i;

/** The write gate of a mode's own Edge function: read on every request, so closing a mode is immediate. */
export const TESTER_GATE_SQL_V1="select current_value from public.ops_remote_config where config_key=$1 and enabled is true and exposure='server_only' and value_type='json' "+
 "and rollout_percent=100 and (active_from is null or active_from<=statement_timestamp()) and (active_until is null or active_until>statement_timestamp())";

export function parseTesterGateV1(rows:readonly {current_value:unknown}[]):TesterGateV1|null{
 if(rows.length!==1)return null;
 let value:{mode?:unknown;accounts?:unknown;testing?:unknown}|null;
 const raw=rows[0].current_value;
 try{value=(typeof raw==='string'?JSON.parse(raw):raw) as typeof value;}catch{return null;}
 if(!value||typeof value!=='object')return null;
 if(value.mode==='all')return {mode:'all'};
 if(value.mode==='accounts'&&Array.isArray(value.accounts)&&value.accounts.length<=500&&value.accounts.every(a=>typeof a==='string'&&UUID.test(a)))
  return {mode:'accounts',accounts:new Set((value.accounts as string[]).map(a=>a.toLowerCase())),testing:parseLiveModeTestingV1(value.testing)};
 return null;
}
function parseLiveModeTestingV1(raw:unknown):LiveModeTestingV1{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return NO_TESTING;
 const entries=Object.entries(raw);
 if(entries.length>20||entries.some(([key,on])=>!/^[a-z][A-Za-z0-9]{0,39}$/.test(key)||typeof on!=='boolean'))return NO_TESTING;
 return Object.freeze(Object.fromEntries(entries)) as LiveModeTestingV1;
}
export function testerGateAllowsV1(gate:TesterGateV1|null,accountId:string):boolean{
 if(!gate||typeof accountId!=='string')return false;
 return gate.mode==='all'||gate.accounts.has(accountId.toLowerCase());
}
/** What is different for this account while it tests; empty for everybody else, and for everyone once the mode is released. */
export function testerGateTestingV1(gate:TesterGateV1|null,accountId:string):LiveModeTestingV1{
 return gate?.mode==='accounts'&&testerGateAllowsV1(gate,accountId)?gate.testing??NO_TESTING:NO_TESTING;
}

export interface TesterGateRowV1 {config_key:string;current_value:unknown;enabled:unknown;exposure:unknown;value_type:unknown;rollout_percent:unknown;active_from:string|null;active_until:string|null}
/** The same conditions as TESTER_GATE_SQL_V1, for rows read through the service REST API. */
function rowGateV1(rows:readonly TesterGateRowV1[],key:string,nowMs:number):TesterGateV1|null{
 const matching=rows.filter(row=>row.config_key===key);
 if(matching.length!==1)return null;
 const row=matching[0],from=row.active_from===null?-Infinity:Date.parse(row.active_from),until=row.active_until===null?Infinity:Date.parse(row.active_until);
 if(row.enabled!==true||row.exposure!=='server_only'||row.value_type!=='json'||Number(row.rollout_percent)!==100||!(from<=nowMs)||!(until>nowMs))return null;
 return parseTesterGateV1([row]);
}
export function openTesterGatesV1(rows:readonly TesterGateRowV1[],nowMs:number):Partial<Record<LiveModeV1,TesterGateV1>>{
 const open:Partial<Record<LiveModeV1,TesterGateV1>>={};
 for(const mode of LIVE_MODES_V1){const gate=rowGateV1(rows,LIVE_MODE_GATE_KEYS_V1[mode],nowMs);if(gate)open[mode]=gate;}
 return open;
}

/**
 * Which hidden modes an account may SEE, for the menu only; it never authorizes anything.
 * One small read per worker per `ttlMs`, shared by every account. A failed read keeps the last answer
 * for a short while. Without any answer it returns null: unknown is not the same as closed, and the app
 * then keeps what it last knew.
 */
export function liveModesLoaderV1(readRows:()=>Promise<readonly TesterGateRowV1[]>,now:()=>number=Date.now,ttlMs=30_000,staleMs=300_000){
 let rows:readonly TesterGateRowV1[]=[],readAt=-Infinity,triedAt=-Infinity,pending:Promise<void>|undefined;
 const refresh=()=>pending??=(async()=>{
  try{const next=await readRows();if(!Array.isArray(next))throw Error('live_modes_invalid');rows=next;readAt=now();}
  catch{/* keep the last good answer */}
  finally{triedAt=now();pending=undefined;}
 })();
 return async(accountId:string):Promise<LiveModeV1[]|null>=>{
  if(now()-triedAt>=ttlMs)await refresh();
  if(now()-readAt>staleMs)return null;
  const at=now(),gates=openTesterGatesV1(rows,at),goods=rowGateV1(rows,MARKET_GOODS_KEY_V1,at);
  return LIVE_MODES_V1.filter(mode=>testerGateAllowsV1(gates[mode]??null,accountId)||(mode==='player_market'&&testerGateAllowsV1(goods,accountId)));
 };
}
