// Review-only; not mounted or deployed.
function validStorageLease(l,reconcile=false){
 const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 return uuid(l?.accountId)&&uuid(l?.requestId)&&Number.isSafeInteger(l.revision)&&l.revision>=0&&l.step==='resolve_private_dependencies'&&l.operationKey===`${l.accountId}:${l.requestId}:resolve_private_dependencies`&&(reconcile?l.token===null:uuid(l.token));
}

export async function runStorageRemovalCandidate({lease,store,storage,writerDrain,reconcile=false,reservationId=null}){
 // Review only. Trusted internal ports, never user-supplied. writerDrain must
 // be a persistent, independently enforced path/bucket writer exclusion
 // covering all upload mechanisms, replacements and in-flight requests.
 // It MUST survive lost acknowledgement and process failure, not merely
 // hold a JS mutex or a DB transaction. No real drain implementation here.
 const review=()=>({status:'review_required'});
 const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 if(!validStorageLease(lease,reconcile)||typeof writerDrain?.assertHeld!=='function')return review();
 const l=Object.freeze({...lease});
 if(reconcile&&!uuid(reservationId))return review();
 try{
  if(await writerDrain.assertHeld(l)!==true)return review();
  let h=reservationId;
  if(!reconcile){
   const q=await store.reserveCommitted(l);
   if(q?.status==='empty')return {status:'manifest_empty'}; // not physical proof
   if(!uuid(q?.reservationId)||!['reserved','review'].includes(q.status))return review();
   h=q.reservationId;
   if(q.status==='reserved'){
    const o=q.object;
    // Do not normalize paths, infer ownership from prefixes, expand wildcards,
    // or remove a bucket. Use one exact manifest path only.
    if(!uuid(o?.objectId)||typeof o.bucket!=='string'||!o.bucket||typeof o.path!=='string'||!o.path||typeof o.version!=='string'||!o.version)return review();
    if(await store.verifyDispatch(l,h)!==true||await writerDrain.assertHeld(l)!==true)return review();
    try{
     // Supabase documented Storage API. A success/error response is not proof.
     // A lost response consumes the reservation; never call remove again.
     await storage.from(o.bucket).remove([o.path]);
    }catch{ /* observe instead of retrying */ }
   }
  }
  if(await writerDrain.assertHeld(l)!==true)return review();
  if(await store.observeMetadataAbsence(l,h)!==true)return review();
  // Do not mark the deletion stage complete. SQL retains the reservation
  // until independent physical proof and approved minimization exist.
  return {status:'metadata_absence_recorded'};
 }catch{return review();}
}

export function createStorageRemovalPostgresStore({autocommitPool}){
 if(typeof autocommitPool?.query!=='function')throw Error('STORAGE_REMOVAL_STORE_UNAVAILABLE');
 const read=async(sql,args,key)=>{
  const result=await autocommitPool.query(sql,args);
  if(!Array.isArray(result?.rows)||result.rows.length!==1||!Object.hasOwn(result.rows[0],key))throw Error('STORAGE_REMOVAL_INVALID_RESULT');
  return result.rows[0][key];
 };
 const args=l=>[l.accountId,l.requestId,l.revision,l.token];
 const guard=(l,reconcile=false)=>{if(!validStorageLease(l,reconcile))throw Error('STORAGE_REMOVAL_INVALID_LEASE');};
 return Object.freeze({
  async reserveCommitted(l){
   guard(l);
   return read('select private.erasure_reserve_storage_removal_candidate($1::uuid,$2::uuid,$3::bigint,$4::uuid) as reservation',args(l),'reservation');
  },
  async verifyDispatch(l,h){
   guard(l);
   return (await read('select private.erasure_storage_dispatch_open_candidate($1::uuid,$2::uuid,$3::bigint,$4::uuid,$5::uuid) as allowed',[...args(l),h],'allowed'))===true;
  },
  async observeMetadataAbsence(l,h){
   guard(l,l.token===null);
   return (await read('select private.erasure_observe_storage_absence_candidate($1::uuid,$2::uuid,$3::bigint,$4::uuid,$5::uuid) as absent',[...args(l),h],'absent'))===true;
  }
 });
}
