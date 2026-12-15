/** Private 2.3 read-only balance reconciliation. The original V65 wallet
 * starts at zero; both V61 and V70 journals now contribute to that wallet.
 * No balance correction, grant, or migration is performed here. Writers
 * must already hold their existing account/transaction fence. */
import type {ChestSqlV70} from '../loot/chest-postgres-store-v70';
export async function reconcilePartySigils23(tx:ChestSqlV70,accountId:string,qaEnabled=false):Promise<number>{
 if(!qaEnabled||process.env.NODE_ENV==='production')throw Error('party_sigil_reconciliation_23_unreleased');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(accountId))
  throw Error('party_sigil_reconciliation_23_invalid_account');
 const rows=(await tx.query<{balance:string;net:string;entries:string;distinct_sources:string;wallet_exists:boolean}>(
  'WITH credits AS ('+
  'SELECT source_key,delta FROM private.party_sigils_ledger_v65 WHERE account_id=$1::uuid UNION ALL '+
  'SELECT source_key,delta FROM private.party_sigils_unified_grants_23_review WHERE account_id=$1::uuid) '+
  'SELECT coalesce((SELECT balance FROM private.party_sigils_wallet_v65 WHERE account_id=$1::uuid),0)::text AS balance,'+
  'coalesce(sum(delta),0)::text AS net,count(*)::text AS entries,count(DISTINCT source_key)::text AS distinct_sources,'+
  'exists(SELECT 1 FROM private.party_sigils_wallet_v65 WHERE account_id=$1::uuid) AS wallet_exists FROM credits',
  [accountId])).rows;
 const r=rows[0];
 if(rows.length!==1||!r||!/^\d+$/.test(r.balance)||!/^\d+$/.test(r.net)||
  !/^\d+$/.test(r.entries)||!/^\d+$/.test(r.distinct_sources)||
  r.entries!==r.distinct_sources||(!r.wallet_exists&&r.entries!=='0')||
  r.balance!==r.net)throw Error('party_sigil_reconciliation_23_manual_review_required');
 const balance=Number(r.balance);
 if(!Number.isSafeInteger(balance)||balance>2147483647)throw Error('party_sigil_reconciliation_23_invalid_balance');
 return balance;
}
