/** Verify the database URL matches the fixed Edge project before opening a pool. */
export function choiceDatabaseMatchesProjectV2(dbUrl:string,ref:string){
 if(!/^[a-z0-9]{20}$/.test(ref))return false;
 try{
  const u=new URL(dbUrl);
  return (u.protocol==='postgres:'||u.protocol==='postgresql:')&&u.pathname==='/postgres'&&!!u.username&&
   (u.hostname==='db.'+ref+'.supabase.co'||(u.hostname.endsWith('.pooler.supabase.com')&&decodeURIComponent(u.username).endsWith('.'+ref)));
 }catch{return false;}
}
