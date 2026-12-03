/** Private disposable schema adapter only. No live tables or public routes. */
import {isStarterMaterialId,type StarterCompletedSource,type StarterMaterialReceipt,
 type StarterMaterialStore,type StarterMaterialTransaction,type StarterSourceLocator}
 from './equipment-crafting-v2-starter-material-settlement';

export interface StarterSqlTransaction {
 query<Row>(sql:string,params?:unknown[]):Promise<{rows:Row[]}>;
}
export interface StarterSqlDatabase {
 /** Must use a pinned, privileged connection and rollback on any thrown error. */
 transaction<T>(fn:(tx:StarterSqlTransaction)=>Promise<T>):Promise<T>;
}
const fail=(reason:string):never=>{throw Error('eq2_starter_sql_'+reason);};
const one=(rows:unknown[])=>{if(rows.length!==1)fail('write_not_applied');};
export function createDisposableStarterMaterialStore(db:StarterSqlDatabase):StarterMaterialStore{
 return {transaction<T>(fn:(tx:StarterMaterialTransaction)=>Promise<T>){
  return db.transaction(async sql=>{
   let lockedAccount:string|undefined,lockedCharacter:string|undefined;
   const locked=(characterId:string)=>{
    if(!lockedAccount||lockedCharacter!==characterId)fail('owner_not_locked');
   };
   const tx:StarterMaterialTransaction={
    async characterAccountId(characterId){
     // Serialize all pilot activity for the account before reading sources.
     const r=await sql.query<{account_id:string}>(
      'select a.id as account_id from eq2_starter_qa.accounts a join eq2_starter_qa.characters c on c.account_id=a.id where c.id=$1 for update of a,c',[characterId]);
     if(r.rows.length!==1)return null;
     lockedCharacter=characterId;lockedAccount=r.rows[0].account_id;return lockedAccount;
    },
    async activatedAtMs(accountId){
     if(accountId!==lockedAccount)fail('owner_not_locked');
     const r=await sql.query<{activated_at_ms:string|null}>(
      'select activated_at_ms::text from eq2_starter_qa.accounts where id=$1',[accountId]);
     const v=r.rows[0]?.activated_at_ms;
     return v===null||v===undefined?null:Number(v);
    },
    async completedSource(locator:StarterSourceLocator){
     if(!lockedAccount||!lockedCharacter)fail('owner_not_locked');
     const r=await sql.query<{payload:StarterCompletedSource;account_id:string;character_id:string}>(
      'select payload,account_id,character_id from eq2_starter_qa.completed_sources where kind=$1 and id=$2 and account_id=$3 and character_id=$4 for update',
      [locator.kind,locator.id,lockedAccount,lockedCharacter]);
     const row=r.rows[0];
     if(!row)return null;
     if(row.payload.accountId!==row.account_id||row.payload.characterId!==row.character_id)fail('source_identity_mismatch');
     return row.payload;
    },
    async findReceipt(sourceKey){
     const r=await sql.query<{receipt:StarterMaterialReceipt}>(
      'select receipt from eq2_starter_qa.receipts where source_key=$1',[sourceKey]);
     return r.rows[0]?.receipt??null;
    },
    async insertReceiptOnce(receipt){
     locked(receipt.characterId);
     if(receipt.accountId!==lockedAccount)fail('foreign_receipt');
     const r=await sql.query(
      'insert into eq2_starter_qa.receipts(source_key,account_id,character_id,receipt) values($1,$2,$3,$4::jsonb) on conflict(source_key) do nothing returning source_key',
      [receipt.sourceKey,receipt.accountId,receipt.characterId,JSON.stringify(receipt)]);
     return r.rows.length===1;
    },
    async applyMaterialDelta(characterId,debit,credit){
     locked(characterId);
     if(!isStarterMaterialId(credit.id)||!Number.isSafeInteger(credit.quantity)||credit.quantity<1||
      debit&&(!isStarterMaterialId(debit.id)||!Number.isSafeInteger(debit.quantity)||debit.quantity<1))fail('invalid_material_delta');
     if(debit){
      const r=await sql.query(
       'update eq2_starter_qa.balances set quantity=quantity-$3::bigint where character_id=$1 and material_id=$2 and quantity >= $3::bigint returning material_id',
       [characterId,debit.id,debit.quantity]);
      if(r.rows.length!==1)fail('insufficient_material');
     }
     const r=await sql.query(
      'insert into eq2_starter_qa.balances(character_id,material_id,quantity) values($1,$2,$3::bigint) on conflict(character_id,material_id) do update set quantity=eq2_starter_qa.balances.quantity+excluded.quantity where eq2_starter_qa.balances.quantity<=9007199254740991-excluded.quantity returning material_id',
      [characterId,credit.id,credit.quantity]);
     one(r.rows);
    },
   };
   return fn(tx);
  });
 }};
}
