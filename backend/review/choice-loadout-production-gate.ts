/** Production save-only rollout: a server-only Operations config is authoritative.
 * No client payload, metadata claim, or compiled-in account can enable saving.
 * Missing, malformed, expired or partially rolled-out configuration fails closed.
 * Hold a share lock on this row for the full storage transaction, so an operator
 * can disable the rollout without racing a subsequent mutation. */
export const CHOICE_PRODUCTION_SAVE_GATE_KEY='feature.combat_choice_save.pilot';
export const CHOICE_PRODUCTION_SAVE_GATE_SQL="select current_value from public.ops_remote_config where config_key=$1 and enabled is true and exposure='server_only' and value_type='json' and rollout_percent=100 and (active_from is null or active_from<=statement_timestamp()) and (active_until is null or active_until>statement_timestamp())";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export type ProductionChoiceSaveGateV2={mode:'all'|'accounts';accounts:readonly string[]};
export function parseProductionChoiceSaveGateV2(rows:readonly {current_value:unknown}[]):ProductionChoiceSaveGateV2|null{
 if(rows.length!==1)return null;
 const value=rows[0].current_value;
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const row=value as Record<string,unknown>;
 if(Object.keys(row).sort().join(',')!=='accounts,mode'||!['all','save_only'].includes(String(row.mode))||!Array.isArray(row.accounts)||row.accounts.length>16||
  row.accounts.some(a=>typeof a!=='string'||!uuid.test(a))||new Set(row.accounts).size!==row.accounts.length)return null;
 if(row.mode==='all'&&row.accounts.length!==0)return null;
 if(row.mode==='save_only'&&row.accounts.length<1)return null;
 return Object.freeze({mode:row.mode==='all'?'all':'accounts',accounts:Object.freeze([...row.accounts].sort() as string[])});
}
export function sameProductionChoiceSaveGateV2(a:ProductionChoiceSaveGateV2,b:ProductionChoiceSaveGateV2|null){return b!==null&&a.mode===b.mode&&a.accounts.length===b.accounts.length&&a.accounts.every((x,i)=>x===b.accounts[i]);}
