// Server-only owner connection for the Apple notification reconciliation queue.
// The SQL procedures remain a review candidate, not an installed migration.
const STAGING='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TX=/^[0-9]{1,32}$/;
const uuid=value=>typeof value==='string'&&UUID.test(value);
const fail=()=>{throw Error('APPLE_NOTIFICATION_QUEUE_UNAVAILABLE')};
const outcome=new Set(['done','retry','review']);
const errorCode=new Set(['provider_unavailable','database_unavailable','owner_mismatch','unprocessable_event']);

function validateTask(task){
 if(!uuid(task?.notificationId)||!uuid(task?.leaseToken)||
  !uuid(task?.accountId)||!['reconcile_transaction','reconcile_subscription'].includes(task?.action)||
  !Number.isSafeInteger(task.revision)||task.revision<=0||
  !Number.isSafeInteger(task.attempt)||task.attempt<1||task.attempt>5||
  typeof task.originalTransactionId!=='string'||!TX.test(task.originalTransactionId)||
  typeof task.transactionId!=='string'||!TX.test(task.transactionId))fail();
 return task;
}
async function committed(pool,query,args,read){
 let client,began=false,committing=false,discard=false;
 try{
  client=await pool.connect();
  await client.query('BEGIN');began=true;
  await client.query("SET LOCAL statement_timeout = '10s'");
  await client.query("SET LOCAL lock_timeout = '3s'");
  const raw=await client.query(query,args);
  if(!Array.isArray(raw?.rows)||raw.rows.length!==1)fail();
  const result=read(raw.rows[0]);
  committing=true;
  const committedResult=await client.query('COMMIT');
  if(committedResult?.command!=='COMMIT')fail();
  began=false;
  return result;
 }catch{
  discard=true;
  if(client&&began&&!committing){try{await client.query('ROLLBACK')}catch{/* connection discarded */}}
  fail();
 }finally{if(client){try{client.release(discard)}catch{/* best effort cleanup */}}}
}
export function createAppleNotificationTaskStore({config,pool}){
 if(config?.enabled!==true||config.supabaseUrl!==STAGING||config.workerReleased!==true||
  typeof pool?.connect!=='function')throw Error('APPLE_NOTIFICATION_WORKER_DISABLED');
 return Object.freeze({
  async claimNext(kind){
   if(kind!==undefined&&
    !['reconcile_transaction','reconcile_subscription'].includes(kind))fail();
   const query=kind===undefined
    ?'select private.apple_notification_claim_candidate() as claim'
    :'select private.apple_notification_claim_kind_candidate($1::text) as claim';
   const args=kind===undefined?[]:[kind];
   return committed(pool,query,args,row=>{
    if(row.claim===null)return null;
    const task=validateTask(row.claim);
    if(kind!==undefined&&task.action!==kind)fail();
    return task;
   });
  },
  async finish(task,{decision,receiptId=null,verifiedNoEffect=false,error=null}={}){
   validateTask(task);
   if(!outcome.has(decision)||(error!==null&&!errorCode.has(error))||
    (decision==='done'&&(!uuid(receiptId)||error!==null||verifiedNoEffect!==false))||
    (decision==='retry'&&(receiptId!==null||verifiedNoEffect!==true))||
    (decision==='review'&&receiptId!==null))fail();
   const query='select private.apple_notification_finish_candidate($1::uuid,$2::bigint,$3::uuid,$4::text,$5::uuid,$6::boolean,$7::text) as state';
   const args=[task.notificationId,task.revision,task.leaseToken,decision,receiptId,verifiedNoEffect,error];
   return committed(pool,query,args,row=>{
    if(!['done','ready','review'].includes(row.state)||
      (decision==='done'&&row.state!=='done')||
      (decision==='review'&&row.state!=='review')||
      (decision==='retry'&&!['ready','review'].includes(row.state)))fail();
    return row.state;
   });
  }
 });
}
